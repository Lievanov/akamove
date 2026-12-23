"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "./utils/cn";

// Sub-navigation under a section's PageHeader. Each tab is its own route,
// so tabs can be linked to and Back works. `tabs`: [{ href, label }].
function SectionTabs({ label, tabs }) {
  const pathname = usePathname();
  return (
    <nav
      aria-label={label}
      className="overflow-x-auto border-b border-brand-dark/10 bg-white px-4 sm:px-6"
    >
      <ul className="-mb-px flex gap-1">
        {tabs.map((tab) => {
          const active = pathname === tab.href;
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex items-center whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-vermilion touch:py-3",
                  active
                    ? "border-brand-vermilion text-brand-dark"
                    : "border-transparent text-brand-dark/60 hover:text-brand-dark"
                )}
              >
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export { SectionTabs };
