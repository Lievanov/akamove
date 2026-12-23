import "server-only";
import { getTranslations } from "next-intl/server";
import supabaseAdmin from "@/lib/supabase/admin";
import { appUrl } from "@/lib/billing/route";
import { MARKETS, intlLocaleFor, isLocale } from "@/lib/market";
import { sendEmail } from "./send";

// Every automatic email, with its text in messages emails.<name>.*:
// subject, title, body and (when there's a link) button.

const escapeHtml = (text) =>
  String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Same look as supabase/templates/.
const layout = ({ title, body, button, url, footer }) => `
<div style="font-family: -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; color: #0B1F18;">
  <p style="font-size: 18px; font-weight: 700; color: #0F372B; margin: 0 0 24px;">Ritmo<span style="color: #C42A1E;">Pass</span></p>
  <h1 style="font-size: 22px; margin: 0 0 12px;">${escapeHtml(title)}</h1>
  <p style="font-size: 15px; line-height: 1.5;">${escapeHtml(body)}</p>
${url ? `  <p style="margin: 24px 0;"><a href="${escapeHtml(url)}" style="display: inline-block; background: #C42A1E; color: #ffffff; text-decoration: none; font-weight: 600; padding: 12px 20px; border-radius: 8px;">${escapeHtml(button)}</a></p>` : ""}
  <p style="font-size: 13px; line-height: 1.5; color: #53675D;">${escapeHtml(footer)}</p>
</div>`;

const money = (amount, locale) =>
  new Intl.NumberFormat(intlLocaleFor(locale), { style: "currency", currency: "USD" }).format(amount);

// "2026-12-22" or a timestamp → "22 de diciembre de 2026". Plain dates
// have no timezone: read as UTC so they don't move a day.
export const longDate = (value, locale) =>
  new Intl.DateTimeFormat(intlLocaleFor(locale), {
    dateStyle: "long",
    timeZone: /^\d{4}-\d{2}-\d{2}$/.test(value) ? "UTC" : MARKETS.sv.timeZone,
  }).format(new Date(value));

async function deliver({ name, key, to, locale, values, url }) {
  const t = await getTranslations({ locale, namespace: "emails" });
  const title = t(`${name}.title`, values);
  const body = t(`${name}.body`, values);
  const button = url && t(`${name}.button`, values);
  const footer = t(values.studio ? "footerStudio" : "footer", values);
  return sendEmail({
    key: `${key}:${to}`,
    to,
    subject: t(`${name}.subject`, values),
    html: layout({ title, body, button, url, footer }),
    text: [title, body, url && `${button}: ${url}`, footer].filter(Boolean).join("\n\n"),
  });
}

// The studio's admins, each in their own language (Spanish until they
// choose one).
async function studioAdmins(tenantId) {
  const { data, error } = await supabaseAdmin
    .from("user_tenant")
    .select("user_id")
    .eq("tenant_id", tenantId)
    .eq("role", "admin");
  if (error) throw error;
  return Promise.all(
    data.map(async ({ user_id }) => {
      const [{ data: account }, { data: profile }] = await Promise.all([
        supabaseAdmin.auth.admin.getUserById(user_id),
        supabaseAdmin.from("profiles").select("locale").eq("id", user_id).maybeSingle(),
      ]);
      return { email: account?.user?.email, locale: isLocale(profile?.locale) ? profile.locale : "es" };
    })
  ).then((admins) => admins.filter((admin) => admin.email));
}

// name: "studioDueSoon" | "studioDue" | "studioGrace" | "studioReceipt"
// values(locale): the message's arguments.
export async function emailStudio(tenantId, name, key, values) {
  const url = appUrl("/dashboard/settings/membership", "sv");
  const results = [];
  for (const { email, locale } of await studioAdmins(tenantId)) {
    results.push(await deliver({ name, key, to: email, locale, url, values: values(locale) }));
  }
  return results;
}

export async function emailStudent({ student, studio, name, key, values, url }) {
  if (!student.email) return "no_email";
  let locale = "es";
  if (student.profile_id) {
    const { data } = await supabaseAdmin.from("profiles").select("locale").eq("id", student.profile_id).maybeSingle();
    if (isLocale(data?.locale)) locale = data.locale;
  }
  return deliver({ name, key, to: student.email, locale, url, values: { ...values(locale), studio } });
}

// A studio paid its plan (wompi_payment.id). Never throws.
export async function sendStudioReceipt(paymentId) {
  try {
    const { data: payment, error } = await supabaseAdmin
      .from("wompi_payment")
      .select("tenant_id, plan, amount, paid_through_after")
      .eq("id", paymentId)
      .single();
    if (error) throw error;
    await emailStudio(payment.tenant_id, "studioReceipt", `studio-receipt:${paymentId}`, (locale) => ({
      plan: payment.plan === "pro studio" ? "Pro Studio" : "Studio",
      amount: money(payment.amount, locale),
      date: longDate(payment.paid_through_after, locale),
    }));
  } catch (error) {
    console.error("[email] studio receipt failed", error);
  }
}

// A student paid an order. Never throws.
export async function sendOrderReceipt(orderId) {
  try {
    const { data: order, error } = await supabaseAdmin
      .from("student_order")
      .select("id, title, amount, student:student_id(email, profile_id), tenant:tenant_id(name)")
      .eq("id", orderId)
      .single();
    if (error) throw error;
    if (!order.student) return;
    await emailStudent({
      student: order.student,
      studio: order.tenant.name,
      name: "orderReceipt",
      key: `order-receipt:${order.id}`,
      values: (locale) => ({ title: order.title, amount: money(order.amount, locale) }),
    });
  } catch (error) {
    console.error("[email] order receipt failed", error);
  }
}
