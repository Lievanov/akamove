"use client";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import {
  connectPaymentAccount,
  disconnectPaymentAccount,
  getPaymentAccount,
} from "@/api/online_payments/online_payments";
import { useActiveTenant } from "@/app/context/TenantContext";
import Loading from "@/app/components/Loading";
import SettingsTabs from "@/app/components/membership/SettingsTabs";
import { usePaymentsErrorText } from "@/app/components/payments/usePaymentsErrorText";
import { Alert } from "@/app/components/ui/Alert";
import { Button } from "@/app/components/ui/Button";
import { Checkbox } from "@/app/components/ui/Checkbox";
import { Chip } from "@/app/components/ui/Chip";
import { ConfirmDialog } from "@/app/components/ui/ConfirmDialog";
import { PageHeader } from "@/app/components/ui/PageHeader";
import { Select } from "@/app/components/ui/Select";
import TextInput from "@/app/components/ui/TextInput";
import { Toast } from "@/app/components/ui/Toast";
import { useFormat } from "@/app/components/utils/useFormat";

const NAMES = { wompi: "Wompi", n1co: "N1co" };
const EMPTY = { provider: "wompi", clientId: "", secret: "", webhookSecret: "", isTest: false };

const cardClass = "my-6 rounded-lg border border-brand-dark/10 bg-white p-6 md:my-10 md:p-8";

