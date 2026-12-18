"use client";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { BackButton } from "@/app/components/ui/BackButton";
import { Button } from "@/app/components/ui/Button";
import { Switch } from "@/app/components/ui/Switch";
import TextInput from "@/app/components/ui/TextInput";

const LocationForm = ({ onSubmit, location }) => {
  const t = useTranslations("locations.form");
  const tc = useTranslations("common");
  const {
    control,
    setValue,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: { is_active: true } });

  useEffect(() => {
    if (location) {
      setValue("name", location.name);
      setValue("address", location.address);
      setValue("phone", location.phone ?? "");
      setValue("capacity", location.capacity ?? "");
      setValue("is_active", location.is_active);
      setValue("notes", location.notes ?? "");
    }
  }, [location]);

  return (
    <div className="mx-auto max-w-2xl px-4 pb-8">
      <div className="my-6 rounded-lg border border-brand-dark/10 bg-white p-6 md:my-10 md:p-8">
        <form onSubmit={handleSubmit(onSubmit)}>
          <div className="space-y-4 border-t border-brand-dark/10 pt-6">
            <TextInput
              property="name"
              label={t("name")}
              errors={errors}
              control={control}
              required={t("nameRequired")}
              placeholder={t("namePlaceholder")}
            />
            <TextInput
              property="address"
              label={t("address")}
              errors={errors}
              control={control}
              required={t("addressRequired")}
              placeholder={t("addressPlaceholder")}
            />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <TextInput
                property="phone"
                label={t("phone")}
                errors={errors}
                control={control}
                placeholder={t("phonePlaceholder")}
              />
              <TextInput
                property="capacity"
                label={t("capacity")}
                errors={errors}
                control={control}
                placeholder="30"
                type="number"
              />
            </div>
            <TextInput
              property="notes"
              label={t("notes")}
              errors={errors}
              control={control}
              placeholder={t("notesPlaceholder")}
              rows={3}
            />
            <div>
              <Switch property="is_active" label={t("active")} control={control} />
              <p className="mt-1 text-xs text-brand-dark/50">
                {t("activeHint")}
              </p>
            </div>
          </div>
          <div className="mt-6 flex justify-end gap-2">
            <BackButton routeTo="/dashboard/locations" />
            <Button type="submit" autoFocus disabled={isSubmitting}>
              {isSubmitting ? tc("saving") : location ? t("update") : t("create")}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default LocationForm;
