// Shared by the app and the migration script.
export const options = {
  baseURL: process.env.BETTER_AUTH_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  user: { additionalFields: { locale: { type: ["en", "es"], required: false, input: true } } },
  advanced: { database: { generateId: "uuid" } },
  rateLimit: { enabled: true, storage: "database" },
};
