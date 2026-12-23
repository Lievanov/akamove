"use client";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import moment from "moment";
import { Pencil, Ticket, Trash2, Undo2 } from "lucide-react";
import Loading from "../Loading";
import {
  getPassesByStudent,
  getPassTypes,
  isUpcomingEntry,
  deletePass,
  deletePunch,
  entriesRemaining,
  entriesUsed,
  nextPassToUse,
  passStatus,
} from "@/api/punch_pass/punch_pass";
import { classLabel } from "@/lib/classLabel";
import { getAllClasses } from "@/api/class/class";
import { getAllLocations } from "@/api/location/location";
import { getTimezone } from "@/api/settings/settings";
import { useActiveTenant } from "@/app/context/TenantContext";
import PunchPassForm from "@/app/components/form/PunchPassForm";
import PunchEntryForm from "@/app/components/form/PunchEntryForm";
import { Button } from "@/app/components/ui/Button";
import { IconButton } from "@/app/components/ui/IconButton";
import { Alert } from "@/app/components/ui/Alert";
import { Chip } from "@/app/components/ui/Chip";
import { EmptyState } from "@/app/components/ui/EmptyState";
import { ConfirmDialog } from "@/app/components/ui/ConfirmDialog";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/app/components/ui/Table";
import { getTodayInTimezone } from "@/app/components/utils/utils";
import { useFormat } from "@/app/components/utils/useFormat";
import { usePaymentMethods } from "@/app/components/utils/usePaymentMethods";

// Label: punchPass.status.<status>.
const STATUS_TONE = {
  active: "success",
  used_up: "neutral",
  expired: "danger",
};

// Days before expiry at which an active pass gets a heads-up.
const EXPIRY_WARNING_DAYS = 7;

const daysUntil = (isoDate, today) =>
  moment(isoDate, "YYYY-MM-DD").diff(moment(today, "YYYY-MM-DD"), "days");

