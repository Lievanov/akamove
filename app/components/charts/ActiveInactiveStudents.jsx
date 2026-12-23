import { useEffect, useState } from "react";
import Link from "next/link";
import { getStudentCountFiltered } from "@/api/student/students";
import { useTranslations } from "next-intl";
import Loading from "../Loading";

const ActiveInactiveStudents = () => {
  const t = useTranslations("charts");
  const [data, setData] = useState({
    active_students: 0,
    non_active_students: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getChartInfo();
  }, []);

  const getChartInfo = async () => {
    // Counted from the roster, so a student with two payments counts once
    // and the number matches the list it links to.
    const [total, notEnrolled] = await Promise.all([
      getStudentCountFiltered(""),
      getStudentCountFiltered("", { notEnrolled: true }),
    ]);
    if (total != null && notEnrolled != null) {
      setData({ active_students: total - notEnrolled, non_active_students: notEnrolled });
    }
    // Fall back to zeros rather than an endless skeleton if the query fails.
    setLoading(false);
  };

  if (loading) return <Loading variant="block" />;

  const total = data.active_students + data.non_active_students;
  const activePct = total > 0 ? (data.active_students / total) * 100 : 0;
  const inactivePct = 100 - activePct;

  return (
    <div>
      <div className="flex h-3 w-full overflow-hidden rounded-full bg-brand-dark/10">
        {activePct > 0 && (
          <div
            className="h-full bg-brand-vermilion"
            style={{ width: `${activePct}%` }}
          />
        )}
        {inactivePct > 0 && (
          <div
            className="h-full bg-brand-dark/30"
            style={{ width: `${inactivePct}%` }}
          />
        )}
      </div>
      <div className="mt-3 flex gap-6 text-sm">
        <span className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-brand-vermilion" />
          {t("active")} <span className="font-semibold text-brand-dark">{data.active_students}</span>
        </span>
        <Link
          href="/dashboard/students?enrolled=no"
          className="flex items-center gap-2 rounded underline decoration-brand-dark/30 underline-offset-4 hover:decoration-brand-dark focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-vermilion"
        >
          <span className="h-2.5 w-2.5 rounded-full bg-brand-dark/30" />
          {t("inactive")} <span className="font-semibold text-brand-dark">{data.non_active_students}</span>
        </Link>
      </div>
    </div>
  );
};

export default ActiveInactiveStudents;
