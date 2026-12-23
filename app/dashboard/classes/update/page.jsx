"use client";
import { useTranslations } from "next-intl";
import { useState, useEffect } from "react";
import { Toast } from "@/app/components/ui/Toast";
import Loading from "@/app/components/Loading";
import { getClassTypeList } from "@/api/class/class_type";
import ClassByType from "@/app/components/form/ClassByType";
import { PageHeader } from "@/app/components/ui/PageHeader";
import { Button } from "@/app/components/ui/Button";
import { Select } from "@/app/components/ui/Select";
import ClassTypeForm from "@/app/components/form/ClassTypeForm";
import { removeClass, updateAllClassesByClassType } from "@/api/class/class";
import { Alert } from "@/app/components/ui/Alert";
import { useOnboarding, usePageTour } from "@/app/context/OnboardingContext";
import { TOURS } from "@/app/components/onboarding/tours";

function UpdateClass() {
  const t = useTranslations("classes.editor");
  const tClasses = useTranslations("classes");
  const tc = useTranslations("common");
  const [loading, setLoading] = useState(true);
  // null until the levels list is changed — nothing to save before then.
  const [classList, setClassList] = useState(null);
  // Saved levels the user removed; deleted from the database on Save.
  const [removedIds, setRemovedIds] = useState([]);
  const [saving, setSaving] = useState(false);
  // Bumped to remount ClassByType so it reloads the saved levels (after a
  // save, or to throw away unsaved edits).
  const [levelsVersion, setLevelsVersion] = useState(0);
  const [classTypeList, setClassTypeList] = useState([]);
  const [classType, setClassType] = useState("");
  const [alert, setAlert] = useState({ text: "", severity: "" });
  const refreshSetup = useOnboarding()?.refreshSetup;
  usePageTour(TOURS.classesUpdate, { ready: !loading });

  useEffect(() => {
    fetchClassTypeList();
  }, []);

  const fetchClassTypeList = async () => {
    try {
      const list = await getClassTypeList();
      setClassTypeList(list);
      setLoading(false);
    } catch (error) {
      console.error(error);
    }
  };

  const getClassListFromDnD = (classes, removed = []) => {
    setClassList(classes);
    setRemovedIds(removed);
  };

  const handleClassTypeChange = (value) => {
    setClassType(value);
    setClassList(null);
    setRemovedIds([]);
  };

  const onSubmit = async () => {
    if (!classList || saving) return;
    setSaving(true);
    const deleteResults = await Promise.all(removedIds.map(removeClass));
    const failedDeletes = removedIds.filter((_, i) => !deleteResults[i]);
    const withBookings = deleteResults.filter((result) => result === "has_bookings").length;
    const archived = deleteResults.filter((result) => result === "archived").length;
    const newClassList = classList.map((c, i) => {
      return { ...c, order: i + 1 };
    });
    const res =
      newClassList.length === 0 || (await updateAllClassesByClassType(newClassList));
    setSaving(false);
    if (res && failedDeletes.length === 0 && withBookings === 0) {
      setAlert({
        text: archived > 0 ? t("savedArchived", { count: archived }) : t("saved"),
        severity: "success",
      });
      setClassList(null);
      setRemovedIds([]);
      setLevelsVersion((v) => v + 1);
      refreshSetup?.();
    } else if (res) {
      // Reloading shows the ones that weren't removed back in the list.
      setRemovedIds([]);
      setClassList(null);
      setLevelsVersion((v) => v + 1);
      setAlert({
        text: withBookings
          ? t("savedHasBookings", { count: withBookings })
          : t("savedDeleteFailed", { count: failedDeletes.length }),
        severity: "error",
      });
    } else {
      setAlert({ text: t("saveFailed"), severity: "error" });
    }
  };

  const discardChanges = () => {
    setClassList(null);
    setRemovedIds([]);
    setLevelsVersion((v) => v + 1);
  };

  const saveNewClass = async (res) => {
    await fetchClassTypeList();
    if (res) {
      setAlert({ text: t("typeSaved"), severity: "success" });
    } else {
      setAlert({ text: t("typeSaveFailed"), severity: "error" });
    }
  };

  if (loading) return <Loading variant="form-page" />;

  return (
    <>
      <PageHeader
        title={t("title")}
        breadcrumbs={[{ label: tClasses("title"), href: "/dashboard/classes" }]}
      />
      <div className="mx-auto max-w-2xl px-4 pb-8">
        {alert.text && (
          <Toast
            text={alert.text}
            severity={alert.severity}
            duration={5000}
            onExited={() => setAlert({ text: "", severity: "" })}
          />
        )}
        <div className="my-6 rounded-lg border border-brand-dark/10 bg-white p-6 md:my-10 md:p-8">
          <p className="text-sm text-brand-dark/70">
            {t.rich("intro", { strong: (chunks) => <strong>{chunks}</strong> })}
          </p>
          {classType && (
            <div className="mt-4 flex justify-end">
              <Button onClick={() => onSubmit()} disabled={!classList || saving}>
                {saving ? tc("saving") : tc("save")}
              </Button>
            </div>
          )}
          {classList && (
            <Alert severity="warning" className="mt-4">
              {t("unsaved")}
              {removedIds.length > 0 && ` ${t("willDelete", { count: removedIds.length })}`}{" "}
              {t("clickSave")}
              <Button
                variant="ghost"
                size="sm"
                className="ml-2"
                onClick={discardChanges}
              >
                {t("discard")}
              </Button>
            </Alert>
          )}
          <div data-tour="class-type-create">
            <ClassTypeForm
              onSubmit={(res) => saveNewClass(res)}
              existingNames={classTypeList.map((item) => item.name)}
            />
          </div>
          <div className="mt-6" data-tour="class-type-select">
            <Select
              label={t("classType")}
              value={classType}
              onChange={handleClassTypeChange}
              placeholder={
                classTypeList.length
                  ? t("chooseType")
                  : t("createTypeFirst")
              }
              options={classTypeList.map((item) => ({
                value: item.id,
                label: item.name,
              }))}
            />
          </div>

          {classType && (
            <div className="mt-6" data-tour="class-levels">
              <p className="mb-2 text-sm text-brand-dark/60">
                {t("dragHint")}
              </p>
              <ClassByType
                key={`${classType}-${levelsVersion}`}
                classType={classType}
                getClassListFromDnD={getClassListFromDnD}
              />
            </div>
          )}
        </div>
      </div>
    </>
  );
}

export default UpdateClass;
