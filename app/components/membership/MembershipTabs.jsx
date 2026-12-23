"use client";
import { useTranslations } from "next-intl";
import { useActiveTenant } from "@/app/context/TenantContext";
import { SectionTabs } from "@/app/components/ui/SectionTabs";
import { canAccess } from "@/app/dashboard/access";

// Labels: memberships.tabs.<key>.
const TABS = [
  { key: "members", href: "/dashboard/memberships" },
  { key: "types", href: "/dashboard/memberships/types" },
];

// Staff can only open the member list; one tab alone isn't worth showing.
function MembershipTabs() {
  const t = useTranslations("memberships");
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

export default MembershipTabs;
