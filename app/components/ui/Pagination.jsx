"use client";
import { useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { IconButton } from "./IconButton";

function Pagination({ page, totalItems, pageSize, onChange }) {
  const pageCount = Math.max(1, Math.ceil(totalItems / pageSize));

  const t = useTranslations("ui.pagination");

  if (pageCount <= 1) return null;

  return (
    <div className="flex items-center justify-center gap-4">
      <IconButton
        aria-label={t("previous")}
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
      >
        <ChevronLeft className="h-4 w-4" />
      </IconButton>
      <span className="text-sm text-brand-dark/70">
        {t("status", { page, pageCount })}
      </span>
      <IconButton
        aria-label={t("next")}
        disabled={page >= pageCount}
        onClick={() => onChange(page + 1)}
      >
        <ChevronRight className="h-4 w-4" />
      </IconButton>
    </div>
  );
}

export { Pagination };
