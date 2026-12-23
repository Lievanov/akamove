"use client";
import "./studio/studio.css";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Check, Pause, Play } from "lucide-react";
import { cn } from "@/app/components/ui/utils/cn";
import {
  WIDTH,
  HEIGHT,
  HALO,
  SETS,
  SHIFT,
  EMPTY,
  STEPS,
  STEP_START,
  STEP_POSE,
  LOOP,
  PASSES,
  frameAt,
} from "./studio/scene.mjs";

// The landing page's opening picture: one person (a wooden mannequin, in
// vermilion) scans their pass at reception, then jumps from class to class
// (salsa, yoga, pilates, weights, bouldering) and back to the start. Each class is its own
// little set, and its own studio; it spreads from the person's feet as they
// land. The pass card shows that studio's pass, with this check-in taken off. The buttons jump to a step; pause stops
// it. With reduced motion it starts paused, and playing is a choice.

// The first frame, also what the server sends and what reduced motion shows:
// the QR at the kiosk, with the pass held up to it.
const FIRST_T = STEP_POSE.checkin;
const FIRST = frameAt(FIRST_T);
const FIRST_STEP = FIRST.state.step;
// Every frame up to 90 Hz, every second one on faster screens.
const MIN_FRAME = 1 / 90 - 0.002;

// The drawing never re-renders: the loop writes to it directly, so a React
// update (the step buttons) can't put stale markup back. Only the first set
// is in the server's HTML; the others are filled in once the page runs.
const StudioSvg = memo(function StudioSvg({ svgRef, label }) {
  return (
    <svg
      ref={svgRef}
      className="iso-svg w-full"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={label}
      data-checkin={FIRST.state.checkin ? "" : undefined}
    >
      <clipPath id="rp-wave">
        <circle data-wave="clip" />
      </clipPath>
      <g dangerouslySetInnerHTML={{ __html: HALO }} />
      {STEPS.map((name) => {
        const first = name === FIRST_STEP;
        const html = (markup) => (first ? { dangerouslySetInnerHTML: { __html: markup } } : {});
        return (
          <g key={name} data-set={name} style={{ display: first ? undefined : "none" }}>
            <g transform={`translate(${SHIFT[name].join(" ")})`}>
              <g data-part="under" {...html(SETS[name].under)} />
              <g data-layer={name} {...html(FIRST.layers[name])} />
              <g data-part="over" {...html(SETS[name].over)} />
            </g>
          </g>
        );
      })}
      <circle className="rp-wave" data-wave="edge" />
      <g data-layer="free" />
    </svg>
  );
});

// Writes frames into the drawing, touching only what changed.
function stage(svg) {
  const find = (selector) => svg.querySelector(selector);
  const free = find('[data-layer="free"]');
  const edge = find('[data-wave="edge"]');
  const circles = [find('[data-wave="clip"]'), edge];
  const sets = {};
  for (const name of STEPS) {
    const root = find(`[data-set="${name}"]`);
    const live = root.querySelector("[data-layer]");
    if (name !== FIRST_STEP) {
      for (const part of ["under", "over"]) root.querySelector(`[data-part="${part}"]`).innerHTML = SETS[name][part];
      live.innerHTML = EMPTY[name];
    }
    sets[name] = { root, live, drawn: name === FIRST_STEP ? null : EMPTY[name] };
  }
  let flown = "";
  let top = null;
  return ({ state, wave, layers, free: person }) => {
    for (const name of STEPS) {
      const set = sets[name];
      const markup = layers[name];
      set.root.style.display = markup === undefined ? "none" : "";
      if (markup !== undefined && markup !== set.drawn) {
        set.live.innerHTML = markup;
        set.drawn = markup;
      }
    }
    if (flown !== person) free.innerHTML = flown = person;
    // the arriving set lies on top of the one it covers, cut to the wave
    const arriving = wave ? state.step : null;
    if (top !== arriving) {
      if (top) sets[top].root.removeAttribute("clip-path");
      if (arriving) {
        svg.insertBefore(sets[arriving].root, edge);
        sets[arriving].root.setAttribute("clip-path", "url(#rp-wave)");
      }
      top = arriving;
    }
    if (wave) {
      for (const circle of circles) for (const name of ["cx", "cy", "r"]) circle.setAttribute(name, wave[name]);
    }
    edge.style.opacity = wave ? wave.fade : 0;
    svg.toggleAttribute("data-checkin", state.checkin);
  };
}

