"use client";
import { useTranslations } from "next-intl";
import { PageHeader } from "@/app/components/ui/PageHeader";
import PunchPassTabs from "@/app/components/PunchPassTabs";
import PunchPassSales from "@/app/components/lists/PunchPassSales";

export default function PunchPassesPage() {
  const t = useTranslations("punchPasses");
  return (
    <>
      <PageHeader title={t("title")} />
      <PunchPassTabs />
      <div className="mx-auto mb-8 max-w-5xl px-4 pt-6">
        <PunchPassSales />
      </div>
    </>
  );
}
