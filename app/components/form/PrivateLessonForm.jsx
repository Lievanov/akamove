"use client";
import { useTranslations } from "next-intl";
import { useFormat } from "@/app/components/utils/useFormat";
import { useCallback, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import moment from "moment";
import { debounce } from "lodash";
import { BackButton } from "@/app/components/ui/BackButton";
import { Button } from "@/app/components/ui/Button";
import TextInput from "@/app/components/ui/TextInput";
import { Select } from "@/app/components/ui/Select";
import { usePaymentMethods } from "@/app/components/utils/usePaymentMethods";
import { Combobox } from "@/app/components/ui/Combobox";
import { DatePicker } from "@/app/components/ui/DatePicker";
import { getStudents } from "@/api/student/students";
import { getAllInstructors } from "@/api/instructor/instructor";

const PrivateLessonForm = ({
  onSubmit,
  lesson,
  presetStudent,
  backRouteTo = "/dashboard/private-lessons",
}) => {
  const t = useTranslations("privateLessons.form");
  const tc = useTranslations("common");
  const { formatMoney } = useFormat();
  const { options: paymentMethodOptions } = usePaymentMethods(lesson?.payment_method);
  const {
    control,
    setValue,
    watch,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    // Older lessons have no method; leave it blank rather than guess one.
    defaultValues: { payment_method: lesson ? lesson.payment_method ?? "" : "Card" },
  });

  const watchedAmount = watch("amount");
  const watchedLessonsPurchased = watch("lessons_purchased");
  const perLesson =
    Number(watchedAmount) > 0 && Number(watchedLessonsPurchased) > 0
      ? (Number(watchedAmount) / Number(watchedLessonsPurchased)).toFixed(2)
      : null;

  const [datePurchased, setDatePurchased] = useState(new Date());
  const [instructors, setInstructors] = useState([]);
  const [selectedInstructor, setSelectedInstructor] = useState(null);
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [studentOptions, setStudentOptions] = useState([]);

  const searchStudents = useCallback(
    debounce(async (value) => {
      const results = await getStudents(0, 9, value);
      setStudentOptions(results || []);
    }, 300),
    []
  );

  useEffect(() => {
    const init = async () => {
      const allInstructors = await getAllInstructors();
      setInstructors(allInstructors || []);

      if (lesson) {
        setValue("lessons_purchased", lesson.lessons_purchased);
        setValue("amount", lesson.amount);
        setDatePurchased(
          lesson.date_purchased ? moment(lesson.date_purchased).toDate() : new Date()
        );

        const instructor = (allInstructors || []).find(
          (i) => i.id === lesson.instructor_id
        );
        setSelectedInstructor(instructor || null);

        if (lesson.student) {
          setSelectedStudent({
            id: lesson.student_id,
            first_name: lesson.student.first_name,
            last_name: lesson.student.last_name,
          });
        }
      }
    };
    init();
  }, [lesson]);

  useEffect(() => {
    if (presetStudent && !lesson) {
      setSelectedStudent({
        id: presetStudent.id,
        first_name: presetStudent.first_name,
        last_name: presetStudent.last_name,
      });
    }
  }, [presetStudent, lesson]);

  const preSubmit = async (data) => {
    await onSubmit({
      ...data,
      student_id: selectedStudent?.id,
      instructor_id: selectedInstructor?.id,
      date_purchased: moment(datePurchased).format("YYYY-MM-DD"),
      lessons_purchased: Number(data.lessons_purchased),
      amount: Number(data.amount),
      payment_method: data.payment_method || null,
    });
  };

  return (
    <div className="mx-auto max-w-2xl px-4 pb-8">
      <div className="my-6 rounded-lg border border-brand-dark/10 bg-white p-6 md:my-10 md:p-8">
        <form onSubmit={handleSubmit(preSubmit)}>
          <div className="space-y-4 border-t border-brand-dark/10 pt-6">
            <Combobox
              label={t("student")}
              required
              value={selectedStudent}
              onChange={setSelectedStudent}
              onSearchChange={searchStudents}
              options={studentOptions}
              getOptionLabel={(o) => `${o.first_name} ${o.last_name}`}
              placeholder={t("searchByName")}
              searchPlaceholder={t("searchByName")}
            />
            <Combobox
              label={t("instructor")}
              required
              value={selectedInstructor}
              onChange={setSelectedInstructor}
              options={instructors}
              getOptionLabel={(o) => o.name}
            />
            <TextInput
              property="lessons_purchased"
              label={t("lessonsPurchased")}
              errors={errors}
              control={control}
              required={t("lessonsPurchasedRequired")}
              type="number"
              step="1"
            />
            <DatePicker
              label={t("datePurchased")}
              value={datePurchased}
              onChange={setDatePurchased}
            />
            <TextInput
              property="amount"
              label={t("amount")}
              errors={errors}
              control={control}
              required={t("amountRequired")}
              type="number"
              step="0.01"
              prefix="$"
            />
            <Select
              label={t("method")}
              property="payment_method"
              errors={errors}
              control={control}
              required={lesson && !lesson.payment_method ? undefined : t("methodRequired")}
              options={paymentMethodOptions}
            />
            {perLesson && (
              <p className="text-sm text-brand-dark/60">
                {t.rich("perLesson", {
                  amount: formatMoney(perLesson),
                  strong: (chunks) => <span className="font-bold text-brand-dark">{chunks}</span>,
                })}
              </p>
            )}
          </div>
          <div className="mt-6 flex justify-end gap-2">
            <BackButton routeTo={backRouteTo} />
            <Button type="submit" autoFocus disabled={isSubmitting}>
              {isSubmitting ? tc("saving") : lesson ? t("update") : t("create")}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default PrivateLessonForm;
