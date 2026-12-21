import { cn } from "@/app/components/ui/utils/cn";

// RitmoPass's typographic wordmark (no drawn logo yet, DESIGN.md): the
// name in Public Sans 800, "Pass" in coral. On teal or ink use
// tone="onDark" (coral text fails contrast there, so both halves go sand).
const SIZES = {
  sm: "text-sm",
  md: "text-lg",
  lg: "text-2xl",
  xl: "text-3xl",
};

export function Wordmark({ size = "md", tone = "default", className }) {
  return (
    <span
      className={cn(
        "font-display font-extrabold leading-none tracking-[-0.02em]",
        SIZES[size],
        tone === "onDark" ? "text-brand-sand" : "text-brand-dark",
        className
      )}
    >
      Ritmo
      <span className={tone === "onDark" ? "text-brand-sand/75" : "text-brand-coral-deep"}>Pass</span>
    </span>
  );
}

// The square monogram, for small spots (favicon, loading screen).
export function Monogram({ size = 32, className }) {
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size, fontSize: size * 0.6 }}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-[28%] bg-brand-teal font-display font-extrabold leading-none text-brand-sand",
        className
      )}
    >
      R
    </span>
  );
}
