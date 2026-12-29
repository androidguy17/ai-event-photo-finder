import React, { useMemo, useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";

interface ShareFooterProps {
  eventTitle?: string;
}

export const ShareFooter: React.FC<ShareFooterProps> = ({ eventTitle }) => {
  const [copied, setCopied] = useState(false);

  const { shareUrl, displayUrl, whatsappHref } = useMemo(() => {
    const url =
      typeof window !== "undefined"
        ? eventTitle
          ? window.location.href.split("#")[0]
          : window.location.origin
        : "";
    const cleanDisplay = url.replace(/^https?:\/\//, "").replace(/\/$/, "");
    const text = eventTitle
      ? `Find yourself in ${eventTitle} photos here 📸✨\n${url}`
      : `Find yourself here 📸✨\n${url}`;
    const wa = `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
    return { shareUrl: url, displayUrl: cleanDisplay, whatsappHref: wa };
  }, [eventTitle]);

  const handleCopyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      toast.success("Link copied!");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Could not copy link.");
    }
  };

  return (
    <footer className="flex flex-col items-center gap-3 px-1 pt-2 pb-safe">
      <div className="w-full max-w-[540px] rounded-[20px] border-[2px] border-ink bg-surface p-3.5 sm:p-4 shadow-[4px_4px_0_#18181B]">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <p className="font-display text-sm sm:text-[15px] font-black tracking-tight text-ink">
              Find yourself here
            </p>
            <button
              type="button"
              onClick={handleCopyLink}
              title="Tap to copy link"
              className="group inline-flex max-w-full items-center gap-1.5 rounded-lg border-[1.25px] border-ink/70 bg-paper px-2.5 py-1 text-left font-mono text-[11px] font-bold text-ink/85 hover:bg-butter/60 transition-colors"
            >
              <span className="truncate">{displayUrl}</span>
              {copied ? (
                <Check className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
              ) : (
                <Copy className="h-3.5 w-3.5 shrink-0 text-muted group-hover:text-ink" />
              )}
            </button>
          </div>

          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full border-[1.75px] border-ink bg-[#25D366] px-4 py-2.5 font-display text-xs sm:text-sm font-extrabold text-[#0B141A] shadow-[2.5px_2.5px_0_#18181B] transition-all hover:-translate-y-0.5 hover:bg-[#22C35E] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4 shrink-0 fill-current"
              aria-hidden="true"
            >
              <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.15 1.6 5.96L0 24l6.32-1.66a11.84 11.84 0 0 0 5.74 1.46h.01c6.56 0 11.9-5.34 11.9-11.9 0-3.18-1.24-6.17-3.45-8.42Zm-8.45 18.3h-.01a9.86 9.86 0 0 1-5.03-1.38l-.36-.21-3.75.98 1-3.66-.24-.38a9.84 9.84 0 0 1-1.51-5.23c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.13 1.03 6.99 2.9a9.83 9.83 0 0 1 2.9 7c0 5.45-4.44 9.87-9.89 9.87Zm5.42-7.4c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.6.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.08-.8.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.22 3.08.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.22 1.36.19 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35Z" />
            </svg>
            <span>Share on WhatsApp</span>
          </a>
        </div>
      </div>

      <p className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-ink bg-surface px-3.5 py-1 font-display text-xs font-extrabold tracking-tight text-ink shadow-brutal-xs">
        Made by Varun
      </p>
    </footer>
  );
};
