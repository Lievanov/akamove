"use client";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { FileText } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogActions,
} from "@/app/components/ui/Dialog";
import { Button } from "@/app/components/ui/Button";
import { Input } from "@/app/components/ui/Input";
import { IconButton } from "@/app/components/ui/IconButton";
import { Toast } from "@/app/components/ui/Toast";
import { createNote } from "@/api/notes/notes";
import { notifyNotesChanged } from "./notesEvents";

function GlobalNotes({ currentUser, open: controlledOpen, onClose: controlledOnClose }) {
  const t = useTranslations("notes.add");
  const tc = useTranslations("common");
  const controlled = controlledOpen !== undefined;
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlled ? controlledOpen : internalOpen;
  const [notes, setNotes] = useState("");
  const [showAlert, setShowAlert] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const MAX_CHARS = 500;

  useEffect(() => {
    setNotes("");
    setSaveError("");
  }, [open]);

  const handleClickOpen = () => {
    if (controlled) return;
    setInternalOpen(true);
  };

  const handleClose = () => {
    if (controlled) controlledOnClose?.();
    else setInternalOpen(false);
  };

  const handleSave = async () => {
    if (!notes.trim() || saving) return;
    setSaving(true);
    setSaveError("");
    try {
      const { error } = await createNote({
        note: notes.trim(),
        user_id: currentUser.id,
      });

      if (error) throw error;
      setShowAlert(true);
      notifyNotesChanged();
      handleClose();
    } catch (error) {
      console.error("Error saving note:", error);
      setSaveError(t("saveFailed"));
    } finally {
      setSaving(false);
    }
  };

  const handleNotesChange = (e) => {
    if (e.target.value.length <= MAX_CHARS) {
      setNotes(e.target.value);
    }
  };

  return (
    <>
      {!controlled && (
        <IconButton aria-label={t("button")} onClick={handleClickOpen}>
          <FileText className="h-5 w-5 text-brand-vermilion-deep" />
        </IconButton>
      )}
      <Dialog open={open} onOpenChange={(isOpen) => !isOpen && handleClose()}>
        <DialogContent className="max-w-2xl">
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
          <label htmlFor="global-note" className="sr-only">
            {t("label")}
          </label>
          <Input
            id="global-note"
            autoFocus
            rows={8}
            value={notes}
            onChange={handleNotesChange}
          />
          <p
            className={`mt-1 text-right text-xs ${
              notes.length === MAX_CHARS ? "text-danger" : "text-brand-dark/50"
            }`}
          >
            {t("characters", { count: notes.length, max: MAX_CHARS })}
          </p>
          {saveError && (
            <p className="mt-2 text-sm text-danger" role="alert">
              {saveError}
            </p>
          )}
          <DialogActions>
            <Button variant="ghost" onClick={handleClose}>
              {tc("cancel")}
            </Button>
            <Button onClick={handleSave} disabled={!notes.trim() || saving}>
              {saving ? tc("saving") : t("button")}
            </Button>
          </DialogActions>
        </DialogContent>
      </Dialog>
      {showAlert && (
        <Toast
          text={t("added")}
          severity="success"
          duration={4000}
          onExited={() => setShowAlert(false)}
        />
      )}
    </>
  );
}

export default GlobalNotes;
