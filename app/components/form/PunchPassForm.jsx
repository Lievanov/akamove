"use client";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import moment from "moment";
import { Button } from "@/app/components/ui/Button";
import { BackButton } from "@/app/components/ui/BackButton";
import { Alert } from "@/app/components/ui/Alert";
import TextInput from "@/app/components/ui/TextInput";
import { Select } from "@/app/components/ui/Select";
import { DatePicker } from "@/app/components/ui/DatePicker";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogActions,
} from "@/app/components/ui/Dialog";
import { sellPass, updatePass, expiryFromValidity } from "@/api/punch_pass/punch_pass";
import { useActiveTenant } from "@/app/context/TenantContext";
import { canAccess } from "@/app/dashboard/access";
import { useFormat } from "../utils/useFormat";
import { usePaymentMethods } from "../utils/usePaymentMethods";

const CUSTOM_TYPE = "custom";
const TYPES_PATH = "/dashboard/punch-passes/types";

const toDate = (isoDate) => (isoDate ? moment(isoDate, "YYYY-MM-DD").toDate() : null);
const toIsoDate = (date) => (date ? moment(date).format("YYYY-MM-DD") : null);

// Sell a pass to a student (`pass` null) or correct/extend one already sold.
// Picking a pass type fills in its name, entries, price and expiry; every
// field can still be changed for this sale. `inline` renders the form on the
// page (the Record payment card) instead of in a dialog.
const PunchPassForm = ({
  open = true,
  onOpenChange,
  studentId,
  pass,
  passTypes = [],
  onSaved,
  inline = false,
}) => {
  const t = useTranslations("punchPass.form");
  const tErrors = useTranslations("punchErrors");
  const tc = useTranslations("common");
  const { formatMoney } = useFormat();
  const { options: paymentMethodOptions } = usePaymentMethods(pass?.payment_method);
  const { activeTenant } = useActiveTenant();
  const isEdit = !!pass;
  const offeredTypes = passTypes.filter((type) => type.is_active);

  // A new sale starts from the first offered pass type.
  const initialValues = () => {
    if (pass) {
      return {
        name: pass.name,
        total_entries: pass.total_entries,
        price: pass.price,
        payment_method: pass.payment_method ?? "Card",
        purchased_on: toDate(pass.purchased_on),
        expires_on: toDate(pass.expires_on),
        notes: pass.notes ?? "",
      };
    }
    const firstType = offeredTypes[0];
    const purchasedOn = new Date();
    return {
      pass_type_id: firstType?.id ?? CUSTOM_TYPE,
      name: firstType?.name ?? "",
      total_entries: firstType?.total_entries ?? "",
      price: firstType?.price ?? "",
      payment_method: "Card",
      purchased_on: purchasedOn,
      expires_on: toDate(expiryFromValidity(toIsoDate(purchasedOn), firstType?.validity_days)),
      notes: "",
    };
  };

  // Default values (not just the reset below) so the inline form's selects
  // mount with a value: Radix Select doesn't show one set after mount.
  const {
    control,
    handleSubmit,
    reset,
    setValue,
    getValues,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: initialValues() });
  const [error, setError] = useState("");
  const typeId = watch("pass_type_id");
  const expiresOn = watch("expires_on");

  useEffect(() => {
    if (!open) return;
    setError("");
    reset(initialValues());
  }, [open, pass]);

  const applyType = (id) => {
    const type = passTypes.find((t) => t.id === id);
    if (!type) return;
    setValue("name", type.name);
    setValue("total_entries", type.total_entries);
    setValue("price", type.price);
    setValue(
      "expires_on",
      toDate(expiryFromValidity(toIsoDate(getValues("purchased_on")), type.validity_days))
    );
  };

  // Keep a type's validity window anchored to the purchase date.
  const onPurchaseDateChange = (date) => {
    setValue("purchased_on", date);
    const type = passTypes.find((t) => t.id === getValues("pass_type_id"));
    if (!isEdit && type?.validity_days) {
      setValue("expires_on", toDate(expiryFromValidity(toIsoDate(date), type.validity_days)));
    }
  };

  const onSubmit = async (data) => {
    const values = {
      name: data.name,
      total_entries: Number(data.total_entries),
      price: Number(data.price),
      payment_method: data.payment_method,
      purchased_on: toIsoDate(data.purchased_on),
      expires_on: toIsoDate(data.expires_on),
      notes: data.notes,
    };
    if (values.expires_on && values.expires_on < values.purchased_on) {
      setError(t("expiryBeforePurchase"));
      return;
    }
    const { error: saveError } = isEdit
      ? await updatePass(pass.id, values)
      : await sellPass({
          ...values,
          student_id: studentId,
          pass_type_id: data.pass_type_id === CUSTOM_TYPE ? null : data.pass_type_id,
        });
    if (saveError) setError(tErrors(saveError));
    else onSaved(isEdit ? t("updated") : t("sold"));
  };

  const typeOptions = [
    ...offeredTypes.map((type) => ({
      value: type.id,
      label: t("typeOption", {
        name: type.name,
        count: type.total_entries,
        price: formatMoney(type.price),
      }),
    })),
    { value: CUSTOM_TYPE, label: t("custom") },
  ];

  const submitButton = (
    <Button type="submit" disabled={isSubmitting}>
      {isSubmitting ? tc("saving") : isEdit ? tc("save") : t("sell")}
    </Button>
  );

  const form = (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      {!isEdit && offeredTypes.length === 0 && (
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
      )}
      {!isEdit && (
        <Select
          label={t("pass")}
          value={typeId}
          onChange={(value) => {
            setValue("pass_type_id", value);
            applyType(value);
          }}
          options={typeOptions}
        />
      )}
      <TextInput
        property="name"
        label={t("name")}
        placeholder={t("namePlaceholder")}
        errors={errors}
        control={control}
        required={t("nameRequired")}
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <TextInput
          property="total_entries"
          label={t("entries")}
          type="number"
          step="1"
          min="1"
          errors={errors}
          control={control}
          required={t("entriesRequired")}
          rules={{
            validate: (v) => {
              const n = Number(v);
              if (!Number.isInteger(n) || n < 1) return t("wholeNumber");
              if (isEdit && n < (pass.entries?.length ?? 0))
                return t("alreadyUsed", { count: pass.entries.length });
              return true;
            },
          }}
        />
        <TextInput
          property="price"
          label={t("price")}
          type="number"
          step="0.01"
          min="0"
          prefix="$"
          errors={errors}
          control={control}
          required={t("priceRequired")}
          rules={{ validate: (v) => Number(v) >= 0 || t("priceNegative") }}
        />
      </div>
      <Select
        label={t("paymentMethod")}
        property="payment_method"
        errors={errors}
        control={control}
        required={t("paymentMethodRequired")}
        options={paymentMethodOptions}
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <DatePicker
          label={t("purchaseDate")}
          value={watch("purchased_on")}
          onChange={onPurchaseDateChange}
        />
        <div>
          <DatePicker
            label={t("expires")}
            property="expires_on"
            control={control}
            errors={errors}
            placeholder={t("noExpiry")}
            endMonth={moment().add(5, "years").toDate()}
          />
          {expiresOn && (
            <button
              type="button"
              onClick={() => setValue("expires_on", null)}
              className="mt-1 text-sm text-brand-dark/60 underline hover:text-brand-dark"
            >
              {t("removeExpiry")}
            </button>
          )}
        </div>
      </div>
      <TextInput
        property="notes"
        label={t("notes")}
        rows={2}
        errors={errors}
        control={control}
      />
      {error && <p className="text-sm text-danger">{error}</p>}
      {inline ? (
        <div className="mt-6 flex justify-end gap-2">
          <BackButton routeTo="/dashboard/students" />
          {submitButton}
        </div>
      ) : (
        <DialogActions>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {tc("cancel")}
          </Button>
          {submitButton}
        </DialogActions>
      )}
    </form>
  );

  if (inline) return form;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>{isEdit ? t("editTitle") : t("sellTitle")}</DialogTitle>
        {form}
      </DialogContent>
    </Dialog>
  );
};

export default PunchPassForm;
