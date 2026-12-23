// Turns the repo's Supabase migrations into plain Postgres ones. Fails on anything it doesn't know.
import { readdirSync, readFileSync } from "node:fs";
const dir = new URL("../../../supabase/migrations/", import.meta.url);

const RULES = [
  ["auth.uid()", /"?\bauth"?\."?uid"?\(\)/g, "app.user_id()"],
  ["auth.jwt() role", /auth\.jwt\(\)\s*->>\s*'role'/g, "app.request_role()"],
  ["auth.users", /"?\bauth"?\."?users\b"?/g, 'login."user"'],
  ["email_confirmed_at", /u\.email_confirmed_at is not null/g, 'u."emailVerified"'],
  ["new-user metadata", /coalesce\(new\.raw_user_meta_data->>'full_name', new\.raw_user_meta_data->>'name'\)/g, "new.name"],
  ["new-user avatar", /new\.raw_user_meta_data->>'avatar_url'/g, "new.image"],
  ["new-user email", /coalesce\(new\.email, new\.raw_user_meta_data->>'email'\)/g, "new.email"],
  ["vault extension", /^CREATE EXTENSION IF NOT EXISTS "supabase_vault".*$/gm, ""],
  ["realtime publication", /^ALTER PUBLICATION "supabase_realtime".*$/gm, ""],
];

export function translate() {
  const counts = Object.fromEntries(RULES.map(([name]) => [name, 0]));
  const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort().map((name) => {
    let sql = readFileSync(new URL(name, dir), "utf8");
    for (const [rule, from, to] of RULES) sql = sql.replace(from, () => { counts[rule] += 1; return to; });
    const code = sql.replace(/--.*$/gm, "");
    const left = code.match(/\bauth\.\w+|"auth"\.\S+|raw_user_meta_data|supabase_\w+|\bvault\.\w+/g);
    if (left) throw new Error(`${name}: not translated: ${[...new Set(left)].join(", ")}`);
    return { name, sql };
  });
  return { files, counts };
}
