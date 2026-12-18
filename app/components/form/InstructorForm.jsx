"use client";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { BackButton } from "@/app/components/ui/BackButton";
import { Button } from "@/app/components/ui/Button";
import TextInput from "@/app/components/ui/TextInput";

const InstructorForm = ({ onSubmit, instructor }) => {
  const t = useTranslations("instructors.form");
  const tc = useTranslations("common");
  const {
    control,
    setValue,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm();

  useEffect(() => {
    if (instructor) {
      setValue("name", instructor.name);
    }
  }, [instructor]);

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
          </div>
          <div className="mt-6 flex justify-end gap-2">
            <BackButton routeTo="/dashboard/instructors" />
            <Button type="submit" autoFocus disabled={isSubmitting}>
              {isSubmitting ? tc("saving") : instructor ? t("update") : t("create")}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default InstructorForm;