function PunchPassesByStudent({ studentId, studentName, onChange }) {
  const t = useTranslations("punchPass");
  const { formatDate, formatMoney, formatTime } = useFormat();
  const { label: paymentMethodLabel } = usePaymentMethods();
  const entriesLabel = (count) => t("entries", { count });
  const { activeTenant } = useActiveTenant();
  const isAdmin = activeTenant?.role === "admin";

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [passes, setPasses] = useState([]);
  const [passTypes, setPassTypes] = useState([]);
  const [classes, setClasses] = useState([]);
  const [locations, setLocations] = useState([]);
  const [today, setToday] = useState(() => moment().format("YYYY-MM-DD"));

  // Dialog state: `true` opens a "new" form, an object opens it for edit.
  const [passForm, setPassForm] = useState(null);
  const [entryForm, setEntryForm] = useState(null);
  const [passToDelete, setPassToDelete] = useState(null);
  const [entryToUndo, setEntryToUndo] = useState(null);

  useEffect(() => {
    const init = async () => {
      const [timezone, types, classList, locationList] = await Promise.all([
        getTimezone(),
        getPassTypes(),
        getAllClasses(),
        getAllLocations(),
      ]);
      setToday(getTodayInTimezone(timezone));
      setPassTypes(types ?? []);
      setClasses(classList ?? []);
      setLocations(locationList ?? []);
      await loadPasses();
      setLoading(false);
    };
    init();
  }, [studentId]);

  const loadPasses = async () => {
    const data = await getPassesByStudent(studentId);
    setLoadError(!data);
    if (data) setPasses(data);
  };

  const notify = (text, severity = "success") => onChange?.({ text, severity });

  const handleSaved = async (text) => {
    setPassForm(null);
    setEntryForm(null);
    await loadPasses();
    notify(text);
  };

  const handleUndo = async () => {
    if (await deletePunch(entryToUndo.id)) {
      await loadPasses();
      notify(t("flash.entryRemoved"));
    } else {
      notify(t("flash.entryRemoveFailed"), "error");
    }
  };

  const handleDeletePass = async () => {
    if (await deletePass(passToDelete.id)) {
      await loadPasses();
      notify(t("flash.passDeleted"));
    } else {
      notify(t("flash.passDeleteFailed"), "error");
    }
  };

  if (loading) return <Loading variant="table" />;

  const current = nextPassToUse(passes, today);
  const activePasses = passes.filter((p) => passStatus(p, today) === "active");
  const totalRemaining = activePasses.reduce((sum, p) => sum + entriesRemaining(p), 0);
  // Passes waiting their turn, in the order they'll be used (oldest first;
  // `passes` comes newest first).
  const queued = activePasses.filter((p) => p.id !== current?.id).reverse();
  const entries = passes
    .flatMap((pass) => (pass.entries ?? []).map((entry) => ({ ...entry, pass })))
    .sort((a, b) => b.used_at.localeCompare(a.used_at));

  // Most recently expired pass that still had entries, to offer an extension.
  const extendable = !current
    ? passes.find((p) => passStatus(p, today) === "expired")
    : null;
  const latest = passes[0];

  const renderStatusAlert = () => {
    if (passes.length === 0) return null;
    if (!current) {
      return (
        <Alert severity="warning">
          <p className="font-medium">
            {extendable
              ? t("alert.expired", {
                  date: formatDate(extendable.expires_on),
                  entries: entriesLabel(entriesRemaining(extendable)),
                })
              : t("alert.usedUp", { name: latest.name })}
          </p>
          <p>{extendable ? t("alert.blockedOrExtend") : t("alert.blocked")}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" onClick={() => setPassForm(true)}>
              {t("sellNewPass")}
            </Button>
            {extendable && (
              <Button size="sm" variant="outline" onClick={() => setPassForm(extendable)}>
                {t("extendExpiry")}
              </Button>
            )}
          </div>
        </Alert>
      );
    }
    if (totalRemaining === 1) {
      return (
        <Alert severity="warning">
          <p>{t("alert.oneLeft")}</p>
          <Button size="sm" variant="outline" className="mt-2" onClick={() => setPassForm(true)}>
            {t("sellNewPass")}
          </Button>
        </Alert>
      );
    }
    if (current.expires_on && queued.length === 0) {
      const days = daysUntil(current.expires_on, today);
      if (days <= EXPIRY_WARNING_DAYS) {
        return (
          <Alert severity="warning">
            <p>
              {t("alert.expiresSoon", {
                days,
                entries: entriesLabel(entriesRemaining(current)),
              })}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => setPassForm(true)}>
                {t("sellNewPass")}
              </Button>
              <Button size="sm" variant="outline" onClick={() => setPassForm(current)}>
                {t("extendExpiry")}
              </Button>
            </div>
          </Alert>
        );
      }
    }
    return null;
  };

  const statusAlert = renderStatusAlert();

  return (
    <div className="rounded-lg border border-brand-dark/10 bg-white p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold text-brand-dark">{t("title")}</h2>
        {passes.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setPassForm(true)}>
              {t("sellPass")}
            </Button>
            <Button onClick={() => setEntryForm(true)} disabled={!current}>
              {t("recordEntry")}
            </Button>
          </div>
        )}
      </div>

      {loadError && (
        <Alert severity="error" className="mt-4">
          {t("loadError")}
        </Alert>
      )}

      {!loadError && passes.length === 0 && (
        <EmptyState
          className="mt-4"
          icon={Ticket}
          title={t("empty.title")}
          description={t("empty.description", { name: studentName ?? t("empty.thisStudent") })}
          action={<Button onClick={() => setPassForm(true)}>{t("sellPass")}</Button>}
        />
      )}

      {current && (
        <div className="mt-4">
          <p className="text-4xl font-bold tabular-nums text-brand-dark">
            {totalRemaining}
            <span className="ml-2 text-base font-normal text-brand-dark/60">
              {t("entriesLeft", { count: totalRemaining })}
            </span>
          </p>
          <p className="mt-1 text-sm text-brand-dark/70">
            {t.rich(current.expires_on ? "nextEntry" : "nextEntryNoExpiry", {
              name: current.name,
              used: entriesUsed(current),
              total: current.total_entries,
              date: current.expires_on ? formatDate(current.expires_on) : "",
              strong: (chunks) => <span className="font-medium text-brand-dark">{chunks}</span>,
            })}
          </p>
          <div
            className="mt-2 h-2 overflow-hidden rounded-full bg-brand-dark/10"
            role="progressbar"
            aria-label={t("usedLabel", { name: current.name })}
            aria-valuemin={0}
            aria-valuemax={current.total_entries}
            aria-valuenow={entriesUsed(current)}
          >
            <div
              className="h-full rounded-full bg-brand-vermilion-deep"
              style={{ width: `${(entriesUsed(current) / current.total_entries) * 100}%` }}
            />
          </div>
          {queued.length > 0 && (
            <p className="mt-2 text-sm text-brand-dark/70">
              {t("upNext", {
                name: current.name,
                passes: queued
                  .map((p) => `${p.name} (${entriesLabel(entriesRemaining(p))})`)
                  .join(t("thenSeparator")),
              })}
            </p>
          )}
        </div>
      )}

      {statusAlert && <div className="mt-4">{statusAlert}</div>}

      {passes.length > 0 && (
        <>
          <h3 className="mb-2 mt-6 text-sm font-semibold text-brand-dark">{t("history")}</h3>
          {entries.length === 0 ? (
            <p className="text-sm text-brand-dark/60">{t("noEntries")}</p>
          ) : (
            <div className="rounded-lg border border-brand-dark/10 p-2">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("columns.date")}</TableHead>
                    <TableHead>{t("columns.class")}</TableHead>
                    <TableHead>{t("columns.pass")}</TableHead>
                    <TableHead>{t("columns.recordedBy")}</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {entries.map((entry) => (
                    <TableRow key={entry.id}>
                      <TableCell className="whitespace-nowrap">
                        {formatDate(entry.used_at)}
                        <span className="block text-xs text-brand-dark/60">
                          {formatTime(moment(entry.used_at).format("HH:mm"))}
                        </span>
                        {isUpcomingEntry(entry) && (
                          <Chip label={t("booked")} tone="neutral" className="mt-1 px-2 py-0.5" />
                        )}
                      </TableCell>
                      <TableCell>
                        {entry.class ? classLabel(entry.class) : "—"}
                        {entry.location && (
                          <span className="block text-xs text-brand-dark/60">
                            {entry.location.name}
                          </span>
                        )}
                        {entry.notes && (
                          <span className="block text-xs text-brand-dark/60">{entry.notes}</span>
                        )}
                      </TableCell>
                      <TableCell>{entry.pass.name}</TableCell>
                      <TableCell>{entry.recorder?.full_name ?? "—"}</TableCell>
                      <TableCell className="whitespace-nowrap text-right">
                        {/* A booking's entry belongs to that class and date. */}
                        {!entry.booking && (
                          <IconButton
                            aria-label={t("correctEntry")}
                            onClick={() => setEntryForm(entry)}
                          >
                            <Pencil className="h-4 w-4" />
                          </IconButton>
                        )}
                        <IconButton
                          aria-label={t("undoEntry")}
                          onClick={() => setEntryToUndo(entry)}
                        >
                          <Undo2 className="h-4 w-4" />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          <h3 className="mb-2 mt-6 text-sm font-semibold text-brand-dark">{t("passes")}</h3>
          <div className="rounded-lg border border-brand-dark/10 p-2">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("columns.pass")}</TableHead>
                  <TableHead>{t("columns.used")}</TableHead>
                  <TableHead>{t("columns.expires")}</TableHead>
                  <TableHead>{t("columns.paid")}</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {passes.map((pass) => {
                  const status = passStatus(pass, today);
                  return (
                    <TableRow key={pass.id}>
                      <TableCell>
                        <span className="font-medium">{pass.name}</span>
                        <Chip label={t(`status.${status}`)} tone={STATUS_TONE[status]} className="ml-2" />
                        <span className="block text-xs text-brand-dark/60">
                          {t("bought", { date: formatDate(pass.purchased_on) })}
                        </span>
                      </TableCell>
                      <TableCell>
                        {entriesUsed(pass)} / {pass.total_entries}
                      </TableCell>
                      <TableCell>{pass.expires_on ? formatDate(pass.expires_on) : t("never")}</TableCell>
                      <TableCell>
                        {formatMoney(pass.price)}
                        {pass.payment_method && (
                          <span className="block text-xs text-brand-dark/60">
                            {paymentMethodLabel(pass.payment_method)}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right">
                        <IconButton
                          aria-label={t("editNamed", { name: pass.name })}
                          onClick={() => setPassForm(pass)}
                        >
                          <Pencil className="h-4 w-4" />
                        </IconButton>
                        {isAdmin && (
                          <IconButton
                            aria-label={t("deleteNamed", { name: pass.name })}
                            onClick={() => setPassToDelete(pass)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </IconButton>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </>
      )}

      <PunchPassForm
        open={!!passForm}
        onOpenChange={(open) => !open && setPassForm(null)}
        studentId={studentId}
        pass={passForm === true ? null : passForm}
        passTypes={passTypes}
        onSaved={handleSaved}
      />
      <PunchEntryForm
        open={!!entryForm}
        onOpenChange={(open) => !open && setEntryForm(null)}
        studentId={studentId}
        entry={entryForm === true ? null : entryForm}
        classes={classes}
        locations={locations}
        description={
          entryForm === true && current
            ? t("recordDescription", { entries: entriesLabel(totalRemaining), name: current.name })
            : null
        }
        onSaved={handleSaved}
      />
      <ConfirmDialog
        open={!!entryToUndo}
        onOpenChange={(open) => !open && setEntryToUndo(null)}
        title={t("undoDialog.title")}
        description={
          entryToUndo &&
          t(entryToUndo.booking ? "undoDialog.bookedDescription" : "undoDialog.description", {
            date: formatDate(entryToUndo.used_at),
            name: entryToUndo.pass.name,
          })
        }
        confirmLabel={t("undoEntry")}
        danger
        onConfirm={handleUndo}
      />
      <ConfirmDialog
        open={!!passToDelete}
        onOpenChange={(open) => !open && setPassToDelete(null)}
        title={t("deleteDialog.title")}
        description={
          passToDelete &&
          t("deleteDialog.description", {
            name: passToDelete.name,
            entries: entriesLabel(entriesUsed(passToDelete)),
            price: formatMoney(passToDelete.price),
          })
        }
        confirmLabel={t("deleteDialog.confirm")}
        danger
        onConfirm={handleDeletePass}
      />
    </div>
  );
}

export default PunchPassesByStudent;
