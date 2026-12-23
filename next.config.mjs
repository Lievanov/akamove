import createNextIntlPlugin from "next-intl/plugin";

// Points next-intl at i18n/request.js (locale from the host, backlog 007).
const withNextIntl = createNextIntlPlugin("./i18n/request.js");

/** @type {import('next').NextConfig} */
const nextConfig = {
  // E2E tests run their own dev server (on the local Supabase) next to
  // `npm run dev`; a separate build dir keeps the two from colliding.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Punch passes used to be split between Payments and Settings.
  redirects: async () => [
    {
      source: "/dashboard/settings/punch-passes",
      destination: "/dashboard/punch-passes/types",
      permanent: false,
    },
    {
      source: "/dashboard/payments",
      has: [{ type: "query", key: "tab", value: "punch-passes" }],
      destination: "/dashboard/punch-passes",
      permanent: false,
    },
  ],
};

export default withNextIntl(nextConfig);
