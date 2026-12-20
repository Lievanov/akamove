"use client";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { X } from "lucide-react";
import { getInvites, createInvite, revokeInvite } from "@/api/tenant/invite";
import { useActiveTenant } from "@/app/context/TenantContext";
import Loading from "@/app/components/Loading";
import { Toast } from "@/app/components/ui/Toast";
import { PageHeader } from "@/app/components/ui/PageHeader";
import { ConfirmDialog } from "@/app/components/ui/ConfirmDialog";
import { Button } from "@/app/components/ui/Button";
import { IconButton } from "@/app/components/ui/IconButton";
import { Chip } from "@/app/components/ui/Chip";
import { Alert } from "@/app/components/ui/Alert";
import Link from "next/link";
import TextInput from "@/app/components/ui/TextInput";
import { Select } from "@/app/components/ui/Select";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/app/components/ui/Table";

// Labels: roles.<value>.
const ROLES = ["staff", "admin"];

const STATUS_TONE = {
  pending: "warning",
  accepted: "success",
  revoked: "neutral",
};

function Team() {
  const t = useTranslations("settings.team");
  const tSettings = useTranslations("settings");
  const tRoles = useTranslations("roles");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [invites, setInvites] = useState([]);
  const [alert, setAlert] = useState({ text: "", severity: "" });
  const [inviteToRevoke, setInviteToRevoke] = useState(null);
  const { activeTenant } = useActiveTenant();

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({ defaultValues: { role: "staff" } });

  useEffect(() => {
    loadInvites();
  }, []);

  const loadInvites = async () => {
    setInvites(await getInvites(activeTenant?.id));
    setLoading(false);
  };

  const onSubmit = async (data) => {
    setSubmitting(true);
    const success = await createInvite(activeTenant?.id, data.email, data.role);
    setSubmitting(false);

    if (!success) {
      setAlert({
        text: t("inviteFailed"),
        severity: "error",
      });
      return;
    }

    setAlert({
      text: t("invited", { email: data.email }),
      severity: "success",
    });
    reset({ email: "", role: "staff" });
    loadInvites();
  };

  const handleRevoke = async () => {
    const success = await revokeInvite(inviteToRevoke.id);
    if (success) {
      setAlert({ text: t("revoked", { email: inviteToRevoke.email }), severity: "success" });
      loadInvites();
    } else {
      setAlert({ text: t("revokeFailed"), severity: "error" });
    }
  };

  const header = (
    <PageHeader
      title={t("title")}
      breadcrumbs={[{ label: tSettings("title"), href: "/dashboard/settings" }]}
    />
  );

  if (loading)
    return (
      <>
        {header}
        <div className="px-4 py-6">
          <Loading variant="form" />
        </div>
      </>
    );

  return (
    <>
      {alert.text && (
        <Toast
          text={alert.text}
          severity={alert.severity}
          duration={6000}
          onExited={() => setAlert({ text: "", severity: "" })}
        />
      )}
      {header}
      <div className="mx-auto max-w-3xl px-4 pb-8">
        <div className="my-6 rounded-lg border border-brand-dark/10 bg-white p-6 md:p-8">
          <h2 className="text-xl font-semibold text-brand-dark">
            {t("inviteTitle")}
          </h2>
          <p className="mt-1 text-sm text-brand-dark/60">{t("inviteBody")}</p>
          {activeTenant?.plan === "starter" && (
            <Alert severity="warning" className="mt-4">
              {t("starterWarning")}{" "}
              <Link
                href="/dashboard/settings/membership"
                className="font-semibold underline"
              >
                {tSettings("seePlans")}
              </Link>
            </Alert>
          )}
          <form onSubmit={handleSubmit(onSubmit)} className="mt-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
              <TextInput
                property="email"
                label={t("email")}
                errors={errors}
                control={control}
                required={t("emailRequired")}
                placeholder={t("emailPlaceholder")}
              />
              <div className="w-full sm:w-40">
                <Select
                  property="role"
                  label={t("role")}
                  errors={errors}
                  control={control}
                  required={t("roleRequired")}
                  options={ROLES.map((value) => ({ value, label: tRoles(value) }))}
                />
              </div>
              <Button type="submit" disabled={submitting}>
                {submitting ? t("inviting") : t("invite")}
              </Button>
            </div>
          </form>

          <hr className="my-6 border-brand-dark/10" />

          <h2 className="mb-3 text-lg font-semibold text-brand-dark">
            {t("invites")}
          </h2>
          {invites.length === 0 ? (
            <p className="text-sm text-brand-dark/60">
              {t("noInvites")}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("email")}</TableHead>
                  <TableHead>{t("role")}</TableHead>
                  <TableHead>{t("status")}</TableHead>
                  <TableHead>
                    <span className="sr-only">{t("actions")}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invites.map((invite) => (
                  <TableRow key={invite.id}>
                    <TableCell>{invite.email}</TableCell>
                    <TableCell>{tRoles.has(invite.role) ? tRoles(invite.role) : invite.role}</TableCell>
                    <TableCell>
                      <Chip
                        label={t.has(`statuses.${invite.status}`) ? t(`statuses.${invite.status}`) : invite.status}
                        tone={STATUS_TONE[invite.status]}
                      />
                    </TableCell>
                    <TableCell className="text-right">
                      {invite.status === "pending" && (
                        <IconButton
                          aria-label={t("revokeFor", { email: invite.email })}
                          onClick={() => setInviteToRevoke(invite)}
                        >
                          <X className="h-4 w-4" />
                        </IconButton>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      </div>
      <ConfirmDialog
        open={!!inviteToRevoke}
        onOpenChange={(open) => !open && setInviteToRevoke(null)}
        title={t("revokeDialog.title")}
        description={inviteToRevoke && t("revokeDialog.body", { email: inviteToRevoke.email })}
        confirmLabel={t("revokeDialog.confirm")}
        danger
        onConfirm={handleRevoke}
      />
    </>
  );
}

export default Team;
