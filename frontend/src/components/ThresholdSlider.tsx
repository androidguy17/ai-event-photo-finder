import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { DEFAULT_PRESETS, type EventPreset } from "../api";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "./ui/collapsible";
import { Slider } from "./ui/slider";
import { cn } from "../lib/utils";

interface ThresholdSliderProps {
  value: number;
  onChange: (value: number) => void;
  presets?: EventPreset[];
  disabled?: boolean;
}

export const ThresholdSlider: React.FC<ThresholdSliderProps> = ({
  value,
  onChange,
  presets,
  disabled = false,
}) => {
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const resolvedPresets = useMemo(
    () => (presets && presets.length >= 2 ? presets : DEFAULT_PRESETS),
    [presets]
  );

  const activePreset = useMemo(() => {
    return resolvedPresets.find((p) => Math.abs(value - p.threshold) < 0.015) || null;
  }, [resolvedPresets, value]);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-ink">How closely should we match?</span>
        {activePreset ? (
          <span className="text-xs font-medium text-accent">{activePreset.label}</span>
        ) : (
          <span className="text-xs font-medium text-muted">Custom</span>
        )}
      </div>

      {/* 3-segment preset control with Framer Motion layoutId pill */}
      <div
        role="radiogroup"
        aria-label="Match sensitivity"
        className="grid grid-cols-3 rounded-2xl border border-stoneborder bg-secondary/75 p-1"
      >
        {resolvedPresets.map((preset) => {
          const isActive = activePreset?.id === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              role="radio"
              aria-checked={isActive}
              disabled={disabled}
              onClick={() => onChange(preset.threshold)}
              className={cn(
                "relative min-h-[48px] rounded-xl px-2 py-2 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
                isActive ? "text-ink" : "text-muted hover:text-ink"
              )}
            >
              {isActive && (
                <motion.span
                  layoutId="sensitivity-pill"
                  transition={{ type: "spring", stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-xl bg-surface shadow-sm ring-1 ring-stoneborder/80"
                  aria-hidden="true"
                />
              )}
              <span className="relative z-10 block text-sm font-semibold leading-tight">
                {preset.label}
              </span>
            </button>
          );
        })}
      </div>

      <p className="text-xs text-muted min-h-[1rem]">
        {activePreset
          ? activePreset.description
          : "Using a custom sensitivity. Tap a preset above anytime to reset."}
      </p>

      {/* Collapsible fine-tune slider — keeps default view jargon-free */}
      <Collapsible open={advancedOpen} onOpenChange={setAdvancedOpen}>
        <CollapsibleTrigger asChild>
          <button
            type="button"
            disabled={disabled}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-1 text-xs font-medium text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Fine-tune sensitivity</span>
            <ChevronDown
              className={cn(
                "h-3.5 w-3.5 transition-transform duration-200",
                advancedOpen && "rotate-180"
              )}
            />
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent className="overflow-hidden data-[state=open]:animate-collapsible-down data-[state=closed]:animate-collapsible-up">
          <div className="mt-2 rounded-xl border border-stoneborder bg-paper/75 px-4 py-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="similarity-threshold" className="font-medium text-ink">
                Sensitivity level
              </label>
              <span className="rounded-md border border-stoneborder bg-surface px-2 py-0.5 font-semibold tabular-nums text-muted">
                {value.toFixed(2)}
              </span>
            </div>
            <Slider
              id="similarity-threshold"
              min={0.2}
              max={0.75}
              step={0.01}
              value={[value]}
              disabled={disabled}
              onValueChange={([next]) => {
                if (typeof next === "number") onChange(next);
              }}
              aria-label="Fine-tune match sensitivity"
            />
            <div className="flex justify-between text-[11px] text-muted">
              <span>More candid &amp; side angles</span>
              <span>Closer matches only</span>
            </div>
          </div>
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
};
