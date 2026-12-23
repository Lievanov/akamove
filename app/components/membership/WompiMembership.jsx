"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useActiveTenant } from "@/app/context/TenantContext";
import {
  getWompiBilling,
  getWompiPayments,
  resumeMembership,
  previewPlanChange,
  changePlan,
  startCheckout,
  wompiConfirmReturn,
} from "@/api/billing/billing";
import { PageHeader } from "@/app/components/ui/PageHeader";
import { Toast } from "@/app/components/ui/Toast";
import { Button, buttonVariants } from "@/app/components/ui/Button";
import { Alert } from "@/app/components/ui/Alert";
import { ConfirmDialog } from "@/app/components/ui/ConfirmDialog";
import { useFormat } from "@/app/components/utils/useFormat";
import { isPaidPlan, planPrice } from "@/lib/billing/catalog.mjs";
import { GRACE_DAYS, REMINDER_DAYS, WOMPI_MAX_LINK_AMOUNT, overWompiLimit, wompiState } from "@/lib/wompi/billing";
import SettingsTabs from "./SettingsTabs";
import IntervalToggle from "./IntervalToggle";
import PlanCard from "./PlanCard";
import BillingDetailsDialog from "./BillingDetailsDialog";
import CancelMembershipDialog from "./CancelMembershipDialog";
import { usePlans } from "./usePlans";
import { useBillingErrorText } from "./useBillingErrorText";

const DAY_MS = 24 * 60 * 60 * 1000;
const RETURN_PARAMS = ["identificadorEnlaceComercio", "idTransaccion", "idEnlace", "monto", "hash"];
// After paying, wait this long for Wompi's webhook.
const ACTIVATION_POLLS = 8;
const ACTIVATION_POLL_MS = 2000;

