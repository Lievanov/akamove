"use client";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import StudentForm from "@/app/components/form/StudentForm";
import { createStudent } from "@/api/student/students";
import { Toast } from "@/app/components/ui/Toast";
import { PageHeader } from "@/app/components/ui/PageHeader";

function NewStudent() {
  const router = useRouter();
  const t = useTranslations("students");

  const [alert, setAlert] = useState({ text: "", severity: "" });

  const onSubmit = async (data) => {
    const student = await createStudent(data);
    if (student) {
      const text = t("flash.added", { name: `${student.first_name} ${student.last_name}` });
      router.push(
        `/dashboard/payments/${student.id}?text=${encodeURIComponent(text)}&severity=success`
      );
    } else {
      setAlert({
        text: t("flash.createFailed"),
        severity: "error",
      });
    }
  };

  return (
    <>
      {alert.text && (
        <Toast
          text={alert.text}
          severity={alert.severity}
          duration={5000}
          onExited={() => setAlert({ text: "", severity: "" })}
        />
      )}
      <PageHeader
        title={t("new")}
        breadcrumbs={[{ label: t("title"), href: "/dashboard/students" }]}
      />

      <StudentForm onSubmit={onSubmit} />
    </>
  );
}

export default NewStudent;
