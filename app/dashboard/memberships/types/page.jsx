"use client";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { BadgeCheck, Pencil, Trash2 } from "lucide-react";
import {
  deleteMembershipType,
  getMembershipTypes,
  saveMembershipType,
} from "@/api/membership/membership";
import Loading from "@/app/components/Loading";
import MembershipTabs from "@/app/components/membership/MembershipTabs";
import { Button } from "@/app/components/ui/Button";
import { Checkbox } from "@/app/components/ui/Checkbox";
import { Chip } from "@/app/components/ui/Chip";
import { ConfirmDialog } from "@/app/components/ui/ConfirmDialog";
import { Dialog, DialogActions, DialogContent, DialogTitle } from "@/app/components/ui/Dialog";
import { EmptyState } from "@/app/components/ui/EmptyState";
import { IconButton } from "@/app/components/ui/IconButton";
import { PageHeader } from "@/app/components/ui/PageHeader";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/app/components/ui/Table";
import TextInput from "@/app/components/ui/TextInput";
import { Toast } from "@/app/components/ui/Toast";
import { useFormat } from "@/app/components/utils/useFormat";

const EMPTY_TYPE = { name: "", description: "", monthly_price: "", yearly_price: "", is_active: true };

const priceOrNull = (value) => (value === "" || value == null ? null : Number(value));

function MembershipTypeDialog({ type, onOpenChange, onSaved }) {
  const t = useTranslations("memberships.types");
  const tc = useTranslations("common");
  const {
    control,
    handleSubmit,
    reset,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: EMPTY_TYPE });
  const [error, setError] = useState("");

  useEffect(() => {
    if (!type) return;
    reset({
      ...EMPTY_TYPE,
      ...type,
      description: type.description ?? "",
      monthly_price: type.monthly_price ?? "",
      yearly_price: type.yearly_price ?? "",
    });
    setError("");
  }, [type, reset]);

  const onSubmit = async (data) => {
    const ok = await saveMembershipType({
      id: type?.id,
      name: data.name.trim(),
      description: data.description.trim() || null,
      monthly_price: priceOrNull(data.monthly_price),
      yearly_price: priceOrNull(data.yearly_price),
      is_active: data.is_active,
    });
    if (ok) onSaved(type?.id ? t("flash.updated") : t("flash.added"));
    else setError(t("flash.saveFailed"));
  };

  const priceRules = {
    validate: (value) => {
      if (value !== "" && value != null && !(Number(value) > 0)) return t("priceInvalid");
      const { monthly_price, yearly_price } = getValues();
      return priceOrNull(monthly_price) !== null || priceOrNull(yearly_price) !== null || t("priceNeeded");
    },
  };

  return (
    <Dialog open={!!type} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>{type?.id ? t("edit") : t("new")}</DialogTitle>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <TextInput
            property="name"
            label={t("name")}
            placeholder={t("namePlaceholder")}
            errors={errors}
            control={control}
            required={t("nameRequired")}
            rules={{ validate: (value) => !!value.trim() || t("nameRequired") }}
          />
          <TextInput
            property="description"
            label={t("description")}
            placeholder={t("descriptionPlaceholder")}
            rows={2}
            errors={errors}
            control={control}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextInput
              property="monthly_price"
              label={t("monthlyPrice")}
              type="number"
              step="0.01"
              min="0"
              prefix="$"
              errors={errors}
              control={control}
              rules={priceRules}
            />
            <TextInput
              property="yearly_price"
              label={t("yearlyPrice")}
              type="number"
              step="0.01"
              min="0"
              prefix="$"
              errors={errors}
              control={control}
              rules={priceRules}
            />
          </div>
          <p className="text-sm text-brand-dark/60">{t("priceHint")}</p>
          <Checkbox property="is_active" label={t("offer")} control={control} />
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

// Memberships → Types: what the studio offers. Admins only.
export default function MembershipTypesPage() {
  const t = useTranslations("memberships.types");
  const tMemberships = useTranslations("memberships");
  const { formatMoney } = useFormat();
  const [loading, setLoading] = useState(true);
  const [types, setTypes] = useState([]);
  const [editing, setEditing] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const [alert, setAlert] = useState({ text: "", severity: "" });

  const load = async () => {
    const rows = await getMembershipTypes();
    if (rows) setTypes(rows);
    else setAlert({ text: t("flash.loadFailed"), severity: "error" });
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSaved = (text) => {
    setEditing(null);
    setAlert({ text, severity: "success" });
    load();
  };

  const handleDelete = async () => {
    const ok = await deleteMembershipType(toDelete.id);
    setAlert({
      text: ok ? t("flash.deleted") : t("flash.deleteFailed"),
      severity: ok ? "success" : "error",
    });
    if (ok) load();
  };

  if (loading) return <Loading variant="form-page" />;

  const addButton = (
    <Button className="shrink-0" onClick={() => setEditing({ ...EMPTY_TYPE })}>
      {t("add")}
    </Button>
  );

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
      <PageHeader title={tMemberships("title")} />
      <MembershipTabs />
      <div className="mx-auto max-w-3xl px-4 pb-8">
        <div className="my-6 rounded-lg border border-brand-dark/10 bg-white p-6 md:my-10 md:p-8">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="mb-1 text-lg font-semibold text-brand-dark">{t("title")}</h2>
              <p className="text-sm text-brand-dark/60">{t("body")}</p>
            </div>
            {types.length > 0 && addButton}
          </div>

          {types.length === 0 ? (
            <EmptyState
              icon={BadgeCheck}
              title={t("empty.title")}
              description={t("empty.description")}
              action={addButton}
            />
          ) : (
            <div className="rounded-lg border border-brand-dark/10 p-2">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("name")}</TableHead>
                    <TableHead>{t("month")}</TableHead>
                    <TableHead>{t("year")}</TableHead>
                    <TableHead>
                      <span className="sr-only">{t("actions")}</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {types.map((type) => (
                    <TableRow key={type.id}>
                      <TableCell>
                        <span className="font-medium">{type.name}</span>
                        {!type.is_active && <Chip label={t("hidden")} tone="neutral" className="ml-2" />}
                        {type.description && (
                          <span className="block text-xs text-brand-dark/60">{type.description}</span>
                        )}
                      </TableCell>
                      <TableCell>{type.monthly_price ? formatMoney(type.monthly_price) : "—"}</TableCell>
                      <TableCell>{type.yearly_price ? formatMoney(type.yearly_price) : "—"}</TableCell>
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

      <MembershipTypeDialog
        type={editing}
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
