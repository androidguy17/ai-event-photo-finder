import React from "react";

interface ThresholdSliderProps {
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}

const PRESETS = [
  { label: "Strict", value: 0.55, hint: "High precision" },
  { label: "Balanced", value: 0.45, hint: "Recommended" },
  { label: "Broad", value: 0.36, hint: "More matches" },
];

export const ThresholdSlider: React.FC<ThresholdSliderProps> = ({
  value,
  onChange,
  disabled = false,
}) => {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor="similarity-threshold"
          className="text-sm font-medium text-ink"
        >
          Match sensitivity
        </label>
        <span className="rounded-md bg-paper px-2 py-0.5 text-xs font-semibold tabular-nums text-muted border border-stoneborder">
          {value.toFixed(2)}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {PRESETS.map((preset) => {
          const active = Math.abs(value - preset.value) < 0.015;
          return (
            <button
              key={preset.label}
              type="button"
              disabled={disabled}
              onClick={() => onChange(preset.value)}
              className={`rounded-xl border px-3 py-2 text-left transition ${
                active
                  ? "border-accent bg-accent-soft text-accent"
                  : "border-stoneborder bg-surface text-ink hover:border-ink/25"
              } disabled:opacity-50`}
            >
              <div className="text-xs font-semibold">{preset.label}</div>
              <div className="text-[11px] opacity-75">{preset.hint}</div>
            </button>
          );
        })}
      </div>

      <input
        id="similarity-threshold"
        type="range"
        min={0.25}
        max={0.75}
        step={0.01}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="epf-slider w-full"
      />
      <div className="flex justify-between text-[11px] text-muted">
        <span>More candid / side angles</span>
        <span>Stricter look-alike filter</span>
      </div>
    </div>
  );
};