// Membership for sv studios (backlog 007, phase 4). Wompi only has
// payment links, so a studio prepays a month or a year; nothing is
// charged by itself. Upgrades apply now and their prorated difference
// ("test period") is added to the next renewal; lower plans and interval
// changes apply with the next renewal.
function WompiMembership() {
  const t = useTranslations("wompi");
  const tm = useTranslations("membership");
  const tSettings = useTranslations("settings");
  const tc = useTranslations("common");
  const { formatDate, formatMoney } = useFormat();
  const errorText = useBillingErrorText();
  const router = useRouter();
  const { plans: PLANS, getPlan, featuresLost, pricePerInterval } = usePlans("sv");
  const { activeTenant, refreshTenants } = useActiveTenant();
  const tenantId = activeTenant?.id;

  const [billing, setBilling] = useState(undefined);
  const [payments, setPayments] = useState([]);
  const [interval, setBillingInterval] = useState("year");
  const [busy, setBusy] = useState("");
  const [alert, setAlert] = useState({ text: "", severity: "" });
  const [confirming, setConfirming] = useState(false);
  const [change, setChange] = useState(null); // { plan, preview }
  const [cancelOpen, setCancelOpen] = useState(false);
  // The invoice details dialog: null, "edit", or the payment it interrupted.
  const [details, setDetails] = useState(null);

  const toast = (text, severity = "success") =>
    setAlert({ text: severity === "error" ? errorText(text) : text, severity });

  const load = useCallback(async () => {
    const [{ data }, history] = await Promise.all([getWompiBilling(tenantId), getWompiPayments(tenantId)]);
    setBilling(data);
    setPayments(history);
    return data;
  }, [tenantId]);

  const refreshAll = useCallback(async () => {
    await Promise.all([load(), refreshTenants({ silent: true })]);
  }, [load, refreshTenants]);

  useEffect(() => {
    if (tenantId) load();
  }, [tenantId, load]);

  // Back from Wompi: it adds the payment's ids and a signed hash. The
  // webhook usually got here first; confirm otherwise, then wait for it.
  useEffect(() => {
    if (!tenantId) return;
    const search = new URLSearchParams(window.location.search);
    if (!search.get("idTransaccion")) return;
    const params = Object.fromEntries(RETURN_PARAMS.map((key) => [key, search.get(key) ?? ""]));
    router.replace("/dashboard/settings/membership");

    let cancelled = false;
    setConfirming(true);
    (async () => {
      const before = payments.length;
      const { data, error } = await wompiConfirmReturn(tenantId, params);
      if (error) {
        setConfirming(false);
        toast(error, "error");
        return;
      }
      for (let attempt = 0; attempt < ACTIVATION_POLLS && !cancelled; attempt += 1) {
        const history = await getWompiPayments(tenantId);
        if (data?.outcome === "applied" || data?.outcome === "duplicate" || history.length > before) {
          await refreshAll();
          if (!cancelled) {
            setConfirming(false);
            toast(t("toast.paid"));
          }
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, ACTIVATION_POLL_MS));
      }
      if (!cancelled) {
        setConfirming(false);
        toast(t("toast.pending"), "info");
      }
    })();
    return () => {
      cancelled = true;
    };
    // Runs once per visit with Wompi's query string.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId]);

  const exempt = activeTenant?.billingExempt;
  const loading = billing === undefined;
  const state = loading ? "loading" : wompiState(billing);
  const live = ["active", "grace", "read_only"].includes(state);
  const current = getPlan(live ? billing.plan : activeTenant?.plan);
  const paidThrough = billing ? new Date(billing.paid_through) : null;
  const readOnlyFrom = paidThrough ? new Date(paidThrough.getTime() + GRACE_DAYS * DAY_MS) : null;
  const starterFrom = readOnlyFrom ? new Date(readOnlyFrom) : null;
  if (starterFrom) starterFrom.setUTCMonth(starterFrom.getUTCMonth() + 1);
  const daysLeft = paidThrough ? Math.ceil((paidThrough.getTime() - Date.now()) / DAY_MS) : null;
  const dueSoon = state === "active" && !billing.cancel_at_period_end && daysLeft <= REMINDER_DAYS;
  const testPeriod = Number(billing?.test_period_amount ?? 0);
  const nextPlan = live ? getPlan(billing.scheduled_plan ?? billing.plan) : null;
  const nextInterval = live ? billing.scheduled_interval ?? billing.billing_interval : null;
  const scheduled = live && (billing.scheduled_plan || billing.scheduled_interval);
  const onTrial = activeTenant?.trialStatus === "active" && activeTenant?.trialEndsAt;

  const renewalAmount = (renewInterval) =>
    live ? planPrice(nextPlan.value, renewInterval, "sv") + testPeriod : null;

  const pay = async (plan, payInterval, key) => {
    setBusy(key);
    const { data, error, action } = await startCheckout(tenantId, plan, payInterval);
    if (data?.url) {
      window.location.assign(data.url);
      return;
    }
    setBusy("");
    if (action === "billing_details") {
      setDetails({ plan, payInterval, key });
      return;
    }
    toast(error, "error");
  };

  // From onboarding with a paid plan picked (?pay=studio&interval=year):
  // straight on to paying, which asks for the invoice details first.
  useEffect(() => {
    if (!tenantId) return;
    const search = new URLSearchParams(window.location.search);
    const plan = search.get("pay");
    if (!isPaidPlan(plan)) return;
    router.replace("/dashboard/settings/membership");
    const payInterval = search.get("interval") === "year" ? "year" : "month";
    setBillingInterval(payInterval);
    pay(plan, payInterval, `pay-${plan}`);
    // Runs once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId]);

  const openChange = async (plan) => {
    setBusy(`change-${plan.value}`);
    const { data, error } = await previewPlanChange(tenantId, plan.value, interval);
    setBusy("");
    if (error) {
      toast(error, "error");
      return;
    }
    setChange({ plan, preview: data });
  };

  const applyChange = async () => {
    const { data, error } = await changePlan(tenantId, change.plan.value, interval);
    if (error) {
      toast(error, "error");
      return;
    }
    await refreshAll();
    if (data.kind === "upgrade") toast(tm("toast.upgraded", { plan: change.plan.name }));
    else if (data.kind === "scheduled") {
      toast(t("toast.scheduled", { plan: change.plan.name, date: formatDate(paidThrough) }));
    } else toast(tm("toast.resumed"));
  };

  const undoScheduled = async () => {
    setBusy("undo");
    const { error } = await changePlan(tenantId, billing.plan, billing.billing_interval);
    setBusy("");
    if (error) {
      toast(error, "error");
      return;
    }
    await refreshAll();
    toast(t("toast.undone"));
  };

  const resume = async () => {
    setBusy("resume");
    const { error } = await resumeMembership(tenantId);
    setBusy("");
    if (error) {
      toast(error, "error");
      return;
    }
    await refreshAll();
    toast(tm("toast.resumed"));
  };

  const cardFor = (plan) => {
    const paid = plan.monthlyPrice != null;
    if (exempt) {
      return { isCurrent: plan.value === current.value, badge: plan.value === current.value ? tm("badge.current") : null };
    }
    if (!live) {
      const isCurrent = plan.value === current.value;
      if (!paid) return { isCurrent, badge: isCurrent ? tm("badge.current") : null };
      if (overWompiLimit(planPrice(plan.value, interval, "sv"))) {
        return {
          isCurrent: isCurrent && onTrial,
          badge: isCurrent && onTrial ? tm("badge.currentTrial") : null,
          action: { note: t("card.overLimit", { max: formatMoney(WOMPI_MAX_LINK_AMOUNT) }) },
        };
      }
      return {
        isCurrent: isCurrent && onTrial,
        badge: isCurrent && onTrial ? tm("badge.currentTrial") : null,
        action: {
          label: busy === `pay-${plan.value}` ? tm("card.openingCheckout") : t("card.pay", { plan: plan.name }),
          variant: plan.value === "pro studio" ? "primary" : "outline",
          disabled: !!busy,
          onClick: () => pay(plan.value, interval, `pay-${plan.value}`),
          note: t("card.payNote", {
            amount: formatMoney(planPrice(plan.value, interval, "sv")),
            interval,
          }),
        },
      };
    }

    const isCurrent = plan.value === billing.plan;
    const isNext = billing.scheduled_plan === plan.value;
    if (!paid) {
      return {
        isCurrent: false,
        badge: billing.cancel_at_period_end ? t("badge.from", { date: formatDate(paidThrough) }) : null,
        action: billing.cancel_at_period_end
          ? { note: tm("card.movesHere", { date: formatDate(paidThrough) }) }
          : { label: tm("card.cancel"), variant: "ghost", disabled: !!busy || state === "read_only", onClick: () => setCancelOpen(true) },
      };
    }
    if (isCurrent && interval === billing.billing_interval) {
      return {
        isCurrent: true,
        badge: tm("badge.current"),
        action: billing.scheduled_interval
          ? { label: t("card.keep", { interval }), disabled: !!busy, onClick: undoScheduled }
          : { note: tm("card.onThisPlan") },
      };
    }
    if (isNext && (billing.scheduled_interval ?? billing.billing_interval) === interval) {
      return {
        isCurrent,
        badge: t("badge.from", { date: formatDate(paidThrough) }),
        action: { label: t("card.undo"), variant: "outline", disabled: !!busy, onClick: undoScheduled },
      };
    }
    const higher = PLANS.indexOf(plan) > PLANS.indexOf(getPlan(billing.plan));
    return {
      isCurrent,
      badge: isCurrent ? tm("badge.current") : null,
      action: {
        label:
          busy === `change-${plan.value}`
            ? tm("card.openingCheckout")
            : higher
              ? tm("card.upgrade")
              : isCurrent
                ? t("card.switchInterval", { interval })
                : tm("card.switchTo", { plan: plan.name }),
        variant: higher ? "primary" : "outline",
        disabled: !!busy || state === "read_only",
        onClick: () => openChange(plan),
        note: higher ? t("card.upgradeNote") : t("card.atRenewal", { date: formatDate(paidThrough) }),
      },
    };
  };

  const changeDescription = () => {
    if (!change) return "";
    const { plan, preview } = change;
    const renewal = t("renewalLine", {
      amount: formatMoney(preview.renewal.amount),
      plan: getPlan(preview.renewal.plan).name,
      interval: preview.renewal.interval,
      date: formatDate(paidThrough),
    });
    if (preview.kind === "upgrade") {
      return (
        <span className="block space-y-3">
          <span className="block">
            {preview.difference > 0
              ? t("changeDialog.upgradeBody", { plan: plan.name, amount: formatMoney(preview.difference) })
              : t("changeDialog.upgradeFree", { plan: plan.name })}
          </span>
          <span className="block">{renewal}</span>
        </span>
      );
    }
    const lost = featuresLost(current.value, plan.value);
    return (
      <span className="block space-y-3">
        <span className="block">
          {t("changeDialog.scheduledBody", { plan: current.name, date: formatDate(paidThrough) })}
        </span>
        {lost.length > 0 && (
          <span className="block">{tm("warnings.lost", { plan: plan.name, features: lost.join(", ") })}</span>
        )}
        <span className="block">{renewal}</span>
      </span>
    );
  };

  return (
    <>
      {alert.text && (
        <Toast text={alert.text} severity={alert.severity} onExited={() => setAlert({ text: "", severity: "" })} />
      )}
      <PageHeader
        title={tSettings("title")}
        actions={
          <Link href="/dashboard/settings/team" className={buttonVariants({ variant: "outline" })}>
            {tSettings("manageTeam")}
          </Link>
        }
      />
      <SettingsTabs />
      <div className="mx-auto max-w-5xl px-4 py-6">
        <section aria-labelledby="current-plan-title" className="rounded-lg border border-brand-dark/10 bg-white p-6">
          <h2 id="current-plan-title" className="text-sm font-semibold text-brand-dark/70">
            {tm("yourPlan")}
          </h2>
          <p className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-2xl font-semibold text-brand-dark">{current.name}</span>
            <span className="text-sm text-brand-dark/70">
              {live
                ? pricePerInterval(current, billing.billing_interval)
                : `${current.priceLabel}${current.cadence ? ` ${current.cadence}` : ""}`}{" "}
              · {current.cap}
            </span>
          </p>

          {confirming && <p className="mt-2 text-sm text-brand-dark/70">{t("confirming")}</p>}
          {exempt ? (
            <p className="mt-2 text-sm text-brand-dark/70">{tm("status.exempt")}</p>
          ) : loading ? (
            <p className="mt-2 text-sm text-brand-dark/70">{tm("status.loading")}</p>
          ) : state === "read_only" ? (
            <Alert severity="error" className="mt-3">
              {t("status.readOnly", { date: formatDate(readOnlyFrom), starter: formatDate(starterFrom) })}
            </Alert>
          ) : state === "grace" ? (
            <Alert severity="error" className="mt-3">
              {t("status.grace", { date: formatDate(paidThrough), readOnly: formatDate(readOnlyFrom) })}
            </Alert>
          ) : state === "active" && billing.cancel_at_period_end ? (
            <p className="mt-2 text-sm text-brand-dark/70">
              {tm.rich("status.pendingCancel", {
                date: formatDate(paidThrough),
                strong: (chunks) => <span className="font-medium text-brand-dark">{chunks}</span>,
              })}
            </p>
          ) : state === "active" ? (
            <>
              <p className="mt-2 text-sm text-brand-dark/70">{t("status.paidThrough", { date: formatDate(paidThrough) })}</p>
              {dueSoon && (
                <Alert severity="warning" className="mt-3">
                  {t("status.dueSoon", { days: Math.max(daysLeft, 0), date: formatDate(paidThrough) })}
                </Alert>
              )}
            </>
          ) : onTrial ? (
            <p className="mt-2 text-sm text-brand-dark/70">
              {tm("status.trial", {
                days: Math.max(1, Math.ceil((activeTenant.trialEndsAt.getTime() - Date.now()) / DAY_MS)),
                date: formatDate(activeTenant.trialEndsAt),
              })}
            </p>
          ) : (
            <p className="mt-2 text-sm text-brand-dark/70">{t("status.none")}</p>
          )}

          {live && scheduled && !billing.cancel_at_period_end && (
            <p className="mt-2 text-sm text-brand-dark/70">
              {t("status.scheduled", {
                plan: nextPlan.name,
                price: pricePerInterval(nextPlan, nextInterval),
                date: formatDate(paidThrough),
              })}
            </p>
          )}
          {live && testPeriod > 0 && (
            <p className="mt-2 text-sm text-brand-dark/70">
              {t("status.testPeriod", { amount: formatMoney(testPeriod) })}
            </p>
          )}

          {live && !exempt && (
            <div className="mt-4 flex flex-wrap gap-2">
              {billing.cancel_at_period_end && state === "active" ? (
                <Button onClick={resume} disabled={!!busy}>
                  {busy === "resume" ? tc("working") : tm("resume")}
                </Button>
              ) : (
                ["month", "year"]
                  .filter((renewInterval) => !overWompiLimit(renewalAmount(renewInterval)))
                  .map((renewInterval) => (
                  <Button
                    key={renewInterval}
                    variant={renewInterval === nextInterval ? "primary" : "outline"}
                    onClick={() => pay(undefined, renewInterval, `renew-${renewInterval}`)}
                    disabled={!!busy}
                  >
                    {busy === `renew-${renewInterval}`
                      ? tm("opening")
                      : t("renew", { interval: renewInterval, amount: formatMoney(renewalAmount(renewInterval)) })}
                  </Button>
                ))
              )}
            </div>
          )}
        </section>

        <div className="mb-3 mt-8 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-brand-dark">{tm("plans")}</h2>
          {!exempt && <IntervalToggle value={interval} onChange={setBillingInterval} />}
        </div>
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {PLANS.map((plan) => {
            const { badge, action, isCurrent } = loading
              ? { badge: null, action: null, isCurrent: plan.value === current.value }
              : cardFor(plan);
            return (
              <PlanCard key={plan.value} plan={plan} interval={interval} current={isCurrent} badge={badge} action={action} />
            );
          })}
        </ul>
        <p className="mt-4 text-xs text-brand-dark/60">{t("footnote")}</p>
        {!exempt && (
          <Button variant="ghost" size="sm" className="mt-2" onClick={() => setDetails("edit")}>
            {t("details.edit")}
          </Button>
        )}

        {payments.length > 0 && (
          <section aria-labelledby="wompi-payments-title" className="mt-8">
            <h2 id="wompi-payments-title" className="mb-3 text-lg font-semibold text-brand-dark">
              {t("history.title")}
            </h2>
            <div className="overflow-x-auto rounded-lg border border-brand-dark/10 bg-white">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-brand-dark/10 text-brand-dark/70">
                  <tr>
                    <th className="px-4 py-2 font-medium">{t("history.date")}</th>
                    <th className="px-4 py-2 font-medium">{t("history.plan")}</th>
                    <th className="px-4 py-2 text-right font-medium">{t("history.amount")}</th>
                    <th className="px-4 py-2 font-medium">{t("history.paidThrough")}</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((payment) => (
                    <tr key={payment.id} className="border-b border-brand-dark/5 last:border-0">
                      <td className="px-4 py-2">{formatDate(new Date(payment.paid_at))}</td>
                      <td className="px-4 py-2">
                        {t("history.planLine", { plan: getPlan(payment.plan).name, interval: payment.billing_interval })}
                        {Number(payment.test_period_amount) > 0 && (
                          <span className="block text-xs text-brand-dark/60">
                            {t("history.includesTestPeriod", { amount: formatMoney(payment.test_period_amount) })}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums">
                        {formatMoney(payment.amount)}
                        {payment.dte_number && (
                          <span className="block text-xs text-brand-dark/60">
                            {t("history.dte", { number: payment.dte_number })}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2">{payment.paid_through_after ? formatDate(new Date(payment.paid_through_after)) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>

      <ConfirmDialog
        open={!!change}
        onOpenChange={(open) => !open && setChange(null)}
        title={
          change
            ? change.preview.kind === "upgrade"
              ? t("changeDialog.upgradeTitle", { plan: change.plan.name })
              : t("changeDialog.scheduledTitle", { date: formatDate(paidThrough) })
            : ""
        }
        description={changeDescription()}
        confirmLabel={change?.preview.kind === "upgrade" ? tm("card.upgrade") : tm("card.switch")}
        onConfirm={applyChange}
      />

      <CancelMembershipDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        tenantId={tenantId}
        planName={current.name}
        periodEnd={paidThrough}
        warnings={null}
        onCancelled={refreshAll}
      />
      <BillingDetailsDialog
        open={!!details}
        onOpenChange={(open) => !open && setDetails(null)}
        tenantId={tenantId}
        submitLabel={details === "edit" ? tc("save") : t("details.saveAndPay")}
        onSaved={() => {
          const interrupted = details;
          setDetails(null);
          if (interrupted === "edit") toast(t("details.saved"));
          else pay(interrupted.plan, interrupted.payInterval, interrupted.key);
        }}
      />
    </>
  );
}

export default WompiMembership;
