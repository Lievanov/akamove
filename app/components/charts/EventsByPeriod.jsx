import { useEffect, useState } from "react";
import { getEventPaymentsInRange } from "@/api/events/event_payment";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/app/components/ui/Table";
import { useTranslations } from "next-intl";
import { useFormat } from "@/app/components/utils/useFormat";

const EventsByPeriod = ({ startDate, endDate }) => {
  const t = useTranslations("charts");
  const { formatMoney, formatDate } = useFormat();
  const [data, setData] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const result = await getEventPaymentsInRange(startDate, endDate);
        setData(result);
      } catch (err) {
        setError(t("loadFailed"));
        console.error(err);
      }
    };

    fetchData();
  }, [startDate, endDate]);

  if (error) {
    return <p className="text-sm text-danger">{error}</p>;
  }

  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold text-brand-dark">
        {t("events.title")}
      </h3>
      <div className="rounded-lg border border-brand-dark/10 bg-white p-2">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("events.event")}</TableHead>
              <TableHead>{t("events.client")}</TableHead>
              <TableHead>{t("events.date")}</TableHead>
              <TableHead>{t("amount")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((item) => (
              <TableRow key={item.id}>
                <TableCell>{item.event?.event_name}</TableCell>
                <TableCell>{item.client_name}</TableCell>
                <TableCell>{formatDate(item.payment_date)}</TableCell>
                <TableCell>{formatMoney(item.payment_amount)}</TableCell>
              </TableRow>
            ))}
            <TableRow className="bg-brand-dark/5 font-bold">
              <TableCell colSpan={3}>{t("total")}</TableCell>
              <TableCell>
                {formatMoney(data.reduce((sum, item) => sum + (item.payment_amount || 0), 0))}
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>
    </div>
  );
};

export default EventsByPeriod;
