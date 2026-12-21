"use client";
import "./studio/studio.css";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Pause, Play } from "lucide-react";
import { cn } from "@/app/components/ui/utils/cn";
import {
  WIDTH,
  HEIGHT,
  STATIC,
  STATIONS,
  stationFrame,
  screenCentre,
} from "./studio/scene.mjs";

// The landing page's opening picture: an isometric model studio (salsa,
// yoga, pilates, weights) with wooden mannequins that move. The station
// in coral is the one the buttons name; it changes by itself every few
// seconds until someone picks one.

const TOUR = 6.5; // seconds a station stays lit on the tour
const HOLD = 14; // seconds a picked station stays before the tour resumes
const STILL_T = 6.4; // the frame shown under reduced motion
const FPS = 40;

const LAYERS = [
  ["base", STATIC.base],
  ["salsa"],
  ["yogaUnder", STATIC.yogaUnder],
  ["yoga"],
  ["yogaOver", STATIC.yogaOver],
  ["weightsUnder", STATIC.weightsUnder],
  ["weights"],
  ["weightsOver", STATIC.weightsOver],
  ["reformerUnder", STATIC.reformerUnder],
  ["pilates"],
  ["kiosk", STATIC.kiosk],
];

export default function StudioHero({ className }) {
  const t = useTranslations("landing.opening.studio");
  const [active, setActive] = useState(STATIONS[0]);
  const [paused, setPaused] = useState(false);
  const svgRef = useRef(null);
  const groups = useRef({});
  const state = useRef({
    active: STATIONS[0],
    clock: 0,
    tourStart: 0,
    tourFrom: 0,
  });

  // Draw every station at time `time`.
  const draw = useCallback((time) => {
    for (const name of STATIONS) {
      const g = groups.current[name];
      if (g)
        g.innerHTML = stationFrame(name, time, name === state.current.active);
    }
  }, []);

  const pick = useCallback(
    (name) => {
      const s = state.current;
      s.active = name;
      s.tourStart = s.clock + HOLD;
      s.tourFrom = STATIONS.indexOf(name) + 1;
      setActive(name);
      draw(state.current.clock);
    },
    [draw],
  );

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return undefined;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let last = 0;
    let visible = true;
    const s = state.current;
    const tick = (now) => {
      frame = 0;
      const dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
      if (last && dt < 1 / FPS - 0.002) {
        frame = requestAnimationFrame(tick);
        return;
      }
      last = now;
      s.clock += dt;
      if (s.clock >= s.tourStart) {
        const tourName =
          STATIONS[
            (s.tourFrom + Math.floor((s.clock - s.tourStart) / TOUR)) %
              STATIONS.length
          ];
        if (tourName !== s.active) {
          s.active = tourName;
          setActive(tourName);
        }
      }
      draw(s.clock);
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
      s.clock = STILL_T;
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
        draw(s.clock);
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

  // Pointing at a station lights it.
  const onPointerMove = (event) => {
    if (event.pointerType !== "mouse") return;
    const box = svgRef.current.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * WIDTH;
    const y = ((event.clientY - box.top) / box.height) * HEIGHT;
    let best = null;
    let bestD = 90;
    for (const name of STATIONS) {
      const [sx, sy] = screenCentre(name);
      const d = Math.hypot(sx - x, sy - y);
      if (d < bestD) {
        bestD = d;
        best = name;
      }
    }
    if (best && best !== state.current.active) pick(best);
    else if (best)
      state.current.tourStart = Math.max(
        state.current.tourStart,
        state.current.clock + HOLD,
      );
  };

  return (
    <figure className={cn("rp-studio", className)}>
      <div className="overflow-hidden sm:overflow-visible">
        <svg
          ref={svgRef}
          className="iso-svg -ml-[21%] w-[142%] max-w-none sm:ml-0 sm:w-full"
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="img"
          aria-label={t("label")}
          onPointerMove={onPointerMove}
        >
          {LAYERS.map(([name, markup]) =>
            markup !== undefined ? (
              <g key={name} dangerouslySetInnerHTML={{ __html: markup }} />
            ) : (
              <g
                key={name}
                data-station={name}
                ref={(node) => {
                  groups.current[name] = node;
                }}
                dangerouslySetInnerHTML={{
                  __html: stationFrame(name, 0, name === STATIONS[0]),
                }}
              />
            ),
          )}
        </svg>
      </div>
      <figcaption className="mt-2 flex flex-wrap items-center justify-center gap-2 px-6 lg:justify-end lg:pr-[14%]">
        <span className="sr-only">{t("pick")}</span>
        <div
          role="group"
          aria-label={t("pick")}
          className="flex flex-wrap gap-1.5"
        >
          {STATIONS.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={active === name}
              onClick={() => pick(name)}
              className={cn(
                "rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-sand focus-visible:ring-offset-2 focus-visible:ring-offset-brand-teal",
                active === name
                  ? "border-brand-coral bg-brand-coral text-brand-dark"
                  : "border-brand-sand/30 text-brand-sand/85 hover:border-brand-sand/60 hover:text-brand-sand",
              )}
            >
              {t(`stations.${name}`)}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          aria-pressed={paused}
          className="ml-1 inline-flex h-8 w-8 items-center justify-center rounded-full border border-brand-sand/30 text-brand-sand/85 hover:border-brand-sand/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-sand"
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
