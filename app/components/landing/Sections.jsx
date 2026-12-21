"use client";
import { useState } from "react";
import { Check, ScanLine } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/app/components/ui/Button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/app/components/ui/Tabs";
import { useFormat } from "@/app/components/utils/useFormat";
import { cn } from "@/app/components/ui/utils/cn";
import { Phone, PassScreen, QrScreen } from "./Phone";
import StudioHero from "./StudioHero";

// The public landing page's sections (DESIGN.md, "Persuade"). Every
// screen shown is a real RitmoPass feature; names, prices and schedules
// in them are samples and say so.

const wrap = "mx-auto w-full max-w-6xl px-6 sm:px-10";
const h2 = "font-display text-[2.1rem] font-bold leading-[1.08] tracking-[-0.02em] text-brand-dark sm:text-5xl";
const lead = "mt-4 max-w-xl text-lg leading-relaxed text-brand-dark/70";

// 1. Opening: a full-bleed picture of a studio in miniature, with the
// name, the promise and the action set over its open corner.
export function Opening({ onStartFree }) {
  const t = useTranslations("landing");
  return (
    <section className="relative overflow-hidden bg-brand-green text-brand-bone">
      <div className="relative mx-auto max-w-7xl lg:min-h-[min(92svh,56rem)]">
        <div className="relative z-10 px-6 pt-12 sm:px-10 lg:max-w-[33rem] lg:pt-20">
          <h1 className="font-display text-[clamp(2.3rem,8.5vw,3.6rem)] font-bold leading-[1.02] tracking-[-0.025em] [text-wrap:balance]">
            {t.rich("opening.title", { nb: (chunks) => <span className="whitespace-nowrap">{chunks}</span> })}
          </h1>
          <p className="mt-5 max-w-md text-lg leading-relaxed text-brand-bone/85">{t("opening.body")}</p>
          <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
            <Button size="lg" onClick={onStartFree}>
              {t("startFree")}
            </Button>
            <p className="text-sm text-brand-bone/80">{t("opening.free")}</p>
          </div>
        </div>
        <StudioHero className="mt-4 pb-8 sm:-mt-2 lg:absolute lg:bottom-6 lg:right-[-7%] lg:mt-0 lg:w-[74%] lg:pb-0" />
      </div>
    </section>
  );
}

