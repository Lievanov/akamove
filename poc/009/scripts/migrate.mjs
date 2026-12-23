// Each file runs once, in order, in its own transaction, recorded in app.migration.
import { readFileSync } from "node:fs";
import pg from "pg";
import { getMigrations } from "better-auth/db/migration";
import { PostgresDialect } from "kysely";
import { options } from "../lib/auth-options.js";
import { translate } from "./translate.mjs";

const file = (f) => readFileSync(new URL(`../db/${f}`, import.meta.url), "utf8");
const connect = async () => { const c = new pg.Client(process.env.OWNER_URL); await c.connect(); return c; };

const first = await connect();
const { rows } = await first.query("select to_regclass('app.migration') is not null as ready");
if (!rows[0].ready) {
  await first.query(`begin; ${file("bootstrap.sql")}
    create table app.migration (name text primary key, applied_at timestamptz not null default now()); commit`);
}
const done = new Set((await first.query("select name from app.migration")).rows.map((r) => r.name));
await first.end();

const pool = new pg.Pool({ connectionString: process.env.OWNER_URL });
const login = await getMigrations({ ...options, database: { dialect: new PostgresDialect({ pool }), type: "postgres", schemaName: "login" } });
await login.runMigrations();
await pool.end().catch(() => {});

const { files, counts } = translate();
let applied = 0;
for (const { name, sql } of [...files, { name: "zz_finish.sql", sql: file("finish.sql") }]) {
  if (done.has(name)) continue;
  const c = await connect();
  try {
    await c.query("begin");
    await c.query(sql);
    await c.query("insert into app.migration (name) values ($1)", [name]);
    await c.query("commit");
    applied += 1;
  } catch (e) { console.error(`${name}: ${e.message}`, e.where ?? "", e.position ?? ""); process.exit(1); } finally { await c.end(); }
}
console.log(`applied ${applied} files`, counts);
