"use client";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import Link from "next/link";
import { ArrowUp, ArrowDown, Trash2, Plus } from "lucide-react";
import Loading from "../Loading";
import moment from "moment";
import { BackButton } from "@/app/components/ui/BackButton";
import { Button } from "@/app/components/ui/Button";
import { IconButton } from "@/app/components/ui/IconButton";
import TextInput from "@/app/components/ui/TextInput";
import { DatePicker } from "@/app/components/ui/DatePicker";
import { Select } from "@/app/components/ui/Select";
import { Combobox } from "@/app/components/ui/Combobox";
import { Input } from "@/app/components/ui/Input";
import { Chip } from "@/app/components/ui/Chip";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/app/components/ui/Tabs";
import PriceListEditor from "@/app/components/ui/PriceListEditor";
import { Alert } from "@/app/components/ui/Alert";
import { usePageTour } from "@/app/context/OnboardingContext";
import { TOURS } from "@/app/components/onboarding/tours";
import { getAllLocations } from "@/api/location/location";
import { activeClasses, getAllClasses } from "@/api/class/class";
import {
  getDefaultPrices,
  DEFAULT_PERIOD_CLASSES,
  PERIOD_CLASSES_OPTIONS,
} from "@/api/settings/settings";

// Stored in English (day_of_week); only the labels are translated.
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const emptySlot = () => ({ day_of_week: "Monday", class_time: "18:00", class_id: "", capacity: "" });

const SectionHeader = ({ children }) => (
  <div className="mb-2">
    <p className="text-xs font-semibold uppercase tracking-wide text-brand-dark/50">
      {children}
    </p>
    <hr className="mt-1 border-brand-dark/10" />
  </div>
);

const InlineLink = ({ href, children }) => (
  <Link href={href} className="font-medium text-brand-vermilion-deep underline-offset-2 hover:underline">
    {children}
  </Link>
);

// The class a copied slot gets under each carry-over mode.
const carriedClassId = (sourceClassId, mode, nextClassMap) =>
  mode === "advance" ? nextClassMap[sourceClassId] ?? sourceClassId : sourceClassId;

