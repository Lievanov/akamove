"use client";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useRouter, useParams, useSearchParams } from "next/navigation";

import PaymentForm from "@/app/components/form/PaymentForm";
import Loading from "@/app/components/Loading";
import { getStudentById, updateStudentCredit } from "@/api/student/students";
import { createPayment } from "@/api/payment/payment";
import { createEventPayment } from "@/api/events/event_payment";
import { getLatestPeriod } from "@/api/period/period";
import { Toast } from "@/app/components/ui/Toast";
import { PageHeader } from "@/app/components/ui/PageHeader";
import { useFlashAlert } from "@/app/components/utils/useFlashAlert";
import ClassesByPayment from "@/app/components/lists/ClassesByPayment";
import PunchPassForm from "@/app/components/form/PunchPassForm";
import { getPassTypes } from "@/api/punch_pass/punch_pass";

function NewPayment() {
  const t = useTranslations("payments");
  const tStudents = useTranslations("students");
  const router = useRouter();
  const { studentId } = useParams();
  // ?sell=punch-pass (from the Payments list) opens on the Punch pass tab.
  const searchParams = useSearchParams();
  const [student, setStudent] = useState({});
  const [period, setPeriod] = useState({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [alert, setAlert] = useFlashAlert();
  const [passTypes, setPassTypes] = useState([]);
  const fullName = [student.first_name, student.last_name].filter(Boolean).join(" ");

  useEffect(() => {
    getStudent();
  }, []);

  const getStudent = async () => {
    setPeriod(await getLatestPeriod());
    setStudent(await getStudentById(studentId));
    setPassTypes((await getPassTypes()) ?? []);
    setLoading(false);
  };

  const onSubmit = async (data) => {
    if (submitting) return;

    setSubmitting(true);
    try {
      if (data.is_event_payment) {
        const today = new Date().toISOString().split("T")[0];
        const clientName =
          data.client_name && data.client_name.trim().length > 0
            ? data.client_name.trim()
            : `${student.first_name || ""} ${student.last_name || ""}`.trim();

        const success = await createEventPayment({
          event_id: data.event_id,
          payment_date: today,
          payment_amount: parseFloat(data.payment_amount),
          client_name: clientName || "Unknown",
        });

        if (success) {
          // If the student applied credit toward the event, persist the new balance.
          if (
            student?.id &&
            data.credit !== undefined &&
            data.credit !== null &&
            data.credit !== ""
          ) {
            await updateStudentCredit(student.id, parseFloat(data.credit));
          }
          router.back();
          return;
        }
      } else {
        data.student_id = student.id;
        const success = await createPayment(data);

        if (success) {
          // Immediately disable further submissions
          setSubmitting(true); // Keep it true to prevent any further clicks
          router.push(
            `/dashboard/students?text=${encodeURIComponent(t("flash.recorded", { name: fullName }))}&severity=success`
          );
          return;
        }
      }

      setAlert({
        text: t("flash.createFailed"),
        severity: "error",
      });
      setSubmitting(false); // Allow retry on failure
    } catch (error) {
      console.error("Payment submission error:", error);
      setAlert({
        text: t("flash.recordFailed"),
        severity: "error",
      });
      setSubmitting(false); // Allow retry on error
    }
  };

  // Show the new pass on the student's page, where entries are recorded.
  const onPassSold = () => {
    router.push(
      `/dashboard/students/${studentId}?text=${encodeURIComponent(t("flash.passSold", { name: fullName }))}&severity=success`
    );
  };

  if (loading) return <Loading variant="form-page" />;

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
        title={t("recordTitle", { name: fullName })}
        breadcrumbs={[
          { label: tStudents("title"), href: "/dashboard/students" },
          {
            label: fullName,
            href: `/dashboard/students/${studentId}`,
          },
        ]}
      />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <PaymentForm
            onSubmit={onSubmit}
            period={period}
            student={student}
            isSubmitting={submitting}
            defaultTab={searchParams.get("sell") === "punch-pass" ? "punch-pass" : "classes"}
            punchPassPanel={
              <PunchPassForm
                inline
                studentId={studentId}
                passTypes={passTypes}
                onSaved={onPassSold}
              />
            }
          />
        </div>
        <div className="lg:col-span-5">
          <ClassesByPayment studentId={studentId} />
        </div>
      </div>
    </>
  );
}

export default NewPayment;
