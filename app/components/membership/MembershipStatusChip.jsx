"use client";
import { useTranslations } from "next-intl";
import { Chip } from "@/app/components/ui/Chip";
import { membershipStatus } from "@/api/membership/membership";

const TONE = { active: "success", ending: "warning", grace: "danger", ended: "neutral" };

function MembershipStatusChip({ membership, today, className }) {
  const t = useTranslations("memberships.status");
  const status = membershipStatus(membership, today);
  return <Chip label={t(status)} tone={TONE[status]} className={className} />;
}

export default MembershipStatusChip;
