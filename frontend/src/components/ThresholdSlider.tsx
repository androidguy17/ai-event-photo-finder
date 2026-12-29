import React, { useMemo, useState } from "react";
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
    <div className="space-y-2.5">
      {/* Room Clean–style bordered segmented toggle */}
      <div
        role="radiogroup"
        aria-label="Match sensitivity"
        className="grid grid-cols-3 overflow-hidden rounded-xl border-[1.5px] border-ink bg-surface divide-x-[1.5px] divide-ink shadow-brutal-xs"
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
                "min-h-[42px] px-2 py-2 text-center font-display text-xs font-bold transition-colors focus-visible:outline-none disabled:opacity-50",
                isActive
                  ? "bg-lavender text-ink"
                  : "bg-surface text-muted hover:bg-paper hover:text-ink"
              )}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-medium text-muted">
          {activePreset
            ? activePreset.description
            : `Custom level (${value.toFixed(2)})`}
        </p>

        <Collapsible open={advancedOpen} onOpenChange={setAdvancedOpen}>
          <CollapsibleTrigger asChild>
            <button
              type="button"
              disabled={disabled}
              className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] font-bold text-ink/75 hover:bg-lavender/50 hover:text-ink disabled:opacity-50"
            >
              <SlidersHorizontal className="h-3 w-3" />
              <span>Tune</span>
              <ChevronDown
                className={cn(
                  "h-3 w-3 transition-transform duration-150",
                  advancedOpen && "rotate-180"
                )}
              />
            </button>
          </CollapsibleTrigger>
          <CollapsibleContent className="sr-only" />
        </Collapsible>
      </div>

      {advancedOpen && (
        <div className="rounded-xl border-[1.25px] border-ink bg-surface px-3.5 py-2.5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="similarity-threshold" className="font-semibold text-ink">
              Threshold
            </label>
            <span className="rounded-full border border-ink bg-butter px-2 py-0.5 text-[11px] font-bold tabular-nums text-ink">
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
          <div className="flex justify-between text-[10px] font-medium text-muted">
            <span>More candids</span>
            <span>Closer only</span>
          </div>
        </div>
      )}
    </div>
  );
};
