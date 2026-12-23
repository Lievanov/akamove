"use client";
import { getTimezone } from "@/api/settings/settings";
import { getTodayInTimezone } from "@/app/components/utils/utils";
import { safeReturnPath, withFlash } from "@/lib/returnTo";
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
import { getMembershipTypes, getStudentMembership } from "@/api/membership/membership";
import MembershipPaymentForm from "@/app/components/form/MembershipPaymentForm";
import PaymentLinkCard from "@/app/components/payments/PaymentLinkCard";
import { useActiveTenant } from "@/app/context/TenantContext";

// ?sell= opens a tab, and the payment link starts on the same thing.
const LINK_KIND = { "punch-pass": "punch_pass", membership: "membership" };

function NewPayment() {
  const t = useTranslations("payments");
  const tStudents = useTranslations("students");
  const router = useRouter();
  const { studentId } = useParams();
  // Memberships and online payments are for El Salvador only.
  const isSv = useActiveTenant().activeTenant?.market === "sv";
  const searchParams = useSearchParams();
  const sell = searchParams.get("sell");
  const [student, setStudent] = useState({});
  const [period, setPeriod] = useState({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [alert, setAlert] = useFlashAlert();
  // Where the payment was started from (lib/returnTo.js).
  const returnTo = safeReturnPath(searchParams.get("returnTo"));
  const [passTypes, setPassTypes] = useState([]);
  const [membershipTypes, setMembershipTypes] = useState([]);
  const [membership, setMembership] = useState(null);
  const fullName = [student.first_name, student.last_name].filter(Boolean).join(" ");

  useEffect(() => {
    getStudent();
  }, []);

  const getStudent = async () => {
    setPeriod(await getLatestPeriod());
    setStudent(await getStudentById(studentId));
    setPassTypes((await getPassTypes()) ?? []);
    if (isSv) {
      setMembershipTypes((await getMembershipTypes()) ?? []);
      setMembership((await getStudentMembership(studentId)) ?? null);
    }
    setLoading(false);
  };

  const onSubmit = async (data) => {
    if (submitting) return;

    setSubmitting(true);
    try {
      if (data.is_event_payment) {
        const today = getTodayInTimezone(await getTimezone());
        const clientName =
          data.client_name && data.client_name.trim().length > 0
            ? data.client_name.trim()
            : `${student.first_name || ""} ${student.last_name || ""}`.trim();

        const success = await createEventPayment({
          event_id: data.event_id,
          payment_date: today,
          payment_amount: parseFloat(data.payment_amount),
          payment_method: data.payment_method,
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
          if (returnTo) router.push(withFlash(returnTo, t("flash.recorded", { name: fullName })));
          else router.back();
          return;
        }
      } else {
        data.student_id = student.id;
        const success = await createPayment(data);

        if (success) {
          // Immediately disable further submissions
          setSubmitting(true); // Keep it true to prevent any further clicks
          router.push(
            withFlash(returnTo ?? "/dashboard/students", t("flash.recorded", { name: fullName }))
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

  // Without a page to go back to, show the new pass on the student's page,
  // where entries are recorded.
  const onPassSold = () => {
    router.push(
      withFlash(returnTo ?? `/dashboard/students/${studentId}`, t("flash.passSold", { name: fullName }))
    );
  };

  const onMembershipPaid = (text) => {
    router.push(withFlash(returnTo ?? `/dashboard/students/${studentId}`, text));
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
            cancelTo={returnTo ?? undefined}
            defaultTab={sell === "punch-pass" || (sell === "membership" && isSv) ? sell : "classes"}
            punchPassPanel={
              <PunchPassForm
                inline
                studentId={studentId}
                passTypes={passTypes}
                onSaved={onPassSold}
              />
            }
            membershipPanel={
              isSv && (
                <MembershipPaymentForm
                  studentId={studentId}
                  types={membershipTypes}
                  membership={membership}
                  onSaved={onMembershipPaid}
                  cancelTo={returnTo ?? undefined}
                />
              )
            }
          />
        </div>
        <div className="px-4 pb-8 lg:col-span-5 lg:pl-0">
          {isSv && (
            <PaymentLinkCard
              student={student}
              passTypes={passTypes}
              membershipTypes={membershipTypes}
              membership={membership}
              defaultKind={LINK_KIND[sell]}
            />
          )}
          <ClassesByPayment studentId={studentId} />
        </div>
      </div>
    </>
  );
}

export default NewPayment;
