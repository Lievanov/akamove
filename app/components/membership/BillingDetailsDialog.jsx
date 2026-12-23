"use client";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { getBillingDetails, saveBillingDetails } from "@/api/billing/billing";
import { Button } from "@/app/components/ui/Button";
import { Dialog, DialogActions, DialogContent, DialogTitle } from "@/app/components/ui/Dialog";
import { Select } from "@/app/components/ui/Select";
import TextInput from "@/app/components/ui/TextInput";

const EMPTY = {
  document_type: "factura",
  legal_name: "",
  tax_id: "",
  nrc: "",
  activity: "",
  address: "",
  email: "",
};
const TYPES = ["factura", "credito_fiscal"];

const digitsBetween = (min, max) => (value) => {
  const count = value.replace(/\D/g, "").length;
  return count >= min && count <= max;
};

// Who the electronic invoice (DTE) for the studio's RitmoPass payments is
// made out to. Needed before the first payment. `submitLabel` says what
// happens next ("Save and pay").
function BillingDetailsDialog({ open, onOpenChange, tenantId, submitLabel, onSaved }) {
  const t = useTranslations("billingDetails");
  const tc = useTranslations("common");
  const {
    control,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: EMPTY });
  const [error, setError] = useState("");
  const isCredito = watch("document_type") === "credito_fiscal";

  useEffect(() => {
    if (!open) return;
    setError("");
    getBillingDetails(tenantId).then(({ data }) => {
      reset(
        Object.fromEntries(Object.entries(EMPTY).map(([key, empty]) => [key, data?.[key] ?? empty]))
      );
    });
  }, [open, tenantId, reset]);

  const onSubmit = async (data) => {
    if (await saveBillingDetails(tenantId, data)) onSaved();
    else setError(t("saveFailed"));
  };

  const field = (property, extra = {}) => (
    <TextInput
      property={property}
      label={t(property)}
      errors={errors}
      control={control}
      required={t("required")}
      {...extra}
    />
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>{t("title")}</DialogTitle>
        <p className="mb-4 text-sm text-brand-dark/70">{t("body")}</p>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Select
            label={t("document_type")}
            property="document_type"
            errors={errors}
            control={control}
            required={t("required")}
            options={TYPES.map((value) => ({ value, label: t(`types.${value}`) }))}
          />
          {field("legal_name")}
          {field("tax_id", {
            // DUI: 9 digits, NIT: 14.
            rules: { validate: (value) => digitsBetween(9, 14)(value) || t("taxIdInvalid") },
          })}
          {isCredito && (
            <>
              {field("nrc", { rules: { validate: (value) => digitsBetween(2, 8)(value) || t("nrcInvalid") } })}
              {field("activity")}
            </>
          )}
          {field("address")}
          {field("email", { type: "email" })}
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <DialogActions>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              {tc("cancel")}
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? tc("saving") : submitLabel}
            </Button>
          </DialogActions>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default BillingDetailsDialog;
