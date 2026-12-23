"use client";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { CheckCircle2, Clock, XCircle } from "lucide-react";
import { Wordmark } from "@/app/components/brand/Wordmark";
import { buttonVariants } from "@/app/components/ui/Button";
import { useFormat } from "@/app/components/utils/useFormat";

// The provider usually confirms within seconds; ask for a minute.
const POLLS = 12;
const POLL_MS = 5000;

// Where Wompi or N1co send the student after paying. Public: the order's
// random id is all it takes, and it shows nothing about the student.
export default function PayReturnPage() {
  const t = useTranslations("pay");
  const { formatMoney } = useFormat();
  const { orderId } = useParams();
  const [order, setOrder] = useState(null);
  const [failed, setFailed] = useState(false);
  const [waiting, setWaiting] = useState(true);

  useEffect(() => {
    let stopped = false;
    (async () => {
      let found = false;
      for (let attempt = 0; attempt < POLLS && !stopped; attempt += 1) {
        const response = await fetch(`/api/payments/orders/status?id=${encodeURIComponent(orderId)}`).catch(
          () => null
        );
        if (stopped) return;
        if (response?.status === 404) break;
        if (response?.ok) {
          const data = await response.json();
          found = true;
          setOrder(data);
          if (data.status !== "open") break;
        }
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
      }
      if (stopped) return;
      setFailed(!found);
      setWaiting(false);
    })();
    return () => {
      stopped = true;
    };
  }, [orderId]);

  const state = failed ? "notFound" : !order ? "loading" : order.status;
  const Icon = state === "paid" ? CheckCircle2 : ["open", "loading"].includes(state) ? Clock : XCircle;

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-brand-bone px-4 py-10">
      <div className="w-full max-w-md rounded-xl border border-brand-dark/10 bg-white p-8 text-center" aria-live="polite">
        <Icon
          className={`mx-auto h-10 w-10 ${state === "paid" ? "text-success" : "text-brand-dark/50"}`}
          aria-hidden="true"
        />
        <h1 className="mt-4 text-2xl font-bold text-brand-dark">{t(`${state}.title`)}</h1>
        <p className="mt-2 text-brand-dark/70">
          {t(`${state}.body`, { studio: order?.studio ?? "" })}
        </p>
        {order && (
          <p className="mt-4 font-medium text-brand-dark">
            {order.title} · {formatMoney(order.amount)}
          </p>
        )}
        {state === "open" && !waiting && order.url && (
          <a href={order.url} className={buttonVariants({ className: "mt-6" })}>
            {t("open.payNow")}
          </a>
        )}
      </div>
      <div className="mt-6">
        <Wordmark />
      </div>
    </main>
  );
}
