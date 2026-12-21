import { useEffect, useState } from "react";
import { getPrivateLessonsInRange } from "@/api/private_lesson/private_lesson";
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

const PrivateLessonsByPeriod = ({ startDate, endDate }) => {
  const t = useTranslations("charts");
  const { formatMoney, formatDate } = useFormat();
  const [data, setData] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const result = await getPrivateLessonsInRange(startDate, endDate);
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
        {t("privateLessons.title")}
      </h3>
      <div className="rounded-lg border border-brand-dark/10 bg-white p-2">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("student")}</TableHead>
              <TableHead>{t("privateLessons.instructor")}</TableHead>
              <TableHead>{t("purchased")}</TableHead>
              <TableHead>{t("privateLessons.lessons")}</TableHead>
              <TableHead>{t("amount")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((item) => (
              <TableRow key={item.id}>
                <TableCell>
                  {item.first_name} {item.last_name}
                </TableCell>
                <TableCell>{item.instructor_name}</TableCell>
                <TableCell>{formatDate(item.date_purchased)}</TableCell>
                <TableCell>{item.lessons_purchased}</TableCell>
                <TableCell>{formatMoney(item.amount)}</TableCell>
              </TableRow>
            ))}
            <TableRow className="bg-brand-dark/5 font-bold">
              <TableCell colSpan={4}>{t("total")}</TableCell>
              <TableCell>
                {formatMoney(data.reduce((sum, item) => sum + (item.amount || 0), 0))}
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>
    </div>
  );
};

export default PrivateLessonsByPeriod;
