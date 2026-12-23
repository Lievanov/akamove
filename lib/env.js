// The live site, wherever it's hosted: Vercel sets VERCEL_ENV; on Google
// Cloud (backlog 005) set APP_ENV=production. Test payments, fake
// providers and test URLs are refused there.
export const isProduction = () =>
  process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production";
