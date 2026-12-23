"use client";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { Pencil, Ticket, Trash2 } from "lucide-react";
import {
  getPassTypes,
  savePassType,
  deletePassType,
} from "@/api/punch_pass/punch_pass";
import Loading from "@/app/components/Loading";
import { PageHeader } from "@/app/components/ui/PageHeader";
import { Toast } from "@/app/components/ui/Toast";
import { Button } from "@/app/components/ui/Button";
import { IconButton } from "@/app/components/ui/IconButton";
import { Chip } from "@/app/components/ui/Chip";
import { EmptyState } from "@/app/components/ui/EmptyState";
import { ConfirmDialog } from "@/app/components/ui/ConfirmDialog";
import { Checkbox } from "@/app/components/ui/Checkbox";
import TextInput from "@/app/components/ui/TextInput";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogActions,
} from "@/app/components/ui/Dialog";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/app/components/ui/Table";
import { useFormat } from "@/app/components/utils/useFormat";
import PunchPassTabs from "@/app/components/PunchPassTabs";
import { useOnboarding } from "@/app/context/OnboardingContext";

const EMPTY_TYPE = {
  name: "",
  total_entries: "",
  price: "",
  validity_days: "",
  is_active: true,
};

function PassTypeDialog({ passType, onOpenChange, onSaved }) {
  const t = useTranslations("punchPasses.types");
  const tc = useTranslations("common");
  const {
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: EMPTY_TYPE });
  const [error, setError] = useState("");

  useEffect(() => {
    if (passType) {
      reset({
        ...EMPTY_TYPE,
        ...passType,
        validity_days: passType.validity_days ?? "",
      });
      setError("");
    }
  }, [passType]);

  const onSubmit = async (data) => {
    const ok = await savePassType({
      id: passType?.id,
      name: data.name,
      total_entries: Number(data.total_entries),
      price: Number(data.price),
      validity_days: data.validity_days ? Number(data.validity_days) : null,
      is_active: data.is_active,
    });
    if (ok) {
      onSaved(passType?.id ? t("flash.updated") : t("flash.added"));
    } else {
      setError(t("flash.saveFailed"));
    }
  };

  return (
    <Dialog open={!!passType} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>{passType?.id ? t("edit") : t("new")}</DialogTitle>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <TextInput
            property="name"
            label={t("name")}
            placeholder={t("namePlaceholder")}
            errors={errors}
            control={control}
            required={t("nameRequired")}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextInput
              property="total_entries"
              label={t("entries")}
              type="number"
              step="1"
              min="1"
              errors={errors}
              control={control}
              required={t("entriesRequired")}
              rules={{
                validate: (v) =>
                  (Number.isInteger(Number(v)) && Number(v) > 0) ||
                  t("entriesInvalid"),
              }}
            />
            <TextInput
              property="price"
              label={t("price")}
              type="number"
              step="0.01"
              min="0"
              prefix="$"
              errors={errors}
              control={control}
              required={t("priceRequired")}
              rules={{ validate: (v) => Number(v) >= 0 || t("priceNegative") }}
            />
          </div>
          <TextInput
            property="validity_days"
            label={t("validity")}
            placeholder={t("validityPlaceholder")}
            type="number"
            step="1"
            min="1"
            errors={errors}
            control={control}
            rules={{
              validate: (v) =>
                v === "" ||
                v === null ||
                (Number.isInteger(Number(v)) && Number(v) > 0) ||
                t("validityInvalid"),
            }}
          />
          <Checkbox
            property="is_active"
            label={t("offer")}
            control={control}
          />
          {error && <p className="text-sm text-danger">{error}</p>}
          <DialogActions>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              {tc("cancel")}
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? tc("saving") : tc("save")}
            </Button>
          </DialogActions>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// Punch passes → Pass types: the passes the studio offers. Admins only.
function PunchPassTypes() {
  const t = useTranslations("punchPasses.types");
  const tPasses = useTranslations("punchPasses");
  const refreshSetup = useOnboarding()?.refreshSetup;
  const { formatMoney } = useFormat();
  const [loading, setLoading] = useState(true);
  const [passTypes, setPassTypes] = useState([]);
  const [editing, setEditing] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const [alert, setAlert] = useState({ text: "", severity: "" });

  useEffect(() => {
    loadPassTypes();
  }, []);

  const loadPassTypes = async () => {
    const types = await getPassTypes();
    if (types) setPassTypes(types);
    else
      setAlert({
        text: t("flash.loadFailed"),
        severity: "error",
      });
    setLoading(false);
  };

  const handleSaved = (text) => {
    setEditing(null);
    setAlert({ text, severity: "success" });
    loadPassTypes();
    refreshSetup?.();
  };

  const handleDelete = async () => {
    if (await deletePassType(toDelete.id)) {
      setAlert({ text: t("flash.deleted"), severity: "success" });
      loadPassTypes();
    } else {
      setAlert({
        text: t("flash.deleteFailed"),
        severity: "error",
      });
    }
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
      <PageHeader title={tPasses("title")} />
      <PunchPassTabs />
      <div className="mx-auto max-w-3xl px-4 pb-8">
        <div className="my-6 rounded-lg border border-brand-dark/10 bg-white p-6 md:my-10 md:p-8">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="mb-1 text-lg font-semibold text-brand-dark">
                {t("title")}
              </h2>
              <p className="text-sm text-brand-dark/60">{t("body")}</p>
            </div>
            {passTypes.length > 0 && (
              <Button className="shrink-0" onClick={() => setEditing(EMPTY_TYPE)}>
                {t("add")}
              </Button>
            )}
          </div>

          {passTypes.length === 0 ? (
            <EmptyState
              icon={Ticket}
              title={t("empty.title")}
              description={t("empty.description")}
              action={<Button onClick={() => setEditing(EMPTY_TYPE)}>{t("add")}</Button>}
            />
          ) : (
            <div className="rounded-lg border border-brand-dark/10 p-2">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("name")}</TableHead>
                    <TableHead>{t("entries")}</TableHead>
                    <TableHead>{t("price")}</TableHead>
                    <TableHead>{t("validFor")}</TableHead>
                    <TableHead>
                      <span className="sr-only">{t("actions")}</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {passTypes.map((type) => (
                    <TableRow key={type.id}>
                      <TableCell>
                        <span className="font-medium">{type.name}</span>
                        {!type.is_active && (
                          <Chip label={t("hidden")} tone="neutral" className="ml-2" />
                        )}
                      </TableCell>
                      <TableCell>{type.total_entries}</TableCell>
                      <TableCell>{formatMoney(type.price)}</TableCell>
                      <TableCell>
                        {type.validity_days
                          ? t("days", { count: type.validity_days })
                          : t("noExpiry")}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right">
                        <IconButton
                          aria-label={t("editNamed", { name: type.name })}
                          onClick={() => setEditing(type)}
                        >
                          <Pencil className="h-4 w-4" />
                        </IconButton>
                        <IconButton
                          aria-label={t("deleteNamed", { name: type.name })}
                          onClick={() => setToDelete(type)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      </div>

      <PassTypeDialog
        passType={editing}
        onOpenChange={(open) => !open && setEditing(null)}
        onSaved={handleSaved}
      />
      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(open) => !open && setToDelete(null)}
        title={t("deleteDialog.title")}
        description={toDelete && t("deleteDialog.body", { name: toDelete.name })}
        confirmLabel={t("deleteDialog.confirm")}
        danger
        onConfirm={handleDelete}
      />
    </>
  );
}

export default PunchPassTypes;
