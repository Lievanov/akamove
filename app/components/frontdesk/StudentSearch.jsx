"use client";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { ChevronRight, Search } from "lucide-react";
import { searchStudents } from "@/api/dashboard/frontDesk";
import { Input } from "@/app/components/ui/Input";
import { useFormat } from "@/app/components/utils/useFormat";

const DEBOUNCE_MS = 250;

export const studentName = (student) =>
  [student?.first_name, student?.last_name].filter(Boolean).join(" ");

// Type a name or phone number, pick a person. Used by Check-in and by the
// "Record payment" dialog. Clears itself once someone is picked.
function StudentSearch({ onSelect, label }) {
  const t = useTranslations("studentSearch");
  const { formatPhone } = useFormat();
  const id = useId();
  const [term, setTerm] = useState("");
  const [results, setResults] = useState(null); // null = nothing to show yet
  const [failed, setFailed] = useState(false);
  const requestId = useRef(0);

  useEffect(() => {
    // A slow answer must never replace a newer one.
    const request = ++requestId.current;
    setFailed(false);
    if (!term.trim()) {
      setResults(null);
      return;
    }
    const timer = setTimeout(async () => {
      const found = await searchStudents(term);
      if (request !== requestId.current) return;
      setFailed(found === undefined);
      setResults(found ?? null);
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [term]);

  const pick = (student) => {
    setTerm("");
    onSelect(student);
  };

  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-brand-dark">
        {label ?? t("label")}
      </label>
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-dark/40"
          aria-hidden="true"
        />
        <Input
          id={id}
          type="search"
          autoComplete="off"
          className="pl-9"
          placeholder={t("placeholder")}
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && results?.length === 1) {
              e.preventDefault();
              pick(results[0]);
            }
          }}
        />
      </div>
      <div aria-live="polite">
        {failed && <p className="mt-2 text-sm text-danger">{t("failed")}</p>}
        {results?.length === 0 && (
          <p className="mt-2 text-sm text-brand-dark/70">{t("none", { term: term.trim() })}</p>
        )}
      </div>
      {results?.length > 0 && (
        <ul className="mt-2 divide-y divide-brand-dark/5 overflow-hidden rounded-md border border-brand-dark/10 bg-white">
          {results.map((student) => (
            <li key={student.id}>
              <button
                type="button"
                onClick={() => pick(student)}
                className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm text-brand-dark hover:bg-brand-dark/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-vermilion touch:py-3"
              >
                <span className="min-w-0 flex-1 truncate font-medium">
                  {studentName(student) || t("unnamed")}
                </span>
                {student.phone && (
                  <span className="shrink-0 text-brand-dark/60">{formatPhone(student.phone)}</span>
                )}
                <ChevronRight className="h-4 w-4 shrink-0 text-brand-dark/40" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default StudentSearch;
