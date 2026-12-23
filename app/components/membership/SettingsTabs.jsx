"use client";
import { useTranslations } from "next-intl";
import { SectionTabs } from "@/app/components/ui/SectionTabs";
import { useActiveTenant } from "@/app/context/TenantContext";
import { availableInMarket } from "@/app/dashboard/access";

// Labels: settings.tabs.<key>.
const TABS = [
  { key: "general", href: "/dashboard/settings" },
  { key: "locations", href: "/dashboard/locations" },
  { key: "instructors", href: "/dashboard/instructors" },
  { key: "onlinePayments", href: "/dashboard/settings/online-payments" },
  { key: "membership", href: "/dashboard/settings/membership" },
];

function SettingsTabs() {
  const t = useTranslations("settings");
  const { activeTenant } = useActiveTenant();
  const tabs = TABS.filter((tab) => availableInMarket(tab.href, activeTenant?.market));
  return (
    <SectionTabs
      label={t("tabs.label")}
      tabs={tabs.map((tab) => ({ href: tab.href, label: t(`tabs.${tab.key}`) }))}
    />
  );
}

export default SettingsTabs;
