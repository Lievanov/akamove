import { getDefaultPrices, getChecklistDismissed } from "@/api/settings/settings";
import { getLocationCount } from "@/api/location/location";
import { getClassesCount } from "@/api/class/class";
import { getPeriodCount } from "@/api/period/period";
import { getInvites } from "@/api/tenant/invite";
import { getPassTypes } from "@/api/punch_pass/punch_pass";

// The studio-setup checklist, in the order the dashboard needs things:
// a period's pricing comes from Settings, its schedule is built per
// location, and each schedule slot picks a class. Every step is checked
// against real data, so it ticks itself off however the admin got there.
// Each step's title, description and button text are in messages
// (setup.steps.<id>), shown by SetupChecklist; a step with `altHref` has a
// second way to complete it (`altAction`). Pricing counts either way a
// studio charges: default class prices or a punch pass type.
export const SETUP_STEPS = [
  {
    id: "settings",
    href: "/dashboard/settings",
    altHref: "/dashboard/punch-passes/types",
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
  const [prices, passTypes, locationCount, classCount, periodCount, invites, dismissed] =
    await Promise.all([
      getDefaultPrices(),
      getPassTypes(),
      getLocationCount(),
      getClassesCount(),
      getPeriodCount(),
      getInvites(tenantId),
      getChecklistDismissed(),
    ]);

  const done = {
    settings: prices.length > 0 || (passTypes ?? []).length > 0,
    locations: (locationCount ?? 0) > 0,
    classes: (classCount ?? 0) > 0,
    periods: (periodCount ?? 0) > 0,
    team: invites.some((invite) => invite.status !== "revoked"),
  };

  const steps = SETUP_STEPS.map((step) => ({ ...step, done: done[step.id] }));
  const completed = steps.filter((step) => step.done).length;

  return { steps, completed, total: steps.length, dismissed };
};
