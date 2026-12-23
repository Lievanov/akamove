"use client";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { activeClasses, getAllClasses, unlimitedClasses } from "@/api/class/class";
import { getUpcomingEvents } from "@/api/events/events";
import { createPaymentLink, getOnlinePaymentsStatus } from "@/api/online_payments/online_payments";
import { getLastestThreePeriods } from "@/api/period/period";
import { useActiveTenant } from "@/app/context/TenantContext";
import { canAccess } from "@/app/dashboard/access";
import { Button, buttonVariants } from "@/app/components/ui/Button";
import { Combobox } from "@/app/components/ui/Combobox";
import { Select } from "@/app/components/ui/Select";
import { useFormat } from "@/app/components/utils/useFormat";
import ShareLink from "./ShareLink";
import { usePaymentsErrorText } from "./usePaymentsErrorText";

const SETTINGS_PATH = "/dashboard/settings/online-payments";

// Makes a payment link for a student (sv studios, Record payment page).
// The amount is worked out by the server from the studio's own prices.
// defaultKind: "classes" | "punch_pass" | "event" | "membership".
function PaymentLinkCard({ student, passTypes, membershipTypes, membership, defaultKind = "classes" }) {
  const t = useTranslations("onlinePayments.link");
  const tInterval = useTranslations("memberships.interval");
  const { formatMoney, formatDate } = useFormat();
  const errorText = usePaymentsErrorText();
  const { activeTenant } = useActiveTenant();
  const [status, setStatus] = useState(undefined);
  const [kind, setKind] = useState(defaultKind);
  const [periods, setPeriods] = useState([]);
  const [classes, setClasses] = useState([]);
  const [events, setEvents] = useState([]);
  const [choice, setChoice] = useState({ classIds: [] });
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [link, setLink] = useState(null);

  useEffect(() => {
    getOnlinePaymentsStatus().then(async (current) => {
      setStatus(current);
      if (!current) return;
      const [periodRows, classRows, eventRows] = await Promise.all([
        getLastestThreePeriods(),
        getAllClasses(),
        getUpcomingEvents(),
      ]);
      setPeriods(periodRows ?? []);
      setClasses(unlimitedClasses(activeClasses(classRows)));
      setEvents(eventRows ?? []);
      setChoice((prev) => ({ ...prev, periodId: periodRows?.[0]?.id }));
    });
  }, []);

  const memberships = useMemo(
    () =>
      membershipTypes
        .filter((type) => type.is_active)
        .flatMap((type) =>
          [
            ["month", type.monthly_price],
            ["year", type.yearly_price],
          ]
            .filter(([, price]) => price != null)
            .map(([interval, price]) => ({
              value: `${type.id}:${interval}`,
              label: `${type.name} · ${tInterval(interval)} · ${formatMoney(price)}`,
            }))
        ),
    [membershipTypes, tInterval, formatMoney]
  );
  const passes = passTypes
    .filter((type) => type.is_active && Number(type.price) > 0)
    .map((type) => ({ value: type.id, label: `${type.name} · ${formatMoney(type.price)}` }));

  const update = (values) => {
    setChoice((prev) => ({ ...prev, ...values }));
    setLink(null);
    setError("");
  };

  // Start from what they already have.
  const renewal = `${membership?.membership_type_id}:${membership?.billing_interval}`;
  const membershipChoice =
    choice.membership ?? (memberships.some((option) => option.value === renewal) ? renewal : undefined);

  const item = () => {
    if (kind === "classes") {
      return choice.periodId && choice.classIds.length
        ? { kind, periodId: choice.periodId, classIds: choice.classIds }
        : null;
    }
    if (kind === "punch_pass") return choice.passTypeId ? { kind, passTypeId: choice.passTypeId } : null;
    if (kind === "event") return choice.eventId ? { kind, eventId: choice.eventId } : null;
    const [membershipTypeId, interval] = (membershipChoice ?? "").split(":");
    return interval ? { kind, membershipTypeId, interval } : null;
  };

  const create = async () => {
    const wanted = item();
    if (!wanted) {
      setError(t("pickFirst"));
      return;
    }
    setWorking(true);
    setError("");
    const { data, error: createError } = await createPaymentLink(student.id, wanted);
    setWorking(false);
    if (createError) setError(errorText(createError));
    else setLink(data);
  };

  // Not loaded, or the check failed: recording by hand still works.
  if (status === undefined) return null;

  if (status === null) {
    if (!canAccess(SETTINGS_PATH, activeTenant?.role)) return null;
    return (
      <section className="my-6 rounded-lg border border-brand-dark/10 bg-white p-6 lg:mb-6 lg:mt-10">
        <h2 className="text-lg font-semibold text-brand-dark">{t("title")}</h2>
        <p className="mb-4 mt-1 text-sm text-brand-dark/70">{t("notConnected")}</p>
        <Link href={SETTINGS_PATH} className={buttonVariants({ variant: "outline" })}>
          {t("connect")}
        </Link>
      </section>
    );
  }

  const kinds = ["classes", "punch_pass", "event", "membership"].map((value) => ({
    value,
    label: t(`kinds.${value}`),
  }));

  return (
    <section
      aria-labelledby="payment-link-title"
      className="my-6 space-y-4 rounded-lg border border-brand-dark/10 bg-white p-6 lg:mb-6 lg:mt-10"
    >
      <div>
        <h2 id="payment-link-title" className="text-lg font-semibold text-brand-dark">
          {t("title")}
        </h2>
        <p className="mt-1 text-sm text-brand-dark/70">
          {t("body", { provider: status.provider === "n1co" ? "N1co" : "Wompi" })}
        </p>
        {status.is_test && <p className="mt-1 text-sm text-warning">{t("testMode")}</p>}
      </div>
      <Select
        label={t("what")}
        value={kind}
        onChange={(value) => {
          setKind(value);
          setLink(null);
          setError("");
        }}
        options={kinds}
      />
      {kind === "classes" && (
        <>
          <Select
            label={t("period")}
            value={choice.periodId}
            onChange={(periodId) => update({ periodId })}
            options={periods.map((period) => ({ value: period.id, label: period.name }))}
          />
          <Combobox
            label={t("classes")}
            multiple
            value={classes.filter((option) => choice.classIds.includes(option.id))}
            onChange={(selected) => update({ classIds: selected.map((option) => option.id) })}
            options={classes}
          />
          <p className="text-xs text-brand-dark/60">{t("classesHint")}</p>
        </>
      )}
      {kind === "punch_pass" && (
        <Select
          label={t("kinds.punch_pass")}
          value={choice.passTypeId}
          onChange={(passTypeId) => update({ passTypeId })}
          options={passes}
        />
      )}
      {kind === "event" && (
        <Select
          label={t("kinds.event")}
          value={choice.eventId}
          onChange={(eventId) => update({ eventId })}
          options={events.map((event) => ({
            value: event.id,
            label: `${event.event_name} · ${formatDate(event.event_date)}`,
          }))}
        />
      )}
      {kind === "membership" && (
        <Select
          label={t("kinds.membership")}
          value={membershipChoice}
          onChange={(value) => update({ membership: value })}
          options={memberships}
        />
      )}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      {link ? (
        <div className="space-y-3">
          <p className="text-sm text-brand-dark">
            {t("ready", {
              title: link.title,
              amount: formatMoney(link.amount),
              date: formatDate(link.expiresAt),
            })}
          </p>
          <ShareLink
            url={link.url}
            phone={student.phone}
            message={t("message", {
              name: student.first_name ?? "",
              title: link.title,
              amount: formatMoney(link.amount),
              studio: activeTenant?.name ?? "",
            })}
          />
        </div>
      ) : (
        <Button onClick={create} disabled={working}>
          {working ? t("creating") : t("create")}
        </Button>
      )}
    </section>
  );
}

export default PaymentLinkCard;
