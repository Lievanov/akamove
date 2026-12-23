// next-intl needs a Next.js request; here every message is English.
import { readFileSync } from "node:fs";

const messages = JSON.parse(readFileSync(new URL("../../messages/en.json", import.meta.url), "utf8"));

export const getLocale = async () => "en";
export const getTranslations = async (namespace) => (key) => messages[namespace][key];
