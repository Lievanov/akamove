"use client";
import { useState, useEffect } from "react";
import { studentCountByPeriod } from "@/api/period/period";
import { useTranslations } from "next-intl";
import Loading from "../Loading";

function StudentCountByPeriod({ periodId }) {
  const t = useTranslations("charts");
  const [loading, setLoading] = useState(true);
  const [studentCount, setStudentCount] = useState(null);

  useEffect(() => {
    fetchStudentCount();
  }, [periodId]);

  const fetchStudentCount = async () => {
    const data = await studentCountByPeriod(periodId);
    setStudentCount(data[0]?.student_count);
    setLoading(false);
  };

  if (loading) return <Loading variant="block" />;

  return (
    <div>
      <h3 className="text-sm font-semibold text-brand-dark">
        {t("studentCount.title")}
      </h3>
      <p className="mt-1 text-4xl font-bold text-brand-dark">
        {studentCount !== null ? studentCount : t("noData")}
      </p>
    </div>
  );
}

export default StudentCountByPeriod;
