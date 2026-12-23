"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { getStudentById, updateStudent } from "@/api/student/students";
import StudentForm from "@/app/components/form/StudentForm";
import Loading from "@/app/components/Loading";
import { Toast } from "@/app/components/ui/Toast";
import { PageHeader } from "@/app/components/ui/PageHeader";
import { useFlashAlert } from "@/app/components/utils/useFlashAlert";
import { buttonVariants } from "@/app/components/ui/Button";
import BookingsByStudent from "@/app/components/lists/BookingsByStudent";
import ClassesByStudent from "@/app/components/lists/ClassesByStudent";
import MembershipByStudent from "@/app/components/lists/MembershipByStudent";
import { useActiveTenant } from "@/app/context/TenantContext";
import PunchPassesByStudent from "@/app/components/lists/PunchPassesByStudent";

function ViewStudent() {
  const t = useTranslations("students");
  const { id } = useParams();
  const { activeTenant } = useActiveTenant();
  const [loading, setLoading] = useState(true);
  const [alert, setAlert] = useFlashAlert();
  const [student, setStudent] = useState({});
  // Cancelling a booking changes the pass, and undoing an entry frees its
  // spot: each card reloads when the other one changes.
  const [passVersion, setPassVersion] = useState(0);
  const [bookingVersion, setBookingVersion] = useState(0);

  useEffect(() => {
    getStudent();
  }, []);

  const getStudent = async () => {
    setStudent(await getStudentById(id));
    setLoading(false);
  };

  const onSubmit = async (data) => {
    if (await updateStudent(data)) {
      setAlert({ text: t("flash.updated"), severity: "success" });
    } else
      setAlert({
        text: t("flash.updateFailed"),
        severity: "error",
      });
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
        title={`${student.first_name} ${student.last_name}`}
        breadcrumbs={[{ label: t("title"), href: "/dashboard/students" }]}
        actions={
          <>
            <Link
              href={`/dashboard/students/${id}/edit`}
              className={buttonVariants({ variant: "outline" })}
            >
              {t("update")}
            </Link>
            <Link
              href={`/dashboard/private-lessons/new?studentId=${id}`}
              className={buttonVariants({ variant: "outline" })}
            >
              {t("addPrivateLesson")}
            </Link>
            <Link
              href={`/dashboard/payments/${id}`}
              className={buttonVariants()}
            >
              {t("recordPayment")}
            </Link>
          </>
        }
      />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <StudentForm onSubmit={onSubmit} data={student} isReadOnly={true} />
        <div className="space-y-4">
          <PunchPassesByStudent
            key={`pass-${passVersion}`}
            studentId={id}
            studentName={student.first_name}
            onChange={(next) => {
              setAlert(next);
              setBookingVersion((v) => v + 1);
            }}
          />
          <BookingsByStudent
            key={`bookings-${bookingVersion}`}
            studentId={id}
            onChange={(next) => {
              setAlert(next);
              setPassVersion((v) => v + 1);
            }}
          />
          {activeTenant?.market === "sv" && <MembershipByStudent studentId={id} onChange={setAlert} />}
          <ClassesByStudent studentId={id} />
        </div>
      </div>
    </>
  );
}

export default ViewStudent;
