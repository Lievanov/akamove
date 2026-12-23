"use client";
import { useTranslations } from "next-intl";
import { useActiveTenant } from "@/app/context/TenantContext";
import { SectionTabs } from "@/app/components/ui/SectionTabs";
import { canAccess } from "@/app/dashboard/access";

// Labels: punchPasses.tabs.<key>.
const TABS = [
  { key: "sold", href: "/dashboard/punch-passes" },
  { key: "types", href: "/dashboard/punch-passes/types" },
];

// Staff can only open the sold list; one tab alone isn't worth showing.
function PunchPassTabs() {
  const t = useTranslations("punchPasses");
  const { activeTenant } = useActiveTenant();
  const tabs = TABS.filter((tab) => canAccess(tab.href, activeTenant?.role));
  if (tabs.length < 2) return null;
  return (
    <SectionTabs
      label={t("tabs.label")}
      tabs={tabs.map((tab) => ({ href: tab.href, label: t(`tabs.${tab.key}`) }))}
    />
  );
}

export default PunchPassTabs;
