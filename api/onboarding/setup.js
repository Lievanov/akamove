import { getDefaultPrices, getChecklistDismissed } from "@/api/settings/settings";
import { getLocationCount } from "@/api/location/location";
import { getClassesCount } from "@/api/class/class";
import { getPeriodCount } from "@/api/period/period";
import { getInvites } from "@/api/tenant/invite";

// The studio-setup checklist, in the order the dashboard needs things:
// a period's pricing comes from Settings, its schedule is built per
// location, and each schedule slot picks a class. Every step is checked
// against real data, so it ticks itself off however the admin got there.
// Each step's title, description and button text are in messages
// (setup.steps.<id>), shown by SetupChecklist.
export const SETUP_STEPS = [
  {
    id: "settings",
    href: "/dashboard/settings",
  },
  {
    id: "locations",
    href: "/dashboard/locations/new",
  },
  {
    id: "classes",
    href: "/dashboard/classes/update",
  },
  {
    id: "periods",
    href: "/dashboard/periods/new",
  },
  {
    id: "team",
    href: "/dashboard/settings/team",
    optional: true,
  },
];

export const getSetupProgress = async (tenantId) => {
  const [prices, locationCount, classCount, periodCount, invites, dismissed] =
    await Promise.all([
      getDefaultPrices(),
      getLocationCount(),
      getClassesCount(),
      getPeriodCount(),
      getInvites(tenantId),
      getChecklistDismissed(),
    ]);

  const done = {
    settings: prices.length > 0,
    locations: (locationCount ?? 0) > 0,
    classes: (classCount ?? 0) > 0,
    periods: (periodCount ?? 0) > 0,
    team: invites.some((invite) => invite.status !== "revoked"),
  };

  const steps = SETUP_STEPS.map((step) => ({ ...step, done: done[step.id] }));
  const completed = steps.filter((step) => step.done).length;

  return { steps, completed, total: steps.length, dismissed };
};
