import { Kysely, PostgresDialect, sql } from "kysely";
import pg from "pg";

const connect = (connectionString, max) =>
  new Kysely({ dialect: new PostgresDialect({ pool: new pg.Pool({ connectionString, max }) }) });

const web = connect(process.env.WEB_URL, Number(process.env.WEB_POOL ?? 5));
const jobs = connect(process.env.JOBS_URL, 2);

// Role and user last for this transaction only: Postgres drops both at commit or rollback,
// before the connection goes back to the pool.
const as = (db, role, userId, fn) =>
  db.transaction().execute(async (trx) => {
    await sql`set local role ${sql.id(role)}`.execute(trx);
    await sql`select set_config('app.user_id', ${userId ?? ""}, true), set_config('app.role', ${role}, true)`.execute(trx);
    return fn(trx);
  });

export const asUser = (userId, fn) => {
  if (!userId) throw new Error("asUser needs a user id");
  return as(web, "authenticated", userId, fn);
};
export const asVisitor = (fn) => as(web, "anon", null, fn);
export const asServer = (fn) => as(jobs, "service_role", null, fn);
// For tests: a query on the same pool with no role or user picked.
export const rawWeb = (query) => query.execute(web);
export const close = () => Promise.all([web.destroy(), jobs.destroy()]);