// The keys to connect an account, or replace a connected one's.
function KeysForm({ account, onSaved, onCancel }) {
  const t = useTranslations("onlinePayments.settings");
  const tc = useTranslations("common");
  const errorText = usePaymentsErrorText();
  const {
    control,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm({
    defaultValues: {
      ...EMPTY,
      provider: account?.provider ?? "wompi",
      clientId: account?.clientId ?? "",
      isTest: account?.isTest ?? false,
    },
  });
  const [error, setError] = useState("");
  const provider = watch("provider");
  // Its keys are write-only, so a connected N1co can change its webhook
  // secret without entering the key again.
  const keepsKey = provider === "n1co" && account?.provider === "n1co";

  const onSubmit = async (data) => {
    setError("");
    const { error: saveError } = await connectPaymentAccount(data);
    if (saveError) setError(errorText(saveError));
    else onSaved();
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="mt-4 space-y-4" autoComplete="off">
      <Select
        label={t("provider")}
        value={provider}
        onChange={(value) => setValue("provider", value)}
        options={Object.entries(NAMES).map(([value, label]) => ({ value, label }))}
      />
      <p className="text-sm text-brand-dark/70">{t(`where.${provider}`)}</p>
      {provider === "wompi" && (
        <TextInput
          property="clientId"
          label={t("appId")}
          errors={errors}
          control={control}
          required={t("required")}
        />
      )}
      <TextInput
        property="secret"
        type="password"
        label={provider === "wompi" ? t("apiSecret") : t("secretKey")}
        placeholder={keepsKey ? t("keepKey") : undefined}
        errors={errors}
        control={control}
        required={keepsKey ? undefined : t("required")}
      />
      {provider === "n1co" && (
        <Checkbox property="isTest" label={t("sandbox")} control={control} />
      )}
      {account && account.provider !== provider && (
        <Alert severity="warning">
          {t("replaces", { current: NAMES[account.provider], next: NAMES[provider] })}
        </Alert>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        {onCancel && (
          <Button variant="ghost" onClick={onCancel}>
            {tc("cancel")}
          </Button>
        )}
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? t("checking") : t("connect")}
        </Button>
      </div>
    </form>
  );
}

// N1co doesn't take our webhook address with each link: the studio enters
// it in N1co's portal, which then shows the secret that signs it.
function N1coWebhook({ account, onSaved }) {
  const t = useTranslations("onlinePayments.settings");
  const tc = useTranslations("common");
  const errorText = usePaymentsErrorText();
  const {
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: { webhookSecret: "" } });
  const [error, setError] = useState("");

  const onSubmit = async ({ webhookSecret }) => {
    setError("");
    const { error: saveError } = await connectPaymentAccount({ provider: "n1co", webhookSecret });
    if (saveError) {
      setError(errorText(saveError));
      return;
    }
    reset();
    onSaved();
  };

  return (
    <div className="mt-6 border-t border-brand-dark/10 pt-6">
      <h3 className="font-semibold text-brand-dark">
        {account.hasWebhookSecret ? t("webhook.done") : t("webhook.title")}
      </h3>
      <p className="mt-1 text-sm text-brand-dark/70">{t("webhook.body")}</p>
      <p className="mt-3 select-all break-all rounded-md bg-brand-bone/50 px-3 py-2 text-sm text-brand-dark">
        {account.webhookUrl}
      </p>
      <form onSubmit={handleSubmit(onSubmit)} className="mt-4 space-y-3" autoComplete="off">
        <TextInput
          property="webhookSecret"
          type="password"
          label={t("webhook.secret")}
          placeholder={account.hasWebhookSecret ? t("keepKey") : undefined}
          errors={errors}
          control={control}
          required={t("required")}
        />
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <div className="flex justify-end">
          <Button type="submit" variant="outline" disabled={isSubmitting}>
            {isSubmitting ? tc("saving") : t("webhook.save")}
          </Button>
        </div>
      </form>
    </div>
  );
}

// Settings → Online payments (sv studios, admins): the Wompi or N1co
// account students pay into. One at a time.
export default function OnlinePaymentsSettings() {
  const t = useTranslations("onlinePayments.settings");
  const tSettings = useTranslations("settings");
  const { formatDate } = useFormat();
  const errorText = usePaymentsErrorText();
  const { activeTenant } = useActiveTenant();
  const [account, setAccount] = useState(undefined);
  const [loadError, setLoadError] = useState("");
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [alert, setAlert] = useState({ text: "", severity: "" });

  const load = useCallback(async () => {
    const { data, error } = await getPaymentAccount();
    setLoadError(error ?? "");
    setAccount(data?.account ?? null);
  }, []);

  useEffect(() => {
    if (activeTenant?.id) load();
  }, [activeTenant?.id, load]);

  const saved = async () => {
    setEditing(false);
    setAlert({ text: t("saved"), severity: "success" });
    await load();
  };

  const disconnect = async () => {
    const { error } = await disconnectPaymentAccount();
    setAlert(
      error ? { text: errorText(error), severity: "error" } : { text: t("disconnected"), severity: "success" }
    );
    await load();
  };

  return (
    <>
      {alert.text && (
        <Toast
          text={alert.text}
          severity={alert.severity}
          duration={5000}
          onExited={() => setAlert({ text: "", severity: "" })}
        />
      )}
      <PageHeader title={tSettings("title")} />
      <SettingsTabs />
      <div className="mx-auto max-w-2xl px-4 pb-8">
        {account === undefined ? (
          <Loading variant="form-page" />
        ) : loadError ? (
          <Alert severity="error" className="mt-6">
            {errorText(loadError)}
          </Alert>
        ) : (
          <div className={cardClass}>
            <h2 className="text-lg font-semibold text-brand-dark">{t("title")}</h2>
            <p className="mt-1 text-sm text-brand-dark/60">{t("body")}</p>

            {account && !editing && (
              <>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <span className="font-medium text-brand-dark">
                    {[NAMES[account.provider], account.name].filter(Boolean).join(" · ")}
                  </span>
                  <Chip
                    label={account.isTest ? t("testAccount") : t("connected")}
                    tone={account.isTest ? "warning" : "success"}
                  />
                </div>
                <p className="mt-1 text-sm text-brand-dark/60">
                  {t("since", { date: formatDate(account.connectedAt) })}
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button variant="outline" onClick={() => setEditing(true)}>
                    {t("change")}
                  </Button>
                  <Button variant="ghost" onClick={() => setConfirming(true)}>
                    {t("disconnect")}
                  </Button>
                </div>
                {account.provider === "n1co" && <N1coWebhook account={account} onSaved={saved} />}
              </>
            )}
            {(!account || editing) && (
              <KeysForm account={account} onSaved={saved} onCancel={account ? () => setEditing(false) : null} />
            )}
            <p className="mt-6 text-xs text-brand-dark/60">{t("safety")}</p>
          </div>
        )}
      </div>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t("disconnectDialog.title")}
        description={t("disconnectDialog.body")}
        confirmLabel={t("disconnect")}
        danger
        onConfirm={disconnect}
      />
    </>
  );
}