// 2. Result: the check-in, in the order it happens.
export function Flow() {
  const t = useTranslations("landing");
  const steps = [
    {
      key: "show",
      visual: (
        <Phone className="scale-[0.82] origin-top">
          <QrScreen t={t} />
        </Phone>
      ),
    },
    {
      key: "scan",
      visual: (
        <div className="w-full max-w-[17rem] rounded-2xl border border-brand-dark/10 bg-white p-5 shadow-sm">
          <p className="flex items-center gap-2 text-sm font-semibold text-brand-dark">
            <ScanLine className="h-4 w-4 text-brand-green" aria-hidden="true" />
            {t("flow.deskTitle")}
          </p>
          <p className="mt-4 text-xl font-bold text-brand-dark">{t("flow.deskWho")}</p>
          <p className="text-sm text-brand-dark/65">{t("flow.deskPass")}</p>
          <span className="mt-4 flex h-10 items-center justify-center rounded-md bg-brand-vermilion-deep text-sm font-medium text-white">
            {t("flow.deskConfirm")}
          </span>
        </div>
      ),
    },
    {
      key: "done",
      visual: (
        <div className="w-full max-w-[17rem] rounded-2xl bg-brand-green p-5 text-brand-bone">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <Check className="h-4 w-4" aria-hidden="true" strokeWidth={2.5} />
            {t("flow.deskWho")}
          </p>
          <p className="mt-3 text-3xl font-extrabold">{t("flow.deskLeft")}</p>
          <p className="mt-1 text-sm text-brand-bone/80">{t("flow.deskPass")}</p>
        </div>
      ),
    },
  ];
  return (
    <section id="how" className="bg-white py-24">
      <div className={wrap}>
        <h2 className={h2}>{t("flow.heading")}</h2>
        <p className={lead}>{t("flow.body")}</p>
        <ol className="mt-14 grid gap-12 md:grid-cols-3 md:gap-8">
          {steps.map(({ key, visual }) => (
            <li key={key} className="flex flex-col">
              <div className="flex h-[23rem] items-start justify-center border-b border-brand-dark/10 pb-6 md:items-center">
                {visual}
              </div>
              <h3 className="mt-6 text-xl font-bold text-brand-dark">{t(`flow.${key}.title`)}</h3>
              <p className="mt-2 max-w-xs leading-relaxed text-brand-dark/70">{t(`flow.${key}.body`)}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

// 3. Problem: the notebook and the list, matched at the same students.
const ROSTER = [
  { name: "Ana López", classKey: "salsa.a", paid: true, left: 6 },
  { name: "Carlos Méndez", classKey: "gym.a", paid: false, left: 0 },
  { name: "Sofía Rivas", classKey: "pilates.b", paid: true, left: 9 },
  { name: "José Hernández", classKey: "yoga.a", paid: true, left: 3 },
];

export function Compare() {
  const t = useTranslations("landing");
  return (
    <section className="bg-brand-bone py-24">
      <div className={wrap}>
        <h2 className={cn(h2, "max-w-3xl")}>{t("compare.heading")}</h2>
        <div className="mt-12 grid overflow-hidden rounded-3xl border border-brand-dark/10 md:grid-cols-[0.8fr_1.2fr]">
          <figure className="flex flex-col bg-[#FBF7F1] p-6 sm:p-8">
            <div aria-hidden="true" className="flex-1 space-y-5 pt-2">
              {ROSTER.map((row, i) => (
                <div key={row.name} className="flex items-end gap-3 border-b border-brand-green/25 pb-1">
                  <span className="font-[cursive] text-lg text-brand-dark/70" style={{ transform: `rotate(${i % 2 ? 1 : -1.2}deg)` }}>
                    {row.name.split(" ")[0]}
                  </span>
                  <span className="ml-auto text-brand-dark/40">{i % 2 ? "✓ ?" : "✓✓✓ ✗"}</span>
                </div>
              ))}
            </div>
            <figcaption className="mt-8 text-sm leading-relaxed text-brand-dark/70 md:text-right">
              {t("compare.before")}
            </figcaption>
          </figure>
          <figure className="flex flex-col border-t border-brand-dark/10 bg-white p-6 sm:p-8 md:border-l md:border-t-0">
            <div className="flex-1 overflow-x-auto">
              <table className="w-full min-w-[26rem] text-left text-sm">
                <thead>
                  <tr className="text-xs font-semibold text-brand-dark/55">
                    {["student", "class", "payment", "pass"].map((col) => (
                      <th key={col} className="pb-3 pr-3 font-semibold">{t(`compare.cols.${col}`)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {ROSTER.map((row) => (
                    <tr key={row.name} className="border-t border-brand-dark/8">
                      <td className="py-3 pr-3 font-semibold text-brand-dark">{row.name}</td>
                      <td className="py-3 pr-3 text-brand-dark/75">{t(`kinds.rows.${row.classKey}.name`)}</td>
                      <td className="py-3 pr-3">
                        <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", row.paid ? "bg-success-soft text-success" : "bg-warning-soft text-warning")}>
                          {row.paid ? t("compare.paid") : t("compare.pending")}
                        </span>
                      </td>
                      <td className="py-3 text-brand-dark/75">
                        {row.left ? t("compare.classesLeft", { count: row.left }) : t("compare.noPass")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <figcaption className="mt-8 text-sm leading-relaxed text-brand-dark/70">{t("compare.after")}</figcaption>
          </figure>
        </div>
      </div>
    </section>
  );
}

// 4. First edit: a sample pass sale the reader can change.
const PASSES = [
  { count: 8, price: 40 },
  { count: 12, price: 55 },
  { count: 20, price: 80 },
];
const METHODS = ["Cash", "Card", "Bank Transfer", "Wompi"];

function ChoiceGroup({ label, options, value, onChange }) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold text-brand-dark">{label}</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className="cursor-pointer rounded-full border border-brand-dark/15 bg-white px-4 py-2 text-sm font-medium text-brand-dark has-[:checked]:border-brand-green has-[:checked]:bg-brand-green has-[:checked]:text-brand-bone has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-vermilion"
          >
            <input
              type="radio"
              className="sr-only"
              name={label}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function SellDemo() {
  const t = useTranslations("landing");
  const tMethods = useTranslations("paymentMethods");
  const { formatMoney } = useFormat();
  const [count, setCount] = useState(12);
  const [method, setMethod] = useState("Cash");
  const [recorded, setRecorded] = useState(false);
  const pass = PASSES.find((p) => p.count === count);
  const change = (setter) => (value) => {
    setter(value);
    setRecorded(false);
  };
  const reset = () => {
    setCount(12);
    setMethod("Cash");
    setRecorded(false);
  };

  return (
    <section className="bg-white py-24">
      <div className={cn(wrap, "grid gap-12 lg:grid-cols-2 lg:items-start")}>
        <div>
          <h2 className={h2}>{t("sell.heading")}</h2>
          <p className={lead}>{t("sell.body")}</p>
          <div className="mt-10 space-y-6">
            <ChoiceGroup
              label={t("sell.passLabel")}
              value={count}
              onChange={change(setCount)}
              options={PASSES.map((p) => ({ value: p.count, label: t("sell.passOption", { count: p.count, price: formatMoney(p.price) }) }))}
            />
            <ChoiceGroup
              label={t("sell.methodLabel")}
              value={method}
              onChange={change(setMethod)}
              options={METHODS.map((m) => ({ value: m, label: tMethods(m) }))}
            />
          </div>
          <p className="mt-6 text-sm text-brand-dark/60">{t("sell.sampleNote")}</p>
        </div>

        <div className="rounded-3xl bg-brand-bone p-6 sm:p-8" aria-live="polite">
          <p className="text-lg font-bold text-brand-dark">{t("sell.student")}</p>
          <p className="mt-1 text-brand-dark/75">
            {t("sell.preview", { count: pass.count, price: formatMoney(pass.price), method: tMethods(method) })}
          </p>
          <div className="mt-6 rounded-2xl bg-white p-5">
            <p className="flex items-baseline gap-2">
              <span className="text-5xl font-extrabold text-brand-vermilion-deep">{pass.count}</span>
              <span className="text-brand-dark/65">{t("sell.unit")}</span>
            </p>
            <div className="mt-3 h-2 rounded bg-brand-vermilion-deep" />
          </div>
          {recorded ? (
            <p className="mt-6 flex items-start gap-2 font-medium text-success">
              <Check className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              {t("sell.recorded")}
            </p>
          ) : null}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button onClick={() => setRecorded(true)} disabled={recorded}>
              {t("sell.record")}
            </Button>
            <Button variant="ghost" onClick={reset}>
              {t("sell.reset")}
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

// 5. Precision: one punch, with the old balance kept in sight.
export function History() {
  const t = useTranslations("landing");
  return (
    <section className="bg-brand-bone py-24">
      <div className={cn(wrap, "grid gap-12 lg:grid-cols-[1fr_1.1fr] lg:items-center")}>
        <div>
          <h2 className={h2}>{t("history.heading")}</h2>
          <p className={lead}>{t("history.body")}</p>
        </div>
        <div className="rounded-3xl bg-white p-6 sm:p-8">
          <div className="flex items-end gap-6 border-b border-brand-dark/10 pb-6">
            <p>
              <span className="block text-xs font-semibold text-brand-dark/55">{t("history.before")}</span>
              <span className="text-2xl font-bold text-brand-dark/45 line-through decoration-2">{t("history.classes", { count: 7 })}</span>
            </p>
            <p>
              <span className="block text-xs font-semibold text-brand-dark/55">{t("history.now")}</span>
              <span className="text-4xl font-extrabold text-brand-vermilion-deep">{t("history.classes", { count: 6 })}</span>
            </p>
          </div>
          <ul className="divide-y divide-brand-dark/8">
            {["a", "b", "c"].map((key, i) => (
              <li key={key} className={cn("py-4 text-sm", i === 0 ? "font-semibold text-brand-dark" : "text-brand-dark/65")}>
                {t(`history.entries.${key}`)}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

// 6. Coverage: the same tools for every kind of studio.
const KINDS = ["gym", "pilates", "yoga", "dance", "salsa"];
const FEATURES = ["classes", "locations", "passes", "privateLessons", "events", "reports", "roles"];

export function Kinds() {
  const t = useTranslations("landing");
  return (
    <section className="bg-white py-24">
      <div className={wrap}>
        <h2 className={h2}>{t("kinds.heading")}</h2>
        <p className={lead}>{t("kinds.body")}</p>
        <div className="mt-12 grid gap-12 lg:grid-cols-[1.1fr_0.9fr]">
          <Tabs defaultValue="salsa" className="rounded-3xl bg-brand-bone p-5 sm:p-7">
            <p className="mb-3 text-sm font-semibold text-brand-dark/60">{t("kinds.sampleLabel")}</p>
            <TabsList className="border-brand-dark/15">
              {KINDS.map((kind) => (
                <TabsTrigger key={kind} value={kind} className="text-base">
                  {t(`kinds.tabs.${kind}`)}
                </TabsTrigger>
              ))}
            </TabsList>
            {KINDS.map((kind) => (
              <TabsContent key={kind} value={kind} className="px-0 pb-0 pt-5">
                <ul className="space-y-3">
                  {["a", "b", "c"].map((row) => (
                    <li key={row} className="flex flex-wrap items-baseline justify-between gap-2 rounded-2xl bg-white px-5 py-4">
                      <span className="text-lg font-bold text-brand-dark">{t(`kinds.rows.${kind}.${row}.name`)}</span>
                      <span className="text-sm text-brand-dark/65">{t(`kinds.rows.${kind}.${row}.when`)}</span>
                    </li>
                  ))}
                </ul>
              </TabsContent>
            ))}
          </Tabs>
          <dl className="space-y-5">
            {FEATURES.map((key) => (
              <div key={key}>
                <dt className="font-bold text-brand-dark">{t(`kinds.features.${key}.title`)}</dt>
                <dd className="mt-0.5 text-brand-dark/70">{t(`kinds.features.${key}.body`)}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}

// 7. Edge case: no classes left, and the smallest correction.
export function Edge() {
  const t = useTranslations("landing");
  const [sold, setSold] = useState(false);
  return (
    <section className="bg-brand-bone py-24">
      <div className={cn(wrap, "grid gap-12 lg:grid-cols-[1fr_auto_1fr] lg:items-center")}>
        <div>
          <h2 className={h2}>{t("edge.heading")}</h2>
          <p className={lead}>{t("edge.body")}</p>
        </div>
        <Phone className="mx-auto">
          {sold ? (
            <PassScreen t={t} remaining={10} />
          ) : (
            <>
              <p role="note" className="rounded-xl bg-danger-soft p-4 text-sm leading-snug text-danger">
                {t("edge.phone")}
              </p>
            </>
          )}
        </Phone>
        <div className="flex flex-col items-start gap-3" aria-live="polite">
          <Button variant="secondary" onClick={() => setSold(true)} disabled={sold}>
            {t("edge.sellNew")}
          </Button>
          {sold ? <p className="font-medium text-success">{t("edge.sold")}</p> : null}
        </div>
      </div>
    </section>
  );
}

// 8. Real surface: the public schedule, carried to both edges.
const PRICES = [10, 36, 64];

export function Schedule() {
  const t = useTranslations("landing");
  const { formatMoney } = useFormat();
  return (
    <section className="bg-brand-green py-24 text-brand-bone">
      <div className={wrap}>
        <h2 className="font-display text-[2.1rem] font-bold leading-[1.08] tracking-[-0.02em] sm:text-5xl">{t("schedule.heading")}</h2>
        <p className="mt-4 max-w-xl text-lg leading-relaxed text-brand-bone/85">{t("schedule.body")}</p>
      </div>
      <div className="mt-12 overflow-x-auto">
        <div className="mx-auto grid w-max min-w-full grid-flow-col gap-4 px-6 sm:px-10 lg:justify-center">
          <div className="w-72 rounded-3xl bg-brand-bone p-6 text-brand-dark">
            <p className="text-xs font-semibold text-brand-dark/60">{t("schedule.prices")}</p>
            {PRICES.map((price, i) => (
              <p key={price} className="mt-3 flex justify-between border-b border-brand-dark/10 pb-2">
                <span>{t("schedule.priceRow", { count: [1, 4, 8][i] })}</span>
                <span className="font-bold">{formatMoney(price)}</span>
              </p>
            ))}
          </div>
          {["mon", "wed"].map((day) => (
            <div key={day} className="w-80 rounded-3xl bg-brand-bone p-6 text-brand-dark">
              <p className="text-xs font-semibold text-brand-dark/60">{t(`schedule.days.${day}`)}</p>
              {["a", "b", "c"].map((row) => (
                <div key={row} className="mt-3 flex gap-4 border-b border-brand-dark/10 pb-3">
                  <span className="w-20 shrink-0 text-sm font-bold">{t(`schedule.rows.${row}.time`)}</span>
                  <span>
                    <span className="block font-semibold">{t(`schedule.rows.${row}.name`)}</span>
                    <span className="text-sm text-brand-dark/65">{t(`schedule.rows.${row}.meta`)}</span>
                  </span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
      <p className={cn(wrap, "mt-6 text-sm text-brand-bone/75")}>{t("schedule.sampleLabel")}</p>
    </section>
  );
}

// Closing: one action.
export function Closing({ onStartFree }) {
  const t = useTranslations("landing");
  return (
    <footer className="bg-brand-dark text-brand-bone">
      <div className={cn(wrap, "py-24")}>
        <h2 className="max-w-3xl font-display text-[2.4rem] font-bold leading-[1.05] tracking-[-0.025em] sm:text-6xl">
          {t("closing.title")}
        </h2>
        <p className="mt-5 text-lg text-brand-bone/80">{t("closing.body")}</p>
        <Button size="lg" className="mt-9" onClick={onStartFree}>
          {t("startFree")}
        </Button>
      </div>
      <div className={cn(wrap, "flex flex-wrap items-center justify-between gap-4 border-t border-brand-bone/15 py-6 text-sm text-brand-bone/70")}>
        <span>{t("closing.footer", { year: new Date().getFullYear() })}</span>
        <a href="/delete-account" className="underline-offset-4 hover:text-brand-bone hover:underline">
          {t("closing.deleteAccount")}
        </a>
      </div>
    </footer>
  );
}
