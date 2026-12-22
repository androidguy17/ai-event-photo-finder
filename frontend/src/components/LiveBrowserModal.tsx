import React, { useEffect, useRef, useState } from "react";
import { Globe, KeyRound, Loader2, RefreshCw, Save, ShieldCheck, X } from "lucide-react";
import {
  adminBrowserAction,
  adminBrowserClose,
  adminBrowserSave,
  adminBrowserStart,
  adminImportSession,
  type BrowserSession,
} from "../api";

interface LiveBrowserModalProps {
  open: boolean;
  defaultUrl?: string;
  onClose: () => void;
  onSessionSaved: (session: BrowserSession) => void;
}

export const LiveBrowserModal: React.FC<LiveBrowserModalProps> = ({
  open,
  defaultUrl = "https://login.microsoftonline.com",
  onClose,
  onSessionSaved,
}) => {
  const [tab, setTab] = useState<"interactive" | "import">("interactive");
  const [label, setLabel] = useState("College Microsoft 365");
  const [accountHint, setAccountHint] = useState("");
  const [targetUrl, setTargetUrl] = useState(defaultUrl);
  const [active, setActive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [frameUrl, setFrameUrl] = useState<string>("");
  const [currentUrl, setCurrentUrl] = useState("");
  const [textInput, setTextInput] = useState("");
  const [cookieJson, setCookieJson] = useState("");
  const [error, setError] = useState("");
  const imgRef = useRef<HTMLImageElement | null>(null);
  const pollRef = useRef<number | null>(null);

  useEffect(() => {
    setTargetUrl(defaultUrl || "https://login.microsoftonline.com");
  }, [defaultUrl]);

  useEffect(() => {
    if (!open || !active) {
      if (pollRef.current) {
        window.clearInterval(pollRef.current);
        pollRef.current = null;
      }
      return;
    }

    const fetchFrame = async () => {
      try {
        const resp = await fetch(`/api/admin/browser/screenshot?t=${Date.now()}`, {
          credentials: "include",
        });
        if (!resp.ok) return;
        const blob = await resp.blob();
        setFrameUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return URL.createObjectURL(blob);
        });
      } catch {
        // ignore transient frame error
      }
    };

    fetchFrame();
    pollRef.current = window.setInterval(fetchFrame, 1200);
    return () => {
      if (pollRef.current) {
        window.clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [open, active]);

  useEffect(() => {
    return () => {
      if (frameUrl) URL.revokeObjectURL(frameUrl);
    };
  }, [frameUrl]);

  if (!open) return null;

  const handleStart = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await adminBrowserStart(targetUrl, label);
      setActive(res.active);
      setCurrentUrl(res.url);
    } catch (err: any) {
      setError(err.message || "Failed to start browser session.");
    } finally {
      setLoading(false);
    }
  };

  const handleImageClick = async (e: React.MouseEvent<HTMLImageElement>) => {
    if (!imgRef.current || !active) return;
    const rect = imgRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 1280;
    const y = ((e.clientY - rect.top) / rect.height) * 800;
    try {
      const res = await adminBrowserAction({ action: "click", x, y });
      setCurrentUrl(res.url);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleType = async (pressEnter = false) => {
    if (!textInput && !pressEnter) return;
    try {
      if (textInput) {
        await adminBrowserAction({ action: "type", text: textInput });
        setTextInput("");
      }
      if (pressEnter) {
        const res = await adminBrowserAction({ action: "press", key: "Enter" });
        setCurrentUrl(res.url);
      }
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSave = async () => {
    setLoading(true);
    setError("");
    try {
      const session = await adminBrowserSave(label || "Microsoft 365 Session", accountHint);
      setActive(false);
      onSessionSaved(session);
      onClose();
    } catch (err: any) {
      setError(err.message || "Could not save session.");
    } finally {
      setLoading(false);
    }
  };

  const handleImport = async () => {
    setLoading(true);
    setError("");
    try {
      const session = await adminImportSession({
        label: label || "Imported Session",
        account_hint: accountHint,
        storage_state_json: cookieJson,
      });
      setCookieJson("");
      onSessionSaved(session);
      onClose();
    } catch (err: any) {
      setError(err.message || "Invalid session JSON.");
    } finally {
      setLoading(false);
    }
  };

  const handleClose = async () => {
    if (active) {
      try {
        await adminBrowserClose();
      } catch {
        // ignore
      }
      setActive(false);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/70 p-3 sm:p-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Microsoft 365 Sign-In"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-surface shadow-modal border border-stoneborder">
        <div className="flex items-center justify-between border-b border-stoneborder px-5 py-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-accent" />
            <div>
              <h2 className="text-base font-semibold text-ink">
                Connect Institutional OneDrive / SharePoint
              </h2>
              <p className="text-xs text-muted">
                Passwords are never stored — only the encrypted browser session cookies.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-muted hover:bg-paper hover:text-ink"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex border-b border-stoneborder px-5 gap-6 text-sm">
          <button
            type="button"
            onClick={() => setTab("interactive")}
            className={`inline-flex items-center gap-1.5 border-b-2 py-3 font-medium transition ${
              tab === "interactive"
                ? "border-accent text-accent"
                : "border-transparent text-muted hover:text-ink"
            }`}
          >
            <Globe className="h-4 w-4" />
            Cloud Browser Sign-In
          </button>
          <button
            type="button"
            onClick={() => setTab("import")}
            className={`inline-flex items-center gap-1.5 border-b-2 py-3 font-medium transition ${
              tab === "import"
                ? "border-accent text-accent"
                : "border-transparent text-muted hover:text-ink"
            }`}
          >
            <KeyRound className="h-4 w-4" />
            Paste Cookie / Session JSON
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="rounded-xl border border-warm/30 bg-warm/10 px-3.5 py-2.5 text-xs text-warm">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">
                Session label
              </label>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                className="w-full rounded-xl border border-stoneborder bg-paper px-3 py-2 text-sm focus:border-accent focus:outline-none"
                placeholder="e.g. College Photo Team"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">
                Account hint (optional)
              </label>
              <input
                type="text"
                value={accountHint}
                onChange={(e) => setAccountHint(e.target.value)}
                className="w-full rounded-xl border border-stoneborder bg-paper px-3 py-2 text-sm focus:border-accent focus:outline-none"
                placeholder="e.g. media@college.edu"
              />
            </div>
          </div>

          {tab === "interactive" ? (
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  value={targetUrl}
                  onChange={(e) => setTargetUrl(e.target.value)}
                  placeholder="https://login.microsoftonline.com or your SharePoint folder URL"
                  className="flex-1 rounded-xl border border-stoneborder bg-paper px-3 py-2 text-sm focus:border-accent focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleStart}
                  disabled={loading}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-hover disabled:opacity-50"
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RefreshCw className="h-4 w-4" />
                  )}
                  {active ? "Restart Browser" : "Launch Browser"}
                </button>
              </div>

              {active ? (
                <div className="space-y-3">
                  <div className="overflow-hidden rounded-xl border border-stoneborder bg-neutral-900">
                    {frameUrl ? (
                      <img
                        ref={imgRef}
                        src={frameUrl}
                        alt="Live Chromium sign-in view"
                        onClick={handleImageClick}
                        className="w-full cursor-crosshair select-none"
                      />
                    ) : (
                      <div className="flex h-64 items-center justify-center text-sm text-white/70">
                        Loading browser frame...
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={textInput}
                      onChange={(e) => setTextInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleType(true);
                        }
                      }}
                      placeholder="Type email, password, or MFA code into focused field..."
                      className="flex-1 rounded-xl border border-stoneborder bg-paper px-3 py-2 text-sm focus:border-accent focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleType(false)}
                      className="rounded-xl border border-stoneborder bg-surface px-3.5 py-2 text-xs font-semibold hover:bg-paper"
                    >
                      Type
                    </button>
                    <button
                      type="button"
                      onClick={() => handleType(true)}
                      className="rounded-xl border border-stoneborder bg-surface px-3.5 py-2 text-xs font-semibold hover:bg-paper"
                    >
                      Type + Enter
                    </button>
                    <button
                      type="button"
                      onClick={() => adminBrowserAction({ action: "press", key: "Backspace" })}
                      className="rounded-xl border border-stoneborder bg-surface px-3 py-2 text-xs font-medium hover:bg-paper"
                    >
                      Backspace
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                    <span className="truncate max-w-md">URL: {currentUrl}</span>
                    <button
                      type="button"
                      onClick={handleSave}
                      disabled={loading}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-hover disabled:opacity-50"
                    >
                      <Save className="h-4 w-4" />
                      Save Authenticated Session
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-stoneborder bg-paper p-6 text-center text-sm text-muted">
                  Click <strong>Launch Browser</strong> to open your college Microsoft 365 login
                  page right here. Complete SSO & MFA, then click{" "}
                  <strong>Save Authenticated Session</strong>.
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs leading-relaxed text-muted">
                If Microsoft blocks datacenter IPs from interactive login, sign into the
                SharePoint/OneDrive folder in your own browser, export cookies using a
                standard extension (such as Cookie-Editor JSON) or Playwright{" "}
                <code>storage_state.json</code>, and paste it below. It will be encrypted at
                rest with your server secret.
              </p>
              <textarea
                rows={8}
                value={cookieJson}
                onChange={(e) => setCookieJson(e.target.value)}
                placeholder='{"cookies": [...]} or [{"name": "FedAuth", "value": "...", "domain": ".sharepoint.com"}]'
                className="w-full rounded-xl border border-stoneborder bg-paper p-3 font-mono text-xs focus:border-accent focus:outline-none"
              />
              <button
                type="button"
                onClick={handleImport}
                disabled={loading || !cookieJson.trim()}
                className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-white hover:bg-accent-hover disabled:opacity-50"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Encrypt & Save Session
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
