"use client";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Link2 } from "lucide-react";
import {
  cancelPaymentLink,
  checkPaymentLink,
  getOnlinePaymentsStatus,
  getOrderIssues,
  getOrders,
  resolveOrderIssue,
} from "@/api/online_payments/online_payments";
import { useActiveTenant } from "@/app/context/TenantContext";
import { canAccess } from "@/app/dashboard/access";
import Loading from "@/app/components/Loading";
import { Alert } from "@/app/components/ui/Alert";
import { Button, buttonVariants } from "@/app/components/ui/Button";
import { Chip } from "@/app/components/ui/Chip";
import { ConfirmDialog } from "@/app/components/ui/ConfirmDialog";
import { Dialog, DialogContent, DialogTitle } from "@/app/components/ui/Dialog";
import { EmptyState } from "@/app/components/ui/EmptyState";
import { RowMenu } from "@/app/components/ui/RowMenu";
import { ServerTableCard, rowLinkClass } from "@/app/components/ui/ServerTableCard";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/app/components/ui/Table";
import { useFormat } from "@/app/components/utils/useFormat";
import { useServerTable } from "@/app/components/utils/useServerTable";
import ShareLink from "./ShareLink";
import { usePaymentsErrorText } from "./usePaymentsErrorText";

const SETTINGS_PATH = "/dashboard/settings/online-payments";
const TONE = { open: "warning", paid: "success", expired: "neutral", cancelled: "neutral" };
const fetchOrders = ({ from, to }) => getOrders(from, to);

const nameOf = (student) => [student?.first_name, student?.last_name].filter(Boolean).join(" ");

