"use client";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { Button } from "./Button";

function BackButton({ routeTo, className }) {
  const router = useRouter();
  const t = useTranslations("common");

  const handleBack = () => {
    if (window.history.length > 1) {
      router.back();
    } else {
      router.push(routeTo || "/dashboard/students");
    }
  };

  return (
    <Button variant="outline" onClick={handleBack} className={className}>
      {t("cancel")}
    </Button>
  );
}

export { BackButton };
