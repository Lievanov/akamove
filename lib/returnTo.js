// ?returnTo= sends staff back where they were after recording a payment
// (e.g. Check-in). Only dashboard pages are accepted, so a crafted link
// can't send anyone to another site.
const ORIGIN = "http://dashboard.invalid";

export const safeReturnPath = (value) => {
  if (!value || !value.startsWith("/")) return null;
  try {
    const url = new URL(value, ORIGIN);
    const inDashboard = url.pathname === "/dashboard" || url.pathname.startsWith("/dashboard/");
    return url.origin === ORIGIN && inDashboard ? url.pathname + url.search : null;
  } catch {
    return null;
  }
};

// Adds the one-off message the next page shows (useFlashAlert).
export const withFlash = (path, text, severity = "success") => {
  const url = new URL(path, ORIGIN);
  url.searchParams.set("text", text);
  url.searchParams.set("severity", severity);
  return url.pathname + url.search;
};

// sell: "punch-pass" or "membership" opens that tab.
export const paymentHref = (studentId, { returnTo, sell } = {}) => {
  const params = new URLSearchParams();
  if (sell) params.set("sell", sell);
  if (returnTo) params.set("returnTo", returnTo);
  const query = params.toString();
  return `/dashboard/payments/${studentId}${query ? `?${query}` : ""}`;
};
