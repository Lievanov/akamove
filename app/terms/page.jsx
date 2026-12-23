import { getTranslations } from "next-intl/server";
import LegalPage from "@/app/components/legal/LegalPage";
import { TERMS_UPDATED, terms } from "@/app/components/legal/terms";

export async function generateMetadata() {
  const t = await getTranslations("legal");
  return { title: `${t("terms")} · RitmoPass` };
}

export default function TermsPage() {
  return <LegalPage page="terms" content={terms} updated={TERMS_UPDATED} />;
}