// Payments → Online: every payment link and its state, and on top the
// payments the studio has to give back. `onAlert`: { text, severity }.
function OnlinePaymentsTab({ onAlert }) {
  const t = useTranslations("onlinePayments");
  const tPay = useTranslations("payments");
  const { formatDate, formatMoney } = useFormat();
  const errorText = usePaymentsErrorText();
  const { activeTenant } = useActiveTenant();
  const isAdmin = activeTenant?.role === "admin";
  const table = useServerTable({ fetchPage: fetchOrders });
  const [issues, setIssues] = useState([]);
  const [connected, setConnected] = useState(true);
  const [sharing, setSharing] = useState(null);
  const [cancelling, setCancelling] = useState(null);
  const [resolving, setResolving] = useState(null);

  const loadIssues = useCallback(() => getOrderIssues().then((rows) => setIssues(rows ?? [])), []);

  useEffect(() => {
    loadIssues();
    getOnlinePaymentsStatus().then((status) => setConnected(status !== null));
  }, [loadIssues]);

  const check = async (order) => {
    const { data, error } = await checkPaymentLink(order.id);
    if (error) onAlert({ text: errorText(error), severity: "error" });
    else if (data.status === "paid") onAlert({ text: t("orders.nowPaid"), severity: "success" });
    else onAlert({ text: t("orders.notPaidYet"), severity: "info" });
    table.refresh();
    loadIssues();
  };

  const cancel = async () => {
    const { error } = await cancelPaymentLink(cancelling.id);
    onAlert(
      error
        ? { text: errorText(error), severity: "error" }
        : { text: t("orders.cancelled"), severity: "success" }
    );
    table.refresh();
  };

  const resolve = async () => {
    const ok = await resolveOrderIssue(resolving.id);
    onAlert({ text: ok ? t("issues.resolved") : t("issues.resolveFailed"), severity: ok ? "success" : "error" });
    loadIssues();
  };

  if (table.isLoading) return <Loading variant="table" />;

  return (
    <>
      {issues.length > 0 && (
        <Alert severity="warning" className="mb-4">
          <p className="font-semibold">{t("issues.title", { count: issues.length })}</p>
          <p className="mt-1">{t("issues.body")}</p>
          <ul className="mt-3 space-y-3">
            {issues.map((issue) => (
              <li key={issue.id} className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  {formatMoney(issue.amount)} · {nameOf(issue.order?.student) || tPay("unnamed")} ·{" "}
                  {issue.order?.title}
                  <span className="block text-xs">
                    {t(`issues.reasons.${issue.issue}`, { amount: formatMoney(issue.order?.amount) })}{" "}
                    {formatDate(issue.received_at)} ·{" "}
                    {t("issues.reference", { id: issue.payment_ref ?? issue.transaction_id })}
                  </span>
                </span>
                {isAdmin && (
                  <Button variant="outline" size="sm" onClick={() => setResolving(issue)}>
                    {t("issues.resolve")}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Alert>
      )}

      {table.isEmpty ? (
        <EmptyState
          icon={Link2}
          title={t("orders.empty.title")}
          description={connected ? t("orders.empty.description") : t("link.notConnected")}
          action={
            connected ? (
              <Link href="/dashboard/students" className={buttonVariants()}>
                {tPay("goToStudents")}
              </Link>
            ) : (
              canAccess(SETTINGS_PATH, activeTenant?.role) && (
                <Link href={SETTINGS_PATH} className={buttonVariants()}>
                  {t("link.connect")}
                </Link>
              )
            )
          }
        />
      ) : (
        <ServerTableCard table={table} noun={[t("orders.noun.one"), t("orders.noun.many")]}>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("orders.student")}</TableHead>
                <TableHead>{t("orders.what")}</TableHead>
                <TableHead className="hidden sm:table-cell">{t("orders.created")}</TableHead>
                <TableHead className="text-right">{t("orders.amount")}</TableHead>
                <TableHead>
                  <span className="sr-only">{t("orders.actions")}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {table.rows.map((order) => {
                const name = nameOf(order.student) || tPay("unnamed");
                const open = order.status === "open";
                return (
                  <TableRow key={order.id}>
                    <TableCell>
                      {order.student_id ? (
                        <Link href={`/dashboard/students/${order.student_id}`} className={rowLinkClass}>
                          {name}
                        </Link>
                      ) : (
                        name
                      )}
                    </TableCell>
                    <TableCell>
                      <span className="mr-2">{order.title}</span>
                      <Chip label={t(`orders.status.${order.status}`)} tone={TONE[order.status]} />
                      {open && (
                        <span className="block text-xs text-brand-dark/60">
                          {t("orders.expires", { date: formatDate(order.expires_at) })}
                        </span>
                      )}
                      {order.paid_at && (
                        <span className="block text-xs text-brand-dark/60">
                          {t("orders.paidOn", { date: formatDate(order.paid_at) })}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="hidden whitespace-nowrap sm:table-cell">
                      {formatDate(order.created_at)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right font-medium">
                      {formatMoney(order.amount)}
                    </TableCell>
                    <TableCell className="text-right">
                      <RowMenu
                        label={tPay("moreActions", { name })}
                        items={[
                          open && { label: t("orders.share"), onSelect: () => setSharing(order) },
                          order.status !== "paid" && {
                            label: t("orders.check"),
                            onSelect: () => check(order),
                          },
                          open && {
                            label: t("orders.cancel"),
                            danger: true,
                            onSelect: () => setCancelling(order),
                          },
                          order.student_id && {
                            label: tPay("viewStudent"),
                            href: `/dashboard/students/${order.student_id}`,
                          },
                        ]}
                      />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </ServerTableCard>
      )}

      <Dialog open={!!sharing} onOpenChange={(open) => !open && setSharing(null)}>
        <DialogContent>
          <DialogTitle>{t("orders.share")}</DialogTitle>
          {sharing && (
            <ShareLink
              url={sharing.link_url}
              phone={sharing.student?.phone}
              message={t("link.message", {
                name: sharing.student?.first_name ?? "",
                title: sharing.title,
                amount: formatMoney(sharing.amount),
                studio: activeTenant?.name ?? "",
              })}
            />
          )}
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={!!cancelling}
        onOpenChange={(open) => !open && setCancelling(null)}
        title={t("orders.cancelDialog.title")}
        description={t("orders.cancelDialog.body")}
        confirmLabel={t("orders.cancel")}
        danger
        onConfirm={cancel}
      />
      <ConfirmDialog
        open={!!resolving}
        onOpenChange={(open) => !open && setResolving(null)}
        title={t("issues.resolveDialog.title")}
        description={resolving && t("issues.resolveDialog.body", { amount: formatMoney(resolving.amount) })}
        confirmLabel={t("issues.resolve")}
        onConfirm={resolve}
      />
    </>
  );
}

export default OnlinePaymentsTab;
