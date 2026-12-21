"use client";

import { useState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { getStudentCount } from "@/api/student/students";

function TotalStudents() {
  const t = useTranslations("charts");
  const [studentCount, setstudentCount] = useState(0);

  const getGraphInfo = async () => {
    setstudentCount(await getStudentCount());
  };
  useEffect(() => {
    getGraphInfo();
  }, []);

  return (
    <div>
      <h2 className="text-xl font-semibold text-brand-dark">{t("totalStudents")}</h2>
      <p className="mt-1 text-4xl font-bold text-brand-dark">{studentCount}</p>
    </div>
  );
}

export default TotalStudents;
