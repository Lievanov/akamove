"use client";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";
import Loading from "../Loading";
import { getPaymentsByStudentId } from "@/api/payment/payment";
import { ClassChips } from "@/app/components/ui/ClassChips";
import { iconButtonClass } from "@/app/components/ui/IconButton";
import Link from "next/link";
import { cn } from "@/app/components/ui/utils/cn";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/app/components/ui/Table";
import { useFormat } from "@/app/components/utils/useFormat";

function ClassesByPayment({ studentId, currentPaymentId }) {
  const t = useTranslations("payments.history");
  const { formatMoney } = useFormat();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [payments, setPayments] = useState([]);

  useEffect(() => {
    fetchPaymentsByStudentId();
  }, []);

  const fetchPaymentsByStudentId = async () => {
    const paymentList = await getPaymentsByStudentId(studentId);
    setPayments(paymentList);
    setLoading(false);
  };

  if (loading) return <Loading variant="table" />;

  return (
    <div className="rounded-lg border border-brand-dark/10 bg-white p-6">
      <h2 className="text-center text-xl font-semibold text-brand-dark">
        {t("title")}
      </h2>
      <div className="mt-4 rounded-lg border border-brand-dark/10 bg-white p-2">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("classes")}</TableHead>
              <TableHead>{t("period")}</TableHead>
              <TableHead>{t("amount")}</TableHead>
              <TableHead>
                <span className="sr-only">{t("actions")}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {payments.map((row) => (
              <TableRow
                key={row.id}
                className={cn(row.id === currentPaymentId && "bg-brand-vermilion/10")}
              >
                <TableCell>
                  <ClassChips
                    colorIds={row.class_type}
                    classes={row.class_info}
                    router={router}
                  />
                </TableCell>
                <TableCell>{row.period_name}</TableCell>
                <TableCell>{formatMoney(row.payment_amount)}</TableCell>
                <TableCell>
                  <Link
                    href={`/dashboard/payments/edit/${row.id}`}
                    aria-label={t("update")}
                    className={iconButtonClass}
                  >
                    <Pencil className="h-4 w-4" />
                  </Link>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

export default ClassesByPayment;