// The pass from the studio on show: a box per class, stamped as they are used.
function PassCard({ step, left, t }) {
  const { size, left: after } = PASSES[step];
  const used = size - left;
  const checkedIn = left === after;
  return (
    <div aria-hidden="true" className="rp-pass">
      <p className="text-xs font-medium text-brand-dark/70">{t(`opening.studio.places.${step}`)}</p>
      <p className="mt-0.5 text-base font-bold leading-tight tabular-nums text-brand-dark sm:text-lg">
        {t("opening.studio.left", { count: left })}
      </p>
      <div className="mt-2 flex gap-1">
        {Array.from({ length: size }, (_, i) => (
          <span key={i} className="rp-stamp" data-used={i < used ? "" : undefined} data-new={checkedIn && i === used - 1 ? "" : undefined} />
        ))}
      </div>
      <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-brand-dark/80">
        <Check className={cn("h-3.5 w-3.5 text-brand-green", !checkedIn && "invisible")} strokeWidth={3} />
        {t("opening.studio.pass", { count: size })}
      </p>
    </div>
  );
}

export default function StudioHero({ className }) {
  const landing = useTranslations("landing");
  const t = useTranslations("landing.opening.studio");
  const [step, setStep] = useState(FIRST.state.step);
  const [left, setLeft] = useState(FIRST.state.left);
  const [playing, setPlaying] = useState(true);
  const svgRef = useRef(null);
  const write = useRef(null);
  const clock = useRef(FIRST_T);
  // The set a picked step takes over from, when it isn't the usual one.
  const from = useRef(undefined);

  const draw = useCallback((time) => {
    write.current ??= stage(svgRef.current);
    const frame = frameAt(time, from.current);
    if (!frame.wave) from.current = undefined;
    write.current(frame);
    setStep(frame.state.step);
    setLeft(frame.state.left);
  }, []);

  // Playing, a step starts from its landing; paused, it shows its best moment.
  const jump = (name) => {
    from.current = step;
    clock.current = playing ? STEP_START[name] : STEP_POSE[name];
    draw(clock.current);
  };

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const follow = () => setPlaying(!reduced.matches);
    if (reduced.matches) follow();
    reduced.addEventListener("change", follow);
    return () => reduced.removeEventListener("change", follow);
  }, []);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !playing) return undefined;
    let frame = 0;
    let last = 0;
    const tick = (now) => {
      frame = requestAnimationFrame(tick);
      const dt = last ? (now - last) / 1000 : 0;
      if (last && dt < MIN_FRAME) return;
      last = now;
      clock.current = (clock.current + Math.min(dt, 0.1)) % LOOP;
      draw(clock.current);
    };
    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
    };
    // runs only while the picture is on screen
    const seen = new IntersectionObserver((entries) => {
      const visible = entries[entries.length - 1].isIntersecting;
      if (!visible) stop();
      else if (!frame) frame = requestAnimationFrame(tick);
    });
    seen.observe(svg);
    return () => {
      stop();
      seen.disconnect();
    };
  }, [draw, playing]);

  return (
    <figure className={cn("rp-studio relative", className)}>
      <StudioSvg svgRef={svgRef} label={t("label")} />
      <PassCard step={step} left={left} t={landing} />
      <figcaption className="relative mt-2 flex flex-wrap items-center justify-center gap-1.5 px-4 sm:px-6 lg:px-0">
        <div
          role="group"
          aria-label={t("pick")}
          className="contents"
        >
          {STEPS.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={step === name}
              onClick={() => jump(name)}
              className={cn(
                "min-h-11 rounded-full border px-3 sm:px-3.5 lg:px-2.5 xl:px-3.5 py-1.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-bone focus-visible:ring-offset-2 focus-visible:ring-offset-brand-green",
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
          onClick={() => setPlaying((p) => !p)}
          className="inline-flex sm:ml-1 h-11 w-11 items-center justify-center rounded-full border border-brand-bone/30 text-brand-bone/85 hover:border-brand-bone/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-bone"
        >
          {playing ? (
            <Pause className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Play className="h-4 w-4" aria-hidden="true" />
          )}
          <span className="sr-only">{playing ? t("pause") : t("play")}</span>
        </button>
      </figcaption>
    </figure>
  );
}
