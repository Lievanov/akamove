import { Monogram } from "@/app/components/brand/Wordmark";
import { useTranslations } from "next-intl";

// Full-page branded loader for route handoffs (OAuth return → dashboard
// → onboarding), so the user sees one steady screen instead of each
// page flashing by. For in-page loading, use Loading.jsx.
function LoadingScreen({ label }) {
  const t = useTranslations("common");
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-screen flex-col items-center justify-center gap-4 bg-white"
    >
      <div className="relative flex h-16 w-16 items-center justify-center">
        <span className="absolute inset-0 animate-spin rounded-full border-2 border-brand-vermilion/15 border-t-brand-vermilion motion-reduce:animate-none" />
        <Monogram size={40} />
      </div>
      <p className="text-sm text-brand-dark/60">{label ?? t("gettingReady")}</p>
    </div>
  );
}

export default LoadingScreen;
