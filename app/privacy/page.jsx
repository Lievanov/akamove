import { getTranslations } from "next-intl/server";
import LegalPage from "@/app/components/legal/LegalPage";
import { PRIVACY_UPDATED, privacy } from "@/app/components/legal/privacy";

export async function generateMetadata() {
  const t = await getTranslations("legal");
  return { title: `${t("privacy")} · RitmoPass` };
}

export default function PrivacyPage() {
  return <LegalPage page="privacy" content={privacy} updated={PRIVACY_UPDATED} />;
}
