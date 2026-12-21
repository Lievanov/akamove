// Fails when messages/en.json and messages/es.json (and the mobile app's
// mobile/src/i18n/en.json and es.json) don't have the same
// keys, a message doesn't parse as ICU, or the Spanish text uses an
// argument ({name}) or tag (<name>) the English one doesn't pass, so no
// screen ships half-translated or broken (backlog 007). Spanish may leave
// an argument out (e.g. to avoid a gendered noun). `npm run i18n:check`.
import { readFileSync } from "node:fs";
import { parse } from "@formatjs/icu-messageformat-parser";

import { readdirSync, statSync } from "node:fs";

const load = (dir, locale) =>
  JSON.parse(readFileSync(new URL(`../${dir}/${locale}.json`, import.meta.url), "utf8"));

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

function compare(dir, label) {
  const en = flatten(load(dir, "en"));
  const es = flatten(load(dir, "es"));
  for (const key of Object.keys(en)) {
    const allowed = names(`${label} en`, key, en[key]);
    if (!(key in es)) {
      problems.push(`${label}: missing in es: ${key}`);
      continue;
    }
    const extra = [...names(`${label} es`, key, es[key])].filter((name) => !allowed.has(name));
    if (extra.length) problems.push(`${label}: es uses arguments en doesn't pass: ${key} (${extra.join(", ")})`);
  }
  for (const key of Object.keys(es)) {
    if (!(key in en)) problems.push(`${label}: missing in en: ${key}`);
  }
  return en;
}

const web = compare("messages", "web");
const mobile = compare("mobile/src/i18n", "mobile");

// The mobile app's t("literal.key") calls must name a message (a plural
// message is an object: its .one / .other count).
const sources = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = `${dir}/${name}`;
    return statSync(path).isDirectory() ? sources(path) : /\.(js|jsx)$/.test(name) ? [path] : [];
  });
const mobileDir = new URL("../mobile/src", import.meta.url).pathname;
for (const file of sources(mobileDir)) {
  for (const [, key] of readFileSync(file, "utf8").matchAll(/\bt\(\s*"([\w.]+)"/g)) {
    if (!(key in mobile) && !(`${key}.other` in mobile)) {
      problems.push(`mobile: ${file.slice(mobileDir.length + 1)} uses a missing message: ${key}`);
    }
  }
}

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`i18n: ${Object.keys(web).length} web and ${Object.keys(mobile).length} mobile keys, en and es match.`);
