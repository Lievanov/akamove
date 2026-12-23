import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { sql } from "kysely";
import { asUser, asServer, close } from "../lib/db.js";
import { startApp, visitor, mailTo, email, studio, login, owner, PASSWORD } from "./helpers.mjs";

let app, twin;
before(async () => { [app, twin] = await Promise.all([startApp(3200), startApp(3201)]); });
after(async () => { app?.stop(); twin?.stop(); await close(); await login.end(); await owner.end(); });

const signUp = async (name, extra = {}) => {
  const v = visitor(app.url); const address = email(name);
  const r = await v.call("/api/auth/sign-up/email", { name, email: address, password: PASSWORD, ...extra });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  return { v, address, id: r.json.user.id };
};
const open = (v, link) => v.call(link.replace(app.url, ""));
const signIn = (v, address, password = PASSWORD) => v.call("/api/auth/sign-in/email", { email: address, password });
const member = async (name, extra) => {
  const p = await signUp(name, extra);
  await open(p.v, (await mailTo(p.address)).link);
  assert.equal((await signIn(p.v, p.address)).status, 200);
  return p;
};

test("sign-up: UUID user, profile created, email in the person's language", async () => {
  const [es, en] = await Promise.all([signUp("lucia"), signUp("john", { locale: "en" })]);
  assert.match(es.id, /^[0-9a-f-]{36}$/);
  const profile = await asServer((db) => db.selectFrom("profiles").select(["full_name", "email"]).where("id", "=", es.id).executeTakeFirst());
  assert.deepEqual(profile, { full_name: "lucia", email: es.address });
  assert.equal((await mailTo(es.address)).subject, "Confirma tu correo");
  assert.equal((await mailTo(en.address)).subject, "Confirm your email");
});

test("no sign-in before confirming the email; wrong password refused", async () => {
  const p = await signUp("marta");
  assert.equal((await signIn(p.v, p.address)).status, 403);
  await open(p.v, (await mailTo(p.address)).link);
  assert.equal((await signIn(p.v, p.address, "Wrong1234!")).status, 401);
  assert.equal((await signIn(p.v, p.address)).status, 200);
});

test("a staff invite is accepted only once the email is confirmed", async () => {
  const boss = await member("boss"); const T = await studio("Delta", boss.id);
  const p = await signUp("invitee");
  await asServer((db) => db.insertInto("tenant_invite").values({ tenant_id: T.id, email: p.address, role: "staff", invited_by: boss.id, expires_at: new Date(Date.now() + 864e5) }).execute());
  const accept = () => asUser(p.id, (db) => sql`select id from public.accept_pending_invites()`.execute(db));
  assert.equal((await accept()).rows.length, 0);
  await open(p.v, (await mailTo(p.address)).link);
  assert.deepEqual((await accept()).rows, [{ id: T.id }]);
});

test("API: signed out gets 401; each admin gets only their studio; search can't break out", async () => {
  const [a, b] = await Promise.all([member("admina"), member("adminb")]);
  const [A] = [await studio("Norte", a.id), await studio("Sur", b.id)];
  assert.equal((await visitor(app.url).call("/api/students")).status, 401);
  const names = async (v, q = "") => (await v.call(`/api/students${q}`)).json.map((s) => s.first_name);
  assert.deepEqual(await names(a.v), Array(5).fill("Norte"));
  assert.deepEqual(await names(b.v), Array(5).fill("Sur"));
  assert.deepEqual(await names(b.v, `?search=Norte&tenant_id=${A.id}&user_id=${a.id}`), []);
  assert.deepEqual(await names(a.v, `?search=${encodeURIComponent(`%,first_name.ilike.%') or true --`)}`), []);
});

test("a forged session cookie is refused", async () => {
  const p = await member("forge");
  const [name, value] = [...p.v.jar].find(([k]) => k.includes("session_token"));
  const thief = visitor(app.url); thief.jar.set(name, `${value.split(".")[0]}.AAAA`);
  assert.equal((await thief.call("/api/students")).status, 401);
});

test("password reset ends every session and replaces the password", async () => {
  const p = await member("reset"); const phone = visitor(app.url);
  assert.equal((await signIn(phone, p.address)).status, 200);
  await p.v.call("/api/auth/request-password-reset", { email: p.address, redirectTo: "/" });
  const { link } = await mailTo(p.address, "Cambia tu contraseña");
  const token = new URL(link).pathname.split("/").pop();
  assert.equal((await visitor(app.url).call("/api/auth/reset-password", { token, newPassword: "Nueva1234!" })).status, 200);
  assert.equal((await phone.call("/api/students")).status, 401);
  assert.equal((await p.v.call("/api/students")).status, 401);
  assert.equal((await signIn(visitor(app.url), p.address)).status, 401);
  assert.equal((await signIn(visitor(app.url), p.address, "Nueva1234!")).status, 200);
});

test("deleting the login removes profile, membership and sessions", async () => {
  const p = await member("gone"); await studio("Fin", p.id);
  await login.query(`delete from login."user" where id = $1`, [p.id]);
  assert.equal((await p.v.call("/api/students")).status, 401);
  const left = await asServer((db) => db.selectFrom("user_tenant").select("tenant_id").where("user_id", "=", p.id).execute());
  assert.equal(left.length, 0);
});

test("rate limit is shared by two running copies of the app", async () => {
  const address = `203.0.113.${1 + (process.pid % 250)}`; const status = [];
  for (let i = 0; i < 6; i += 1) {
    const v = visitor(i % 2 ? app.url : twin.url, address);
    status.push((await signIn(v, "nobody@poc.test", "Wrong1234!")).status);
  }
  assert.deepEqual(status, [401, 401, 401, 429, 429, 429]);
});

test("Google sign-in starts with the right return address (Google itself isn't tested here)", async () => {
  const r = await visitor(app.url).call("/api/auth/sign-in/social", { provider: "google", callbackURL: "/" });
  const to = new URL(r.json.url);
  assert.equal(to.host, "accounts.google.com");
  assert.equal(to.searchParams.get("redirect_uri"), `${app.url}/api/auth/callback/google`);
});