// copiedFrom: name of the period `existingSchedule` was copied from, when
// a new period starts from the previous one's schedule. Copied slots keep
// their original class in `source_class_id` so the "keep same / advance"
// choice can be switched back and forth; editing a slot's class drops it.
const PeriodForm = ({
  onSubmit,
  period,
  existingSchedule = [],
  copiedFrom,
  nextClassMap = {},
  defaultClassesMode = DEFAULT_PERIOD_CLASSES,
}) => {
  const t = useTranslations("periods.form");
  const tc = useTranslations("common");
  const tModes = useTranslations("periodClassesModes");
  const tDays = useTranslations("weekdays");
  const dayOptions = DAYS.map((d) => ({ value: d, label: tDays(`one.${d}`) }));
  const [loading, setLoading] = useState(true);
  const [start_date, setStartDate] = useState(null);
  const [end_date, setEndDate] = useState(null);
  const [prices, setPrices] = useState([]);
  const [locations, setLocations] = useState([]);
  const [classes, setClasses] = useState([]);
  const [schedule, setSchedule] = useState({});
  const [activeTab, setActiveTab] = useState(0);
  const [classesMode, setClassesMode] = useState(defaultClassesMode);
  const isCopy = !period && !!copiedFrom && existingSchedule.length > 0;

  const { control, setValue, handleSubmit, formState: { errors, isSubmitting } } = useForm();
  usePageTour(TOURS.periodForm, { ready: !loading });

  useEffect(() => { init(); }, []);

  const init = async () => {
    const [locs, cls] = await Promise.all([getAllLocations(), getAllClasses()]);
    setLocations(locs ?? []);
    setClasses(cls ?? []);

    if (existingSchedule.length) {
      const grouped = {};
      existingSchedule.forEach((row) => {
        if (!grouped[row.location_id]) grouped[row.location_id] = [];
        grouped[row.location_id].push({
          day_of_week: row.day_of_week,
          class_time: row.class_time?.slice(0, 5) ?? "09:00",
          class_id: isCopy
            ? carriedClassId(row.class_id, classesMode, nextClassMap)
            : row.class_id,
          capacity: row.capacity ?? "",
          ...(isCopy && { source_class_id: row.class_id }),
        });
      });
      setSchedule(grouped);
    }

    if (period) {
      setValue("name", period.name);
      setStartDate(period.start_date ? moment(period.start_date).toDate() : null);
      setEndDate(period.end_date ? moment(period.end_date).toDate() : null);
      setPrices(period.prices ?? []);
    } else {
      // New period: pre-fill with the default pricing configured in Settings
      const defaultPrices = await getDefaultPrices();
      if (defaultPrices.length) setPrices(defaultPrices);
    }
    setLoading(false);
  };

  // schedule
  const addSlot = (locationId) =>
    setSchedule((prev) => ({ ...prev, [locationId]: [...(prev[locationId] ?? []), emptySlot()] }));
  const removeSlot = (locationId, idx) =>
    setSchedule((prev) => ({ ...prev, [locationId]: prev[locationId].filter((_, i) => i !== idx) }));
  const updateSlot = (locationId, idx, field, value) =>
    setSchedule((prev) => {
      const slots = [...(prev[locationId] ?? [])];
      slots[idx] = { ...slots[idx], [field]: value };
      if (field === "class_id") delete slots[idx].source_class_id;
      return { ...prev, [locationId]: slots };
    });
  const changeClassesMode = (mode) => {
    setClassesMode(mode);
    setSchedule((prev) =>
      Object.fromEntries(
        Object.entries(prev).map(([locationId, slots]) => [
          locationId,
          slots.map((slot) =>
            slot.source_class_id
              ? { ...slot, class_id: carriedClassId(slot.source_class_id, mode, nextClassMap) }
              : slot
          ),
        ])
      )
    );
  };
  const moveSlot = (locationId, idx, direction) =>
    setSchedule((prev) => {
      const slots = [...(prev[locationId] ?? [])];
      const target = idx + direction;
      if (target < 0 || target >= slots.length) return prev;
      [slots[idx], slots[target]] = [slots[target], slots[idx]];
      return { ...prev, [locationId]: slots };
    });

  const preSubmit = async (data) => {
    data.start_date = start_date ? moment(start_date).format("YYYY-MM-DD") : null;
    data.end_date = end_date ? moment(end_date).format("YYYY-MM-DD") : null;
    data.prices = prices.map(Number);
    data.schedule = Object.entries(schedule).flatMap(([locationId, slots]) =>
      slots
        .filter((s) => s.class_id)
        .map(({ source_class_id, capacity, ...s }, idx) => ({
          location_id: locationId,
          ...s,
          capacity: Number(capacity) || null,
          sort_order: idx,
        }))
    );
    await onSubmit(data);
  };

  if (loading) return <Loading variant="form" />;

  return (
    <div className="mx-auto max-w-3xl px-4 pb-8">
      <div className="my-6 overflow-hidden rounded-lg border border-brand-dark/10 bg-white md:my-10">
        <div className="border-b border-brand-dark/10 bg-white px-6 py-4">
          <p className="text-sm text-brand-dark/70">
            {period ? t("introEdit") : t("introNew")}
          </p>
        </div>

        <form onSubmit={handleSubmit(preSubmit)}>
          <div className="px-6 py-6">
            {isCopy && (
              <div className="mb-6">
                <fieldset className="mb-3">
                  <legend className="mb-2 text-sm font-medium text-brand-dark">
                    {t("classesFrom", { name: copiedFrom })}
                  </legend>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {PERIOD_CLASSES_OPTIONS.map((option) => (
                      <label
                        key={option.value}
                        className="flex cursor-pointer items-center gap-2 rounded-md border border-brand-dark/10 px-3 py-2 text-sm text-brand-dark has-[:checked]:border-brand-vermilion has-[:checked]:bg-brand-vermilion/5 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-vermilion"
                      >
                        <input
                          type="radio"
                          name="classes_mode"
                          value={option.value}
                          checked={classesMode === option.value}
                          onChange={() => changeClassesMode(option.value)}
                          className="accent-brand-vermilion focus:outline-none"
                        />
                        {tModes(option.value)}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <Alert severity="info">
                  {t.rich(classesMode === "advance" ? "copiedAdvance" : "copiedSame", {
                    name: copiedFrom,
                    strong: (chunks) => <strong>{chunks}</strong>,
                  })}{" "}
                  {t("copiedCheck")}
                </Alert>
              </div>
            )}

            <div className="mb-8" data-tour="period-details">
              <SectionHeader>{t("details")}</SectionHeader>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <TextInput
                  property="name"
                  label={t("name")}
                  errors={errors}
                  control={control}
                  required={t("nameRequired")}
                  placeholder={t("namePlaceholder")}
                />
                <DatePicker
                  label={t("startDate")}
                  value={start_date}
                  onChange={setStartDate}
                />
                <DatePicker
                  label={t("endDate")}
                  value={end_date}
                  onChange={setEndDate}
                />
              </div>
            </div>

            <div className="mb-8" data-tour="period-pricing">
              <SectionHeader>{t("pricing")}</SectionHeader>
              <p className="mb-3 text-sm text-brand-dark/60">
                {t("pricingHint")}
                {!period && ` ${t("pricingPrefilled")}`}
              </p>
              <PriceListEditor
                prices={prices}
                onChange={setPrices}
                emptyText={t("noPrices")}
              />
            </div>

            {locations.length === 0 ? (
              <div>
                <SectionHeader>{t("schedule")}</SectionHeader>
                <Alert severity="warning">
                  {t.rich("noLocations", {
                    link: (chunks) => (
                      <InlineLink href="/dashboard/locations/new">{chunks}</InlineLink>
                    ),
                  })}
                </Alert>
              </div>
            ) : (
              <div data-tour="period-schedule">
                <SectionHeader>{t("schedule")}</SectionHeader>
                <p className="mb-3 text-sm text-brand-dark/60">
                  {t("scheduleHint")}
                </p>
                {classes.some((c) => c.capacity != null && !c.archived_at) && (
                  <p className="mb-3 text-sm text-brand-dark/60">{t("capacityHint")}</p>
                )}
                {classes.length === 0 && (
                  <Alert severity="warning" className="mb-3">
                    {t.rich("noClasses", {
                      link: (chunks) => (
                        <InlineLink href="/dashboard/classes/update">{chunks}</InlineLink>
                      ),
                    })}
                  </Alert>
                )}
                <div className="rounded-lg border border-brand-dark/10 bg-white">
                  <Tabs
                    value={String(activeTab)}
                    onValueChange={(v) => setActiveTab(Number(v))}
                  >
                    <TabsList>
                      {locations.map((loc, i) => {
                        const count = (schedule[loc.id] ?? []).length;
                        return (
                          <TabsTrigger key={loc.id} value={String(i)}>
                            {loc.name}
                            {count > 0 && (
                              <Chip label={count} tone="accent" />
                            )}
                          </TabsTrigger>
                        );
                      })}
                    </TabsList>

                    {locations.map((loc, i) => (
                      <TabsContent key={loc.id} value={String(i)}>
                        {(schedule[loc.id] ?? []).length === 0 ? (
                          <div className="mb-2 rounded-lg border border-dashed border-brand-dark/20 py-8 text-center">
                            <p className="text-sm text-brand-dark/60">
                              {t.rich("emptyLocation", {
                                name: loc.name,
                                strong: (chunks) => <strong>{chunks}</strong>,
                              })}
                            </p>
                            <p className="text-xs text-brand-dark/40">
                              {t("emptyLocationHint")}
                            </p>
                          </div>
                        ) : (
                          <div className="mb-2 space-y-2">
                            <div
                              className="hidden items-center gap-2 px-3 text-xs font-semibold text-brand-dark/50 sm:flex"
                              aria-hidden="true"
                            >
                              <span className="w-36 shrink-0">{t("day")}</span>
                              <span className="w-28 shrink-0">{t("time")}</span>
                              <span className="flex-1">{t("class")}</span>
                              <span className="w-[6.75rem] shrink-0" />
                            </div>

                            {(schedule[loc.id] ?? []).map((slot, idx) => (
                              <div
                                key={idx}
                                className="grid grid-cols-2 gap-2 rounded-md border border-brand-dark/10 px-2 py-2 hover:border-brand-vermilion/40 sm:flex sm:flex-wrap sm:items-center"
                              >
                                <div className="sm:w-36 sm:shrink-0">
                                  <Select
                                    aria-label={t("day")}
                                    value={slot.day_of_week}
                                    onChange={(v) => updateSlot(loc.id, idx, "day_of_week", v)}
                                    options={dayOptions}
                                  />
                                </div>
                                <div className="sm:w-28 sm:shrink-0">
                                  <Input
                                    aria-label={t("time")}
                                    type="time"
                                    value={slot.class_time}
                                    onChange={(e) => updateSlot(loc.id, idx, "class_time", e.target.value)}
                                  />
                                </div>
                                <div className="col-span-2 min-w-0 sm:flex-1">
                                  <Combobox
                                    aria-label={t("class")}
                                    value={classes.find((c) => c.id === slot.class_id) ?? null}
                                    onChange={(option) =>
                                      updateSlot(loc.id, idx, "class_id", option?.id ?? "")
                                    }
                                    options={activeClasses(classes, [slot.class_id])}
                                    getOptionLabel={(o) => o?.label ?? ""}
                                    placeholder={t("searchClass")}
                                  />
                                </div>
                                <div className="col-span-2 flex justify-end sm:shrink-0">
                                  <IconButton
                                    aria-label={t("moveUp")}
                                    onClick={() => moveSlot(loc.id, idx, -1)}
                                    disabled={idx === 0}
                                  >
                                    <ArrowUp className="h-4 w-4" />
                                  </IconButton>
                                  <IconButton
                                    aria-label={t("moveDown")}
                                    onClick={() => moveSlot(loc.id, idx, 1)}
                                    disabled={idx === (schedule[loc.id] ?? []).length - 1}
                                  >
                                    <ArrowDown className="h-4 w-4" />
                                  </IconButton>
                                  <IconButton
                                    aria-label={t("removeSlot")}
                                    onClick={() => removeSlot(loc.id, idx)}
                                    className="text-danger hover:bg-danger-soft"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </IconButton>
                                </div>
                                {classes.find((c) => c.id === slot.class_id)?.capacity != null && (
                                  <label className="col-span-2 flex items-center gap-2 text-xs text-brand-dark/60 sm:basis-full">
                                    {t("capacity")}
                                    <Input
                                      type="number"
                                      min="1"
                                      step="1"
                                      className="w-20 py-1"
                                      value={slot.capacity}
                                      placeholder={String(classes.find((c) => c.id === slot.class_id).capacity)}
                                      onChange={(e) => updateSlot(loc.id, idx, "capacity", e.target.value)}
                                    />
                                  </label>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        <Button variant="outline" size="sm" onClick={() => addSlot(loc.id)}>
                          <Plus className="h-4 w-4" />
                          {t("addClass")}
                        </Button>
                      </TabsContent>
                    ))}
                  </Tabs>
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-brand-dark/10 bg-brand-dark/5 px-6 py-4">
            <BackButton routeTo="/dashboard/periods" />
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? tc("saving") : period ? t("update") : t("create")}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default PeriodForm;
