"use client";
import "./studio/studio.css";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Pause, Play } from "lucide-react";
import { cn } from "@/app/components/ui/utils/cn";
import {
  WIDTH,
  HEIGHT,
  ORDER,
  STEPS,
  STEP_START,
  FADE,
  LOOP,
  frameAt,
} from "./studio/scene.mjs";

// The landing page's opening picture: an isometric model studio where one
// person (a wooden mannequin, in vermilion) scans their pass at the check-in
// kiosk, then takes each class in turn (salsa, yoga, pilates, weights),
// fading out of one station and into the next. The buttons jump to a step;
// pause stops it.

const STILL_T = STEP_START.yoga + FADE + 5.8; // the frame shown under reduced motion (warrior II)
const FPS = 40;
const FIRST = frameAt(0);

// The drawing never re-renders: the loop writes its live layers directly,
// so a React update (the step buttons) can't put stale markup back.
const StudioSvg = memo(function StudioSvg({ svgRef, groups, label }) {
  return (
    <div className="overflow-hidden sm:overflow-visible">
      <svg
        ref={svgRef}
        className="iso-svg -ml-[21%] w-[142%] max-w-none sm:ml-0 sm:w-full"
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={label}
      >
        {ORDER.map(([name, markup]) =>
          markup !== undefined ? (
            <g key={name} dangerouslySetInnerHTML={{ __html: markup }} />
          ) : (
            <g
              key={name}
              data-layer={name}
              ref={(node) => {
                groups.current[name] = node;
              }}
              dangerouslySetInnerHTML={{ __html: FIRST.layers[name] }}
            />
          ),
        )}
      </svg>
    </div>
  );
});

export default function StudioHero({ className }) {
  const t = useTranslations("landing.opening.studio");
  const [step, setStep] = useState(FIRST.state.step);
  const [paused, setPaused] = useState(false);
  const svgRef = useRef(null);
  const groups = useRef({});
  const clock = useRef(0);

  const draw = useCallback((time) => {
    const frame = frameAt(time);
    for (const [name, markup] of Object.entries(frame.layers)) {
      const g = groups.current[name];
      if (g) g.innerHTML = markup;
    }
    const svg = svgRef.current;
    if (svg) svg.toggleAttribute("data-checkin", frame.state.checkin);
    setStep((current) =>
      current === frame.state.step ? current : frame.state.step,
    );
  }, []);

  const jump = (name) => {
    clock.current = STEP_START[name] + FADE + 0.05;
    draw(clock.current);
  };

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return undefined;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let last = 0;
    let visible = true;
    const tick = (now) => {
      frame = 0;
      const dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
      if (last && dt < 1 / FPS - 0.002) {
        frame = requestAnimationFrame(tick);
        return;
      }
      last = now;
      clock.current = (clock.current + dt) % LOOP;
      draw(clock.current);
      run();
    };
    const run = () => {
      if (!frame && visible && !still.matches && !paused)
        frame = requestAnimationFrame(tick);
    };
    const stop = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
    };
    if (still.matches) {
      clock.current = STILL_T;
      draw(STILL_T);
    }
    const seen = new IntersectionObserver((entries) => {
      visible = entries[entries.length - 1].isIntersecting;
      if (visible) run();
      else stop();
    });
    seen.observe(svg);
    const onMotion = () => {
      if (still.matches) {
        stop();
        draw(clock.current);
      } else run();
    };
    still.addEventListener("change", onMotion);
    run();
    return () => {
      stop();
      seen.disconnect();
      still.removeEventListener("change", onMotion);
    };
  }, [draw, paused]);

  return (
    <figure className={cn("rp-studio", className)}>
      <StudioSvg svgRef={svgRef} groups={groups} label={t("label")} />
      <figcaption className="mt-2 flex flex-wrap items-center justify-center gap-2 px-6 lg:justify-end lg:pr-[14%]">
        <div
          role="group"
          aria-label={t("pick")}
          className="flex flex-wrap justify-center gap-1.5"
        >
          {STEPS.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={step === name}
              onClick={() => jump(name)}
              className={cn(
                "rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-bone focus-visible:ring-offset-2 focus-visible:ring-offset-brand-green",
                step === name
                  ? "border-brand-vermilion-deep bg-brand-vermilion-deep text-white"
                  : "border-brand-bone/30 text-brand-bone/85 hover:border-brand-bone/60 hover:text-brand-bone",
              )}
            >
              {t(`steps.${name}`)}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          aria-pressed={paused}
          className="ml-1 inline-flex h-8 w-8 items-center justify-center rounded-full border border-brand-bone/30 text-brand-bone/85 hover:border-brand-bone/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-bone"
        >
          {paused ? (
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Pause className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span className="sr-only">{paused ? t("play") : t("pause")}</span>
        </button>
      </figcaption>
    </figure>
  );
}
