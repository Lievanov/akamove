import { expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { PASSWORD } from "./fixtures.mjs";

const SUPABASE_URL = "http://127.0.0.1:54321";
const MAILPIT_URL = "http://127.0.0.1:54324";

// Signs in through the real /login form and waits for the dashboard.
export async function login(page, email, password = PASSWORD) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard|\/onboarding/);
}

// A supabase-js client signed in as a seeded user — for RLS checks that
// don't need a browser.
export async function clientAs(email, password = PASSWORD) {
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const client = createClient(SUPABASE_URL, anonKey, { auth: { persistSession: false } });
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`${email}: ${error.message}`);
  return client;
}

// A unique fake address per test run, so sign-up tests don't collide.
export const uniqueEmail = (prefix) =>
  `${prefix}+${Date.now()}${Math.floor(Math.random() * 1000)}@akamove.test`;

// Waits for the newest email to `to` in Mailpit and returns the first
// link in it (confirmation / password reset).
export async function latestEmailLink(to, { timeout = 15_000 } = {}) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const res = await fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`);
    const { messages = [] } = await res.json();
    if (messages.length) {
      const msg = await (await fetch(`${MAILPIT_URL}/api/v1/message/${messages[0].ID}`)).json();
      const link = msg.HTML?.match(/href="([^"]+)"/)?.[1] ?? msg.Text?.match(/https?:\/\/\S+/)?.[0];
      if (link) return link.replaceAll("&amp;", "&");
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`No email to ${to} within ${timeout}ms`);
}

// The heading of the newest email to `to` (its language, for the
// templates in supabase/templates/).
export async function latestEmailHeading(to, { timeout = 15_000 } = {}) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const res = await fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`);
    const { messages = [] } = await res.json();
    if (messages.length) {
      const msg = await (await fetch(`${MAILPIT_URL}/api/v1/message/${messages[0].ID}`)).json();
      const heading = msg.HTML?.match(/<h1[^>]*>([^<]+)</)?.[1];
      if (heading) return heading.trim();
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`No email to ${to} within ${timeout}ms`);
}

// Every email to `to` in Mailpit, newest first ({ Subject, … }).
export async function emailsTo(to) {
  const res = await fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`);
  return (await res.json()).messages ?? [];
}

// Service-role client (bypasses RLS) for setting up throwaway test data.
export const adminClient = () =>
  createClient(SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

// A confirmed throwaway user, a studio and a student record — for specs
// that shouldn't touch the seeded fixtures.
// Every id in app/components/onboarding/tours.js.
const TOURS = ["staff-welcome", "settings", "locations", "classes", "classes-update", "periods", "period-form", "students", "payments", "events"];

export async function makeUser(prefix) {
  const email = uniqueEmail(prefix);
  const { data, error } = await adminClient().auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
  if (error) throw error;
  // A first visit opens the page's tour half a second in, over whatever the
  // test is clicking.
  const { error: toursError } = await adminClient().from("profiles").update({ tours_seen: TOURS }).eq("id", data.user.id);
  if (toursError) throw toursError;
  return { id: data.user.id, email };
}

export async function makeStudio(name, { market = "us", plan = "studio" } = {}) {
  const { data, error } = await adminClient().from("tenant").insert({ name, plan, market }).select("id").single();
  if (error) throw error;
  return data.id;
}

export async function makeStudent(tenantId, email, first_name = "Sam") {
  const { data, error } = await adminClient()
    .from("student")
    .insert({ tenant_id: tenantId, first_name, last_name: "Student", email })
    .select("id")
    .single();
  if (error) throw error;
  return data.id;
}

// Writes a Y4M video file that shows `text` as a QR code, for Chromium's
// fake camera (--use-file-for-fake-video-capture). Chromium loops it.
export async function writeQrVideo(path, text, { width = 640, height = 480 } = {}) {
  const { default: QRCode } = await import("qrcode");
  const { writeFile } = await import("node:fs/promises");
  const qr = QRCode.create(text, { errorCorrectionLevel: "M" });
  const modules = qr.modules.size;
  const scale = Math.floor((Math.min(width, height) * 0.8) / (modules + 8));
  const size = (modules + 8) * scale;
  const left = Math.floor((width - size) / 2);
  const top = Math.floor((height - size) / 2);

  const y = Buffer.alloc(width * height, 235);
  for (let row = 0; row < modules; row++) {
    for (let col = 0; col < modules; col++) {
      if (!qr.modules.get(row, col)) continue;
      for (let dy = 0; dy < scale; dy++) {
        const offset = (top + (row + 4) * scale + dy) * width + left + (col + 4) * scale;
        y.fill(16, offset, offset + scale);
      }
    }
  }
  const chroma = Buffer.alloc((width / 2) * (height / 2), 128);
  const header = Buffer.from(`YUV4MPEG2 W${width} H${height} F10:1 Ip A1:1 C420jpeg\n`);
  const frame = Buffer.concat([Buffer.from("FRAME\n"), y, chroma, chroma]);
  await writeFile(path, Buffer.concat([header, frame, frame, frame]));
}
