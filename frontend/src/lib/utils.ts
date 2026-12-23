import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatEventDate(value: string): string {
  if (!value) return "";
  // Keep readable strings intact (e.g. "March 15, 2026"), format ISO dates cleanly
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const parsed = new Date(`${value}T12:00:00`);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    }
  }
  return value;
}

export function formatMatchPercent(score: number): number {
  return Math.max(0, Math.min(100, Math.round(score * 100)));
}
