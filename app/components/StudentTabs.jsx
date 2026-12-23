"use client";
import { useTranslations } from "next-intl";
import { SectionTabs } from "@/app/components/ui/SectionTabs";

// Labels: students.tabs.<key>.
const TABS = [
  { key: "all", href: "/dashboard/students" },
  { key: "renewals", href: "/dashboard/students/renewals" },
];

function StudentTabs() {
  const t = useTranslations("students");
  return (
    <SectionTabs
      label={t("tabs.label")}
      tabs={TABS.map((tab) => ({ href: tab.href, label: t(`tabs.${tab.key}`) }))}
    />
  );
}

export default StudentTabs;
