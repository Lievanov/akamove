"use client";
import { useTranslations } from "next-intl";
import { Drawer, DrawerContent } from "@/app/components/ui/Drawer";

// Plain-language definitions of the terms the dashboard uses, opened
// from the ? menu in every PageHeader. Text: messages glossary.<section>.
const GLOSSARY = [
  { section: "setup", terms: ["period", "location", "classType", "classLevel", "schedule", "defaultPrices"] },
  { section: "daily", terms: ["payment", "credit", "event", "privateLesson", "notes"] },
  { section: "team", terms: ["admin", "staff"] },
];

function GlossaryDrawer({ open, onOpenChange }) {
  const t = useTranslations("glossary");
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent
        title={t("title")}
        description={t("description")}
      >
        <div className="space-y-8">
          {GLOSSARY.map((section) => (
            <section key={section.section}>
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-brand-dark/50">
                {t(`${section.section}.heading`)}
              </h3>
              <dl className="space-y-4">
                {section.terms.map((term) => (
                  <div key={term}>
                    <dt className="text-sm font-semibold text-brand-dark">
                      {t(`${section.section}.${term}.term`)}
                    </dt>
                    <dd className="mt-0.5 text-sm leading-relaxed text-brand-dark/70">
                      {t(`${section.section}.${term}.definition`)}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </DrawerContent>
    </Drawer>
  );
}

export default GlossaryDrawer;
