// Page tours for the dashboard. Each step's `target` matches a
// `data-tour="..."` attribute on the page (see app/components/ui/Tour.jsx);
// a step without a target is shown centered. Steps whose target isn't
// rendered for the current user are skipped automatically.
//
// A tour's `id` is what gets stored in profiles.tours_seen — renaming
// one makes it show again for everyone.
//
// Step text lives in messages (tours.<messageKey>.<step key>.title/body),
// so tours show in the page's language; OnboardingContext fills it in.

export const TOURS = {
  staffWelcome: {
    id: "staff-welcome",
    messageKey: "staffWelcome",
    steps: [
      {
        key: "s1"
      },
      {
        key: "s2",
        target: "nav-students",
        side: "right"
      },
      {
        key: "s3",
        target: "nav-payments",
        side: "right"
      },
      {
        key: "s4",
        target: "nav-events",
        side: "right"
      },
      {
        key: "s5",
        target: "nav-notes",
        side: "right"
      },
      {
        key: "s6",
        target: "add-note",
        side: "right"
      }
    ]
  },
  settings: {
    id: "settings",
    messageKey: "settings",
    steps: [
      {
        key: "s1",
        target: "settings-prices"
      },
      {
        key: "s2",
        target: "settings-fee"
      },
      {
        key: "s3",
        target: "settings-timezone"
      },
      {
        key: "s4",
        target: "settings-team"
      }
    ]
  },
  locations: {
    id: "locations",
    messageKey: "locations",
    steps: [
      {
        key: "s1"
      },
      {
        key: "s2",
        target: "locations-add"
      },
      {
        key: "s3",
        target: "locations-table",
        side: "top"
      },
      {
        key: "s4",
        target: "nav-location-picker",
        side: "right"
      }
    ]
  },
  classes: {
    id: "classes",
    messageKey: "classes",
    steps: [
      {
        key: "s1"
      },
      {
        key: "s2",
        target: "classes-update"
      },
      {
        key: "s3",
        target: "classes-table",
        side: "top"
      }
    ]
  },
  classesUpdate: {
    id: "classes-update",
    messageKey: "classesUpdate",
    steps: [
      {
        key: "s1",
        target: "class-type-create"
      },
      {
        key: "s2",
        target: "class-type-select"
      },
      {
        key: "s3",
        target: "class-levels",
        side: "top"
      }
    ]
  },
  periods: {
    id: "periods",
    messageKey: "periods",
    steps: [
      {
        key: "s1"
      },
      {
        key: "s2",
        target: "periods-add"
      },
      {
        key: "s3",
        target: "periods-report",
        side: "left"
      }
    ]
  },
  periodForm: {
    id: "period-form",
    messageKey: "periodForm",
    steps: [
      {
        key: "s1",
        target: "period-details"
      },
      {
        key: "s2",
        target: "period-pricing"
      },
      {
        key: "s3",
        target: "period-schedule",
        side: "top"
      }
    ]
  },
  students: {
    id: "students",
    messageKey: "students",
    steps: [
      {
        key: "s1",
        target: "students-add"
      },
      {
        key: "s2",
        target: "students-search"
      },
      {
        key: "s3",
        target: "students-table",
        side: "top"
      }
    ]
  },
  payments: {
    id: "payments",
    messageKey: "payments",
    steps: [
      {
        key: "s1",
        target: "payments-search"
      },
      {
        key: "s2",
        target: "payments-table",
        side: "top"
      }
    ]
  },
  events: {
    id: "events",
    messageKey: "events",
    steps: [
      {
        key: "s1",
        target: "events-add"
      },
      {
        key: "s2",
        target: "events-search"
      },
      {
        key: "s3",
        target: "events-table",
        side: "top"
      }
    ]
  }
};
