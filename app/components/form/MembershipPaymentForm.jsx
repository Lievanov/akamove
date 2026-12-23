"use client";
import { useTranslations } from "next-intl";
import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { recordMembershipPayment } from "@/api/membership/membership";
import { useActiveTenant } from "@/app/context/TenantContext";
import { canAccess } from "@/app/dashboard/access";
import { Alert } from "@/app/components/ui/Alert";
import { BackButton } from "@/app/components/ui/BackButton";
import { Button } from "@/app/components/ui/Button";
import { Select } from "@/app/components/ui/Select";
import TextInput from "@/app/components/ui/TextInput";
import { useFormat } from "../utils/useFormat";
import { usePaymentMethods } from "../utils/usePaymentMethods";

const TYPES_PATH = "/dashboard/memberships/types";

const priceOf = (type, interval) => (interval === "year" ? type?.yearly_price : type?.monthly_price);
const intervalsOf = (type) => ["month", "year"].filter((interval) => priceOf(type, interval) != null);

// Records a month or a year of membership paid at the studio (the Record
// payment page's Membership tab). `membership`: the student's current one,
// so a renewal starts from the same type and interval.
function MembershipPaymentForm({ studentId, types, membership, onSaved, cancelTo = "/dashboard/students" }) {
  const t = useTranslations("memberships.form");
  const tErrors = useTranslations("memberships.errors");
  const tInterval = useTranslations("memberships.interval");
  const tc = useTranslations("common");
  const { formatDate } = useFormat();
  const { options: methodOptions } = usePaymentMethods();
  const { activeTenant } = useActiveTenant();
  const offered = types.filter((type) => type.is_active);
  const firstType = offered.find((type) => type.id === membership?.membership_type_id) ?? offered[0];
  const firstInterval = intervalsOf(firstType).includes(membership?.billing_interval)
    ? membership.billing_interval
    : intervalsOf(firstType)[0];
  const {
    control,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({
    defaultValues: {
      typeId: firstType?.id,
      interval: firstInterval,
      amount: priceOf(firstType, firstInterval) ?? "",
      method: "Cash",
    },
  });
  const [error, setError] = useState("");
  const type = offered.find((option) => option.id === watch("typeId"));
  const interval = watch("interval");

  const pick = (nextType, nextInterval) => {
    const allowed = intervalsOf(nextType);
    const chosen = allowed.includes(nextInterval) ? nextInterval : allowed[0];
    setValue("typeId", nextType.id);
    setValue("interval", chosen);
    setValue("amount", priceOf(nextType, chosen));
  };

  const onSubmit = async (data) => {
    setError("");
    const { data: saved, error: saveError } = await recordMembershipPayment({
      studentId,
      typeId: data.typeId,
      interval: data.interval,
      amount: Number(data.amount),
      method: data.method,
    });
    if (saveError) setError(tErrors(saveError));
    else onSaved(t("recorded", { name: saved.name, date: formatDate(saved.covers_to) }));
  };

  if (offered.length === 0) {
    return (
      <Alert severity="info" className="border-brand-dark/15 bg-brand-bone/50">
        {canAccess(TYPES_PATH, activeTenant?.role)
          ? t.rich("noTypesAdmin", {
              link: (chunks) => (
                <Link href={TYPES_PATH} className="font-semibold underline">
                  {chunks}
                </Link>
              ),
            })
          : t("noTypesStaff")}
      </Alert>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      {membership && (
        <p className="text-sm text-brand-dark/70">
          {t("current", { name: membership.name, date: formatDate(membership.paid_through) })}
        </p>
      )}
      <Select
        label={t("membership")}
        value={type?.id}
        onChange={(id) => pick(offered.find((option) => option.id === id), interval)}
        options={offered.map((option) => ({ value: option.id, label: option.name }))}
      />
      <Select
        label={t("interval")}
        value={interval}
        onChange={(value) => pick(type, value)}
        options={intervalsOf(type).map((value) => ({ value, label: tInterval(value) }))}
      />
      <TextInput
        property="amount"
        label={t("amount")}
        type="number"
        step="0.01"
        min="0"
        prefix="$"
        errors={errors}
        control={control}
        required={t("amountRequired")}
        rules={{ validate: (value) => Number(value) >= 0 || tErrors("invalid_amount") }}
      />
      <Select
        label={t("method")}
        property="method"
        errors={errors}
        control={control}
        required={t("methodRequired")}
        options={methodOptions}
      />
      {error && <p className="text-sm text-danger">{error}</p>}
      <div className="mt-6 flex justify-end gap-2">
        <BackButton routeTo={cancelTo} />
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? tc("saving") : t("record")}
        </Button>
      </div>
    </form>
  );
}

export default MembershipPaymentForm;
