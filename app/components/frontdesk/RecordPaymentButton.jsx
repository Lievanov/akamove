"use client";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/app/components/ui/Button";
import { Dialog, DialogContent, DialogTitle } from "@/app/components/ui/Dialog";
import { paymentHref } from "@/lib/returnTo";
import StudentSearch from "./StudentSearch";

// "Record payment" for pages that aren't about one student: find them
// first, then the usual form. `returnTo` is where to land afterwards.
function RecordPaymentButton({ returnTo }) {
  const t = useTranslations("students");
  const tSearch = useTranslations("studentSearch");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>{t("recordPayment")}</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogTitle>{t("recordPayment")}</DialogTitle>
          <StudentSearch
            label={tSearch("whoPays")}
            onSelect={(student) => router.push(paymentHref(student.id, { returnTo }))}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}

export default RecordPaymentButton;
