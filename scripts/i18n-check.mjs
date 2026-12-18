// Fails when messages/en.json and messages/es.json don't have the same
// keys, or the Spanish text uses a placeholder ({name}, <tag>) the
// English one doesn't pass, so no screen ships half-translated (backlog
// 007). Spanish may leave an argument out (e.g. to avoid a gendered
// noun). `npm run i18n:check`.
import { readFileSync } from "node:fs";

const load = (locale) => JSON.parse(readFileSync(new URL(`../messages/${locale}.json`, import.meta.url), "utf8"));

const flatten = (obj, prefix = "", out = {}) => {
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object") flatten(value, path, out);
    else out[path] = String(value);
  }
  return out;
};

// Top-level argument names and rich-text tags. Plural/select branches
// can differ by language, so only names directly after "{" or "<" count.
const placeholders = (message) =>
  new Set([...message.matchAll(/[{<]\/?\s*([A-Za-z_][\w]*)/g)].map((m) => m[1]));

const en = flatten(load("en"));
const es = flatten(load("es"));
const problems = [];

for (const key of Object.keys(en)) {
  if (!(key in es)) problems.push(`missing in es: ${key}`);
  else {
    const allowed = placeholders(en[key]);
    const extra = [...placeholders(es[key])].filter((name) => !allowed.has(name));
    if (extra.length) problems.push(`es uses placeholders en doesn't pass: ${key} (${extra.join(", ")})`);
  }
}
for (const key of Object.keys(es)) {
  if (!(key in en)) problems.push(`missing in en: ${key}`);
}

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`i18n: ${Object.keys(en).length} keys, en and es match.`);
