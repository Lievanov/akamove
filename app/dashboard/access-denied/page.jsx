"use client";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { Lock } from "lucide-react";
import { PageHeader } from "@/app/components/ui/PageHeader";
import { EmptyState } from "@/app/components/ui/EmptyState";
import { buttonVariants } from "@/app/components/ui/Button";

function AccessDenied() {
  const t = useTranslations("accessDenied");
  return (
    <>
      <PageHeader title={t("pageTitle")} />
      <div className="mx-auto max-w-5xl px-4 py-6">
        <EmptyState
          icon={Lock}
          title={t("title")}
          description={t("description")}
          action={
            <Link href="/dashboard" className={buttonVariants()}>
              {t("back")}
            </Link>
          }
        />
      </div>
    </>
  );
}

export default AccessDenied;
