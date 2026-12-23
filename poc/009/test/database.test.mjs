import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { sql } from "kysely";
import pg from "pg";
import { asUser, asVisitor, asServer, rawWeb, close } from "../lib/db.js";
import { person, studio, owner, login } from "./helpers.mjs";

let ana, beto, A, B;
before(async () => {
  assert.equal(process.env.WEB_POOL, "1", "run with WEB_POOL=1: every web request must share one connection");
  [ana, beto] = [await person("ana"), await person("beto")];
  [A, B] = [await studio("Alfa", ana.id), await studio("Beta", beto.id)];
});
after(async () => { await close(); await owner.end(); await login.end(); });

const students = (db) => db.selectFrom("student").select(["id", "tenant_id"]).execute();

test("no role we use is a superuser or skips RLS", async () => {
  const { rows } = await owner.query(`select rolname from pg_roles where (rolsuper or rolbypassrls)
    and rolname in ('postgres','anon','authenticated','service_role','app_web','app_jobs','app_login')`);
  assert.deepEqual(rows, []);
});

test("every public table has RLS and a policy for server jobs", async () => {
  const { rows } = await owner.query(`select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','p')
    and not (c.relrowsecurity and exists (select 1 from pg_policies p where p.tablename = c.relname and 'service_role' = any (p.roles)))`);
  assert.deepEqual(rows, []);
});

test("one shared connection, 400 mixed requests, some failing: nobody sees another studio", async () => {
  const pids = new Set();
  await Promise.all(Array.from({ length: 400 }, async (_, i) => {
    const [user, tenant] = i % 2 ? [ana, A] : [beto, B];
    const work = asUser(user.id, async (db) => {
      pids.add((await sql`select pg_backend_pid() as pid`.execute(db)).rows[0].pid);
      const rows = await students(db);
      assert.equal(rows.length, 5);
      assert.ok(rows.every((r) => r.tenant_id === tenant.id));
      if (i % 5 === 0) await sql`select 1/0`.execute(db);
    });
    if (i % 5 === 0) await assert.rejects(work, /division by zero/); else await work;
  }));
  assert.equal(pids.size, 1);
});

test("the shared connection keeps no user or role after a request, even a failed one", async () => {
  // Straight on the pool: asUser/asVisitor would overwrite, and so hide, anything left behind.
  const left = async () => (await rawWeb(sql`select app_user, app_role, current_user as who, pg_backend_pid() as pid
    from (select nullif(current_setting('app.user_id', true), '') as app_user, nullif(current_setting('app.role', true), '') as app_role) s`)).rows[0];
  const clean = { app_user: null, app_role: null, who: "app_web", pid: (await left()).pid };
  await asUser(ana.id, students);
  assert.deepEqual(await left(), clean);
  await assert.rejects(asUser(ana.id, (db) => sql`select 1/0`.execute(db)));
  assert.deepEqual(await left(), clean);
});

test("a web connection that forgets to pick a role can read nothing", async () => {
  const raw = new pg.Client(process.env.WEB_URL); await raw.connect();
  await assert.rejects(raw.query("select * from public.student"), /permission denied/);
  await raw.end();
});

test("the web connection can't become the server role or read logins", async () => {
  const raw = new pg.Client(process.env.WEB_URL); await raw.connect();
  await assert.rejects(raw.query("set role service_role"), /permission denied/);
  await assert.rejects(raw.query("set role postgres"), /permission denied/);
  await assert.rejects(raw.query(`select * from login.account`), /permission denied/);
  await raw.end();
  await assert.rejects(login.query("select * from public.student"), /permission denied/);
});

test("writing into another studio is refused; changing its rows changes none", async () => {
  await assert.rejects(asUser(ana.id, (db) => db.insertInto("student")
    .values({ first_name: "x", last_name: "x", tenant_id: B.id, classes: [] }).execute()), /row-level security/);
  const r = await asUser(ana.id, (db) => db.updateTable("student").set({ first_name: "hacked" }).where("tenant_id", "=", B.id).executeTakeFirst());
  assert.equal(r.numUpdatedRows, 0n);
});

test("signed out: no students, but the public schedule function answers", async () => {
  const rows = await asVisitor(students).catch((e) => { assert.match(e.message, /permission denied/); return []; });
  assert.equal(rows.length, 0);
  await asVisitor((db) => sql`select * from public.public_studios(null)`.execute(db));
});

test("server jobs see every studio", async () => {
  const ids = new Set((await asServer(students)).map((s) => s.tenant_id));
  assert.ok(ids.has(A.id) && ids.has(B.id));
});

test("an unpaid studio is read-only for people, not for server jobs", async () => {
  const carla = await person("carla"); const C = await studio("Gama", carla.id);
  await asServer((db) => sql`insert into public.wompi_billing (tenant_id, plan, billing_interval, period_started_at, paid_through)
    values (${C.id}, 'studio', 'month', now() - interval '50 days', now() - interval '15 days')`.execute(db));
  const add = (db) => db.insertInto("student").values({ first_name: "n", last_name: "n", tenant_id: C.id, classes: [] }).execute();
  await assert.rejects(asUser(carla.id, add), /read_only/i);
  await asServer(add);
});

test("both nightly jobs are scheduled, and run as our owner role", async () => {
  const { rows } = await owner.query("select jobname, schedule, username from cron.job where active order by jobname");
  assert.deepEqual(rows, [
    { jobname: "auto-create-periods", schedule: "10 * * * *", username: "postgres" },
    { jobname: "expire-due-trials", schedule: "0 * * * *", username: "postgres" }]);
  await owner.query("select public.expire_due_trials(), public.auto_create_periods()");
});
