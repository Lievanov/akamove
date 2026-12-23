"use client";
import "./buy-pass.css";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Check, Loader2, Pause, Play, RotateCcw } from "lucide-react";
import { Button } from "@/app/components/ui/Button";
import { useFormat } from "@/app/components/utils/useFormat";
import { cn } from "@/app/components/ui/utils/cn";
import { Phone, PassScreen } from "./Phone";

// The student runs out of classes and buys a pass on their phone. It plays
// once when it comes into view, tapping through by itself; a tap from the
// visitor takes over from there. With reduced motion it waits to be asked.
//
// Paying in the app isn't built yet (backlog 007, phase 5), so the section
// carries a "coming soon" tag. Take the tag and `edge.today` out when it ships.

const STEPS = ["choose", "pay", "enter"];
const START = { stage: "empty", count: null, tap: null };
// What the demo does: wait, then change. `tap` shows a fingertip on a control.
const SCRIPT = [
  [1500, { tap: "main" }],
  [450, { stage: "choose", tap: null }],
  [1100, { tap: 12 }],
  [450, { count: 12, tap: null }],
  [1000, { tap: "main" }],
  [450, { stage: "paying", tap: null }],
];
const PAYING = 1300;

export default function BuyPass({ passes }) {
  const t = useTranslations("landing");
  const { formatMoney } = useFormat();
  const [{ stage, count, tap }, setState] = useState(START);
  const [cue, setCue] = useState(0); // the next line of SCRIPT
  const [playing, setPlaying] = useState(false);
  const phone = useRef(null);
  const control = useRef(null);
  const met = useRef(false); // already played, or the visitor took over

  const update = useCallback((change) => setState((state) => ({ ...state, ...change })), []);
  const pass = passes.find((p) => p.count === count);

  useEffect(() => {
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        seen.disconnect();
        if (met.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        met.current = true;
        setPlaying(true);
      },
      { threshold: 0.6 },
    );
    seen.observe(phone.current);
    return () => seen.disconnect();
  }, []);

  useEffect(() => {
    if (!playing || !SCRIPT[cue]) return undefined;
    const [wait, change] = SCRIPT[cue];
    const timer = setTimeout(() => {
      update(change);
      setCue(cue + 1);
    }, wait);
    return () => clearTimeout(timer);
  }, [playing, cue, update]);

  // The payment goes through by itself, whoever started it.
  useEffect(() => {
    if (stage !== "paying") return undefined;
    const timer = setTimeout(() => {
      // the button that was pressed is about to go: keep the keyboard nearby
      if (phone.current?.contains(document.activeElement)) control.current?.focus();
      update({ stage: "done" });
      setPlaying(false);
    }, PAYING);
    return () => clearTimeout(timer);
  }, [stage, update]);

  const takeOver = (change) => {
    met.current = true;
    setPlaying(false);
    setCue(SCRIPT.length);
    update({ ...change, tap: null });
  };
  const play = () => {
    met.current = true;
    if (playing) return setPlaying(false);
    if (!SCRIPT[cue] || stage === "done") {
      setState(START);
      setCue(0);
    }
    return setPlaying(true);
  };

  const main = {
    empty: { label: t("edge.buy"), onClick: () => takeOver({ stage: "choose" }) },
    choose: {
      label: pass ? t("edge.pay", { price: formatMoney(pass.price) }) : t("edge.pick"),
      onClick: () => takeOver({ stage: "paying" }),
      off: !pass,
    },
    paying: { label: t("edge.paying"), off: true },
  }[stage];
  const reached = { empty: 0, choose: pass ? 1 : 0, paying: 1, done: 3 }[stage];
  const started = stage !== "empty";
  const [Icon, action] = playing
    ? [Pause, "pause"]
    : stage === "done"
      ? [RotateCcw, "again"]
      : [Play, "play"];

  return (
    <>
      <div ref={phone} className="mx-auto">
        <Phone>
          {stage === "done" ? (
            <div className="bp-screen flex flex-col gap-3">
              <div role="status" className="flex flex-col items-center gap-2 text-center">
                <span className="bp-check flex h-12 w-12 items-center justify-center rounded-full bg-success text-white">
                  <Check className="h-6 w-6" strokeWidth={3} aria-hidden="true" />
                </span>
                <p className="text-base font-bold text-brand-dark">{t("edge.paid")}</p>
              </div>
              <NewPass t={t} total={count} />
            </div>
          ) : (
            <>
              <div key={started ? "choose" : "empty"} className={cn("flex flex-col gap-3", started && "bp-screen")}>
                {started ? (
                  <>
                    <p className="text-base font-bold text-brand-dark">{t("edge.choose")}</p>
                    <div role="radiogroup" aria-label={t("edge.choose")} className="flex flex-col gap-2">
                      {passes.map((p) => (
                        <label
                          key={p.count}
                          className={cn(
                            "relative flex min-h-14 cursor-pointer items-center justify-between rounded-xl border-2 bg-white px-3.5 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-vermilion has-[:focus-visible]:ring-offset-2",
                            count === p.count ? "border-brand-vermilion-deep" : "border-transparent",
                          )}
                        >
                          <input
                            type="radio"
                            name="buy-pass"
                            className="sr-only"
                            checked={count === p.count}
                            disabled={stage === "paying"}
                            onChange={() => takeOver({ count: p.count })}
                          />
                          <span className="text-sm font-semibold text-brand-dark">{t("edge.classes", { count: p.count })}</span>
                          <span className="text-sm font-bold tabular-nums text-brand-dark">{formatMoney(p.price)}</span>
                          {tap === p.count ? <Tap /> : null}
                        </label>
                      ))}
                    </div>
                  </>
                ) : (
                  <p role="note" className="rounded-xl bg-danger-soft p-4 text-sm leading-snug text-danger">
                    {t("edge.phone")}
                  </p>
                )}
              </div>
              {/* one button from start to finish, so the focus stays on it */}
              <button
                type="button"
                aria-disabled={main.off || undefined}
                onClick={main.off ? undefined : main.onClick}
                className={cn(
                  "relative flex h-11 items-center justify-center gap-2 rounded-lg bg-brand-vermilion-deep text-sm font-semibold text-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-vermilion focus-visible:ring-offset-2",
                  main.off ? "cursor-default" : "hover:bg-brand-vermilion-deeper",
                  stage === "choose" && main.off && "bg-brand-dark/10 text-brand-dark/70",
                )}
              >
                {stage === "paying" ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : null}
                {main.label}
                {tap === "main" ? <Tap /> : null}
              </button>
            </>
          )}
        </Phone>
      </div>
      <div className="flex flex-col items-start gap-6">
        <p className="rounded-full bg-brand-green px-3 py-1 text-sm font-semibold text-brand-bone">{t("edge.soon")}</p>
        <ol className="space-y-4">
          {STEPS.map((name, i) => (
            <li key={name} className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className={cn(
                  "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-sm font-bold transition-colors duration-300",
                  i < reached ? "border-brand-green bg-brand-green text-brand-bone" : "border-brand-dark/25 text-brand-dark/70",
                )}
              >
                {i < reached ? <Check className="h-4 w-4" strokeWidth={3} /> : i + 1}
              </span>
              <span className="pt-0.5 font-medium text-brand-dark">{t(`edge.steps.${name}`)}</span>
            </li>
          ))}
        </ol>
        <Button ref={control} variant="outline" onClick={play}>
          <Icon className="h-4 w-4" aria-hidden="true" />
          {t(`edge.${action}`)}
        </Button>
        <p className="max-w-xs text-sm text-brand-dark/70">{t("edge.today")}</p>
      </div>
    </>
  );
}

// A fingertip pressing the control it sits in.
function Tap() {
  return <span aria-hidden="true" className="bp-tap" />;
}

// The pass just bought: its classes count up and the bar fills.
function NewPass({ t, total }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(total);
      return undefined;
    }
    let frame = 0;
    let start = 0;
    const tick = (now) => {
      start ||= now;
      const u = Math.min(1, Math.max(0, (now - start - 250) / 800));
      setShown(Math.round(total * (1 - (1 - u) ** 3)));
      if (u < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [total]);
  return <PassScreen t={t} remaining={shown} total={total} dates={t("edge.dates")} />;
}
