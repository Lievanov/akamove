"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Input } from "@/app/components/ui/Input";
import { Button } from "@/app/components/ui/Button";
import { Alert } from "@/app/components/ui/Alert";

function DeleteAccountPage() {
  const t = useTranslations("deleteAccount");
  const [email, setEmail] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch("/api/account/delete-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, reason }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || t("failed"));
      setSubmitted(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg px-4 py-12">
      <h1 className="text-2xl font-semibold text-brand-dark">{t("title")}</h1>
      <p className="mt-2 text-sm text-brand-dark/60">
        {t("intro")}
      </p>

      <h2 className="mt-6 text-lg font-semibold text-brand-dark">{t("whatTitle")}</h2>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-brand-dark">
        <li>{t("what.login")}</li>
        <li>{t("what.profile")}</li>
        <li>{t("what.push")}</li>
      </ul>
      <p className="mt-4 text-sm text-brand-dark/60">
        {t("retained")}
      </p>

      {submitted ? (
        <div className="mt-6">
          <Alert severity="success">
            {t("received")}
          </Alert>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-6 space-y-4 rounded-lg border border-brand-dark/10 p-6">
          <div>
            <label className="mb-1 block text-sm font-medium text-brand-dark">
              {t("email")}
            </label>
            <Input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-brand-dark">
              {t("reason")}
            </label>
            <Input
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
          {error && <Alert severity="error">{error}</Alert>}
          <div className="flex justify-end">
            <Button type="submit" disabled={submitting}>
              {submitting ? t("submitting") : t("submit")}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

export default DeleteAccountPage;
