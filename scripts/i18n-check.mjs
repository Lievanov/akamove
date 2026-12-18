// Fails when messages/en.json and messages/es.json don't have the same
// keys, a message doesn't parse as ICU, or the Spanish text uses an
// argument ({name}) or tag (<name>) the English one doesn't pass, so no
// screen ships half-translated or broken (backlog 007). Spanish may leave
// an argument out (e.g. to avoid a gendered noun). `npm run i18n:check`.
import { readFileSync } from "node:fs";
import { parse } from "@formatjs/icu-messageformat-parser";

const load = (locale) =>
  JSON.parse(readFileSync(new URL(`../messages/${locale}.json`, import.meta.url), "utf8"));

const flatten = (obj, prefix = "", out = {}) => {
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object") flatten(value, path, out);
    else out[path] = String(value);
  }
  return out;
};

// Every argument and tag name in a parsed message, branches included.
const collectNames = (elements, names = new Set()) => {
  for (const element of elements) {
    if (element.value && typeof element.value === "string" && element.type !== 0) {
      names.add(element.value);
    }
    if (element.children) collectNames(element.children, names);
    for (const option of Object.values(element.options ?? {})) collectNames(option.value, names);
  }
  return names;
};

const problems = [];
const names = (locale, key, message) => {
  try {
    return collectNames(parse(message));
  } catch (error) {
    problems.push(`${locale}: ${key} doesn't parse (${error.message})`);
    return new Set();
  }
};

const en = flatten(load("en"));
const es = flatten(load("es"));

for (const key of Object.keys(en)) {
  const allowed = names("en", key, en[key]);
  if (!(key in es)) {
    problems.push(`missing in es: ${key}`);
    continue;
  }
  const extra = [...names("es", key, es[key])].filter((name) => !allowed.has(name));
  if (extra.length) problems.push(`es uses arguments en doesn't pass: ${key} (${extra.join(", ")})`);
}
for (const key of Object.keys(es)) {
  if (!(key in en)) problems.push(`missing in en: ${key}`);
}

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`i18n: ${Object.keys(en).length} keys, en and es match.`);
