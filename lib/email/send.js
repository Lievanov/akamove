import "server-only";
import supabaseAdmin from "@/lib/supabase/admin";

// Sends one email through Resend (RESEND_API_KEY, EMAIL_FROM). `key`
// names it in email_log, so running a job twice never sends it twice.
// → "sent" | "duplicate" | "off" (no provider set up) | "failed"
//
// Never throws: an email must not undo the payment it's about.
//
// MAILPIT_URL (local and tests) delivers to the local fake inbox instead.

const from = () => process.env.EMAIL_FROM || "RitmoPass <no-reply@ritmopass.test>";

async function viaMailpit({ to, subject, html, text }) {
  const [, name, email] = from().match(/^(.*)<(.+)>$/) ?? [null, "", from()];
  return fetch(`${process.env.MAILPIT_URL}/api/v1/send`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      From: { Email: email.trim(), Name: name.trim() },
      To: [{ Email: to }],
      Subject: subject,
      HTML: html,
      Text: text,
    }),
  });
}

const viaResend = ({ key, to, subject, html, text }) =>
  fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
      "Idempotency-Key": key.slice(0, 256),
    },
    body: JSON.stringify({ from: from(), to: [to], subject, html, text }),
  });

export async function sendEmail(message) {
  const send = process.env.MAILPIT_URL ? viaMailpit : process.env.RESEND_API_KEY ? viaResend : null;
  if (!send) return "off";
  const { key, to } = message;
  try {
    // Claim it first: of two runs at once, one sends.
    const { data: claimed, error } = await supabaseAdmin
      .from("email_log")
      .upsert({ key, recipient: to }, { onConflict: "key", ignoreDuplicates: true })
      .select("key");
    if (error) throw error;
    if (!claimed.length) return "duplicate";

    const response = await send(message);
    if (response.ok) return "sent";
    throw new Error(`${response.status}: ${(await response.text()).slice(0, 300)}`);
  } catch (error) {
    console.error(`[email] ${key} failed`, error);
    // Let the next run try again.
    await supabaseAdmin.from("email_log").delete().eq("key", key);
    return "failed";
  }
}
