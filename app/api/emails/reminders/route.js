import { cronRoute } from "@/lib/cron";
import { sendReminders } from "@/lib/email/reminders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Daily: studios whose plan, and students whose membership, is about to end.
export const GET = cronRoute("email reminders", sendReminders);
