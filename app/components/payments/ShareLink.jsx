"use client";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Check, Copy, MessageCircle } from "lucide-react";
import { Button, buttonVariants } from "@/app/components/ui/Button";

// WhatsApp wants the full number: Salvadoran numbers are stored as 8
// digits, others already carry their country code.
const whatsappNumber = (phone) => {
  const digits = phone?.replace(/\D/g, "") ?? "";
  return digits.length === 8 ? `503${digits}` : digits;
};

export const whatsappHref = (phone, text) =>
  `https://wa.me/${whatsappNumber(phone)}?text=${encodeURIComponent(text)}`;

// A payment link to hand to the student: copy it, or open WhatsApp with
// the message written (staff press send).
function ShareLink({ url, message, phone }) {
  const t = useTranslations("onlinePayments.share");
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // No clipboard access: the address is on screen to select.
    }
  };

  return (
    <div className="space-y-3">
      <p className="select-all break-all rounded-md bg-brand-bone/50 px-3 py-2 text-sm text-brand-dark">{url}</p>
      <div className="flex flex-wrap gap-2">
        <a
          href={whatsappHref(phone, `${message} ${url}`)}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonVariants()}
        >
          <MessageCircle className="mr-2 h-4 w-4" aria-hidden="true" />
          {t("whatsapp")}
        </a>
        <Button variant="outline" onClick={copy}>
          {copied ? (
            <Check className="mr-2 h-4 w-4" aria-hidden="true" />
          ) : (
            <Copy className="mr-2 h-4 w-4" aria-hidden="true" />
          )}
          <span aria-live="polite">{copied ? t("copied") : t("copy")}</span>
        </Button>
      </div>
    </div>
  );
}

export default ShareLink;
