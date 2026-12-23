import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import pg from "pg";
import { asServer } from "../lib/db.js";

export const login = new pg.Pool({ connectionString: process.env.LOGIN_URL, max: 2 });
export const owner = new pg.Pool({ connectionString: process.env.OWNER_URL, max: 2 });
export const PASSWORD = "Test1234!";
export const email = (name) => `${name}-${randomUUID().slice(0, 8)}@poc.test`;

// A login without a password, for tests that don't sign in over HTTP.
export async function person(name) {
  const { rows } = await login.query(
    `insert into login."user" (name, email, "emailVerified") values ($1, $2, true) returning id, email`, [name, email(name)]);
  return rows[0];
}

// A studio with `count` students named after it, and `userId` as its admin.
export const studio = (name, userId, { count = 5, market = "sv" } = {}) => asServer(async (db) => {
  const tenant = await db.insertInto("tenant").values({ name, plan: "studio", market }).returningAll().executeTakeFirstOrThrow();
  await db.insertInto("user_tenant").values({ user_id: userId, tenant_id: tenant.id, role: "admin" }).execute();
  await db.insertInto("student").values(Array.from({ length: count }, (_, i) =>
    ({ first_name: name, last_name: `Student ${i}`, tenant_id: tenant.id, is_active: true, classes: [] }))).execute();
  return tenant;
});

export async function startApp(port) {
  const url = `http://localhost:${port}`;
  const child = spawn("node", ["node_modules/next/dist/bin/next", "start", "-p", port], { env: { ...process.env, BETTER_AUTH_URL: url }, stdio: ["ignore", "ignore", "inherit"] });
  for (let i = 0; i < 100; i += 1) {
    if (await fetch(url).then((r) => r.ok, () => false)) return { url, stop: () => child.kill() };
    await new Promise((r) => setTimeout(r, 200));
  }
  child.kill();
  throw new Error(`app on ${port} did not start`);
}

let ip = 0;
// A browser's worth of state: its own cookies and address.
export function visitor(url, address = `198.51.${process.pid % 250}.${(ip += 1)}`) {
  const jar = new Map();
  const call = async (path, body, headers = {}) => {
    const res = await fetch(url + path, {
      method: body ? "POST" : "GET", redirect: "manual", body: body && JSON.stringify(body),
      headers: { origin: url, "x-forwarded-for": address, cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; "), ...(body && { "content-type": "application/json" }), ...headers },
    });
    for (const c of res.headers.getSetCookie()) { const [k, ...v] = c.split(";")[0].split("="); jar.set(k, v.join("=")); }
    const text = await res.text();
    let json = null; try { json = JSON.parse(text); } catch {}
    return { status: res.status, json, headers: res.headers };
  };
  return { call, jar };
}

export async function mailTo(address, subject) {
  for (let i = 0; i < 50; i += 1) {
    const { messages } = await (await fetch(`${process.env.MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${address}"`)}`)).json();
    const hit = messages.find((m) => !subject || m.Subject === subject);
    if (hit) return { subject: hit.Subject, link: (await (await fetch(`${process.env.MAILPIT_URL}/api/v1/message/${hit.ID}`)).json()).Text.trim() };
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`no mail for ${address}`);
}
