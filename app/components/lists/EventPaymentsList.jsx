import { useTranslations } from "next-intl";
import Loading from "../Loading";
import Link from "next/link";
import { useEffect, useState } from "react";
import { getEventPayments } from "@/api/events/event_payment";
import { Button, buttonVariants } from "@/app/components/ui/Button";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/app/components/ui/Table";
import { usePaymentMethods } from "@/app/components/utils/usePaymentMethods";
import { useFormat } from "@/app/components/utils/useFormat";

function EventPaymentsList({ eventId, eventName = "" }) {
  const t = useTranslations("events.payments");
  const { formatDate, formatMoney } = useFormat();
  const { label: methodLabel } = usePaymentMethods();

  const [loading, setLoading] = useState(true);
  const [payments, setPayments] = useState([]);

  useEffect(() => {
    fetchEventPayments();
  }, []);

  const fetchEventPayments = async () => {
    const paymentList = await getEventPayments(eventId);
    setPayments(paymentList);
    setLoading(false);
  };

  const escapeCsv = (value) => {
    if (value === null || value === undefined) return "";
    const stringValue = value.toString();
    if (stringValue.includes(",") || stringValue.includes("\"") || stringValue.includes("\n")) {
      return `"${stringValue.replace(/"/g, '""')}"`;
    }
    return stringValue;
  };

  const splitClientName = (name) => {
    const parts = name ? name.trim().split(/\s+/).filter(Boolean) : [];
    const first = parts[0] || "";
    const last = parts.length > 1 ? parts.slice(1).join(" ") : "";
    return { first, last };
  };

  const exportToCsv = () => {
    const headerRow = [t("csv.lastName"), t("csv.firstName")];
    const rows = payments.map((payment) => {
      const { first, last } = splitClientName(payment.client_name || "");
      return [escapeCsv(last), escapeCsv(first)];
    });

    const csvLines = [
      `${escapeCsv(t("csv.eventName"))},${escapeCsv(eventName || t("csv.event"))}`,
      "",
      headerRow.join(","),
      ...rows.map((cols) => cols.join(",")),
    ];

    const blob = new Blob([csvLines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute(
      "download",
      `${(eventName || "event").toLowerCase().replace(/\s+/g, "-")}-${t("csv.fileSuffix")}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (loading) return <Loading variant="table" />;

  return (
    <div className="rounded-lg border border-brand-dark/10 bg-white p-6">
      <h2 className="text-xl font-semibold text-brand-dark">{t("title")}</h2>
      <hr className="my-4 border-brand-dark/10" />
      <div className="mb-4 flex justify-between">
        <Link
          href={`/dashboard/events/${eventId}/payment`}
          className={buttonVariants()}
        >
          {t("record")}
        </Link>
        <Button variant="outline" onClick={exportToCsv}>
          {t("export")}
        </Button>
      </div>
      {payments.length === 0 ? (
        <p className="py-8 text-center text-sm text-brand-dark/60">
          {t("empty")}
        </p>
      ) : (
        <div className="rounded-lg border border-brand-dark/10 bg-white p-2">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("client")}</TableHead>
                <TableHead>{t("date")}</TableHead>
                <TableHead>{t("method")}</TableHead>
                <TableHead>{t("amount")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {payments.map((payment) => (
                <TableRow key={payment.id}>
                  <TableCell>{payment.client_name || "-"}</TableCell>
                  <TableCell>{formatDate(payment.payment_date)}</TableCell>
                  <TableCell>{methodLabel(payment.payment_method) || "-"}</TableCell>
                  <TableCell>
                    {formatMoney(payment.payment_amount ?? 0)}
                  </TableCell>
                </TableRow>
              ))}
              <TableRow className="bg-brand-dark/5 font-bold">
                <TableCell colSpan={2}></TableCell>
                <TableCell>{t("total")}</TableCell>
                <TableCell>
                  {formatMoney(payments.reduce((sum, payment) => sum + (payment.payment_amount || 0), 0))}
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

export default EventPaymentsList;
