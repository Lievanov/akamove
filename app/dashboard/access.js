// Which tenant roles may open which dashboard sections. The dashboard
// layout enforces this once per navigation, and DashboardNavbar uses it to
// hide links the current role can't open — pages don't re-check.
// More specific prefixes must come before the section they live under.
const ROUTE_ACCESS = [
  { prefix: "/dashboard/private-lessons/new", roles: ["admin", "staff"] },
  { prefix: "/dashboard/private-lessons", roles: ["admin"] },
  { prefix: "/dashboard/periods", roles: ["admin"] },
  { prefix: "/dashboard/instructors", roles: ["admin"] },
  { prefix: "/dashboard/locations", roles: ["admin"] },
  { prefix: "/dashboard/settings", roles: ["admin"] },
  { prefix: "/dashboard/punch-passes/types", roles: ["admin"] },
  { prefix: "/dashboard/memberships/types", roles: ["admin"] },
  // Front desk sees events and records payments; only admins manage them.
  { prefix: "/dashboard/events/new", roles: ["admin"] },
  { pattern: /^\/dashboard\/events\/[^/]+\/edit$/, roles: ["admin"] },
  { prefix: "/dashboard/events", roles: ["admin", "staff"] },
];

const matchesPrefix = (pathname, prefix) =>
  pathname === prefix || pathname.startsWith(`${prefix}/`);

export function canAccess(pathname, role) {
  const rule = ROUTE_ACCESS.find((r) =>
    r.pattern ? r.pattern.test(pathname) : matchesPrefix(pathname, r.prefix)
  );
  return !rule || rule.roles.includes(role);
}

// Sections only some countries have (tenant.market). The rest have every
// section.
const MARKET_SECTIONS = [
  { prefix: "/dashboard/memberships", markets: ["sv"] },
  { prefix: "/dashboard/settings/online-payments", markets: ["sv"] },
];

export function availableInMarket(pathname, market) {
  const section = MARKET_SECTIONS.find((s) => matchesPrefix(pathname, s.prefix));
  return !section || section.markets.includes(market);
}

// Starter has no team roles (see pricing): only admins can use the
// dashboard. Staff on a Starter studio see a "talk to your admin" screen
// instead (StaffAccessBlocked) — this includes studios whose trial ended.
export function planAllowsRole(plan, role) {
  return !(plan === "starter" && role !== "admin");
}

// True when `pathname` is `section` or a page nested under it, so the
// sidebar keeps a section highlighted on its detail and edit pages.
export function isInSection(pathname, section) {
  if (section === "/dashboard") return pathname === "/dashboard";
  return matchesPrefix(pathname, section);
}
