import React, { useCallback, useEffect, useRef, useState } from "react";
import { Globe, KeyRound, Loader2, RefreshCw, Save, ShieldCheck } from "lucide-react";
import {
  adminBrowserAction,
  adminBrowserClose,
  adminBrowserSave,
  adminBrowserStart,
  adminImportSession,
  type BrowserSession,
} from "../api";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import { Textarea } from "./ui/textarea";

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
  const frameUrlRef = useRef<string>("");
  const inFlightRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  const replaceFrameUrl = useCallback((nextUrl: string) => {
    if (frameUrlRef.current) {
      URL.revokeObjectURL(frameUrlRef.current);
    }
    frameUrlRef.current = nextUrl;
    setFrameUrl(nextUrl);
  }, []);

  useEffect(() => {
    setTargetUrl(defaultUrl || "https://login.microsoftonline.com");
  }, [defaultUrl]);

  // Revoke any remaining blob URL on unmount only (avoid redundant revoke on every state update)
  useEffect(() => {
    return () => {
      if (frameUrlRef.current) {
        URL.revokeObjectURL(frameUrlRef.current);
        frameUrlRef.current = "";
      }
    };
  }, []);

  // Poll screenshots with AbortController + in-flight guard so slow links never pile up
  useEffect(() => {
    if (!open || !active) {
      abortRef.current?.abort();
      abortRef.current = null;
      inFlightRef.current = false;
      return;
    }

    let cancelled = false;

    const fetchFrame = async () => {
      if (cancelled || inFlightRef.current) return;
      inFlightRef.current = true;
      const controller = new AbortController();
      abortRef.current = controller;
      try {
        const resp = await fetch(`/api/admin/browser/screenshot?t=${Date.now()}`, {
          credentials: "include",
          signal: controller.signal,
        });
        if (!resp.ok || cancelled) return;
        const blob = await resp.blob();
        if (cancelled) return;
        replaceFrameUrl(URL.createObjectURL(blob));
      } catch {
        // Ignore aborted or transient frame fetch failures
      } finally {
        inFlightRef.current = false;
      }
    };

    fetchFrame();
    const timer = window.setInterval(fetchFrame, 1200);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      abortRef.current?.abort();
      abortRef.current = null;
      inFlightRef.current = false;
    };
  }, [open, active, replaceFrameUrl]);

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
      replaceFrameUrl("");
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
    abortRef.current?.abort();
    if (active) {
      try {
        await adminBrowserClose();
      } catch {
        // ignore close errors
      }
      setActive(false);
      replaceFrameUrl("");
    }
    onClose();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          void handleClose();
        }
      }}
    >
      <DialogContent className="max-w-4xl max-h-[92dvh] flex flex-col p-0">
        <DialogHeader>
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
            <div>
              <DialogTitle>Connect Microsoft 365 / SharePoint</DialogTitle>
              <DialogDescription>
                Passwords are never stored — only encrypted browser session cookies.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-warm-border bg-warm-soft px-3.5 py-2.5 text-xs font-medium text-warm"
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="browser-session-label">Session label</Label>
              <Input
                id="browser-session-label"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g. College Photo Team"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="browser-account-hint">Account hint (optional)</Label>
              <Input
                id="browser-account-hint"
                value={accountHint}
                onChange={(e) => setAccountHint(e.target.value)}
                placeholder="e.g. media@college.edu"
              />
            </div>
          </div>

          <Tabs
            value={tab}
            onValueChange={(v) => setTab(v as "interactive" | "import")}
            className="w-full"
          >
            <TabsList>
              <TabsTrigger value="interactive">
                <Globe className="h-4 w-4" />
                <span>Cloud Browser</span>
              </TabsTrigger>
              <TabsTrigger value="import">
                <KeyRound className="h-4 w-4" />
                <span>Paste Cookies JSON</span>
              </TabsTrigger>
            </TabsList>

            <TabsContent value="interactive" className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="flex-1 space-y-1.5">
                  <Label htmlFor="browser-target-url" className="sr-only">
                    Sign-in or SharePoint URL
                  </Label>
                  <Input
                    id="browser-target-url"
                    type="url"
                    value={targetUrl}
                    onChange={(e) => setTargetUrl(e.target.value)}
                    placeholder="https://login.microsoftonline.com or your folder URL"
                  />
                </div>
                <Button type="button" onClick={handleStart} disabled={loading}>
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RefreshCw className="h-4 w-4" />
                  )}
                  {active ? "Restart Browser" : "Launch Browser"}
                </Button>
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
                      <div className="flex h-64 items-center justify-center gap-2 text-sm text-white/75">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Loading browser view...
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="flex-1">
                      <Label htmlFor="browser-type-input" className="sr-only">
                        Text to type into active browser field
                      </Label>
                      <Input
                        id="browser-type-input"
                        value={textInput}
                        onChange={(e) => setTextInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void handleType(true);
                          }
                        }}
                        placeholder="Type email, password, or MFA code..."
                      />
                    </div>
                    <div className="grid grid-cols-3 sm:flex gap-2">
                      <Button type="button" variant="outline" size="sm" onClick={() => handleType(false)}>
                        Type
                      </Button>
                      <Button type="button" variant="outline" size="sm" onClick={() => handleType(true)}>
                        Enter
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => adminBrowserAction({ action: "press", key: "Backspace" })}
                      >
                        Bksp
                      </Button>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-safe">
                    <span className="truncate text-xs text-muted max-w-md">
                      URL: {currentUrl}
                    </span>
                    <Button type="button" onClick={handleSave} disabled={loading}>
                      <Save className="h-4 w-4" />
                      Save Session
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-stoneborder bg-paper p-6 text-center text-sm text-muted">
                  Click <strong className="text-ink">Launch Browser</strong> to sign in with SSO
                  and MFA, then save the session securely.
                </div>
              )}
            </TabsContent>

            <TabsContent value="import" className="space-y-3 pb-safe">
              <p className="text-xs leading-relaxed text-muted">
                If Microsoft blocks datacenter logins, sign in using your own browser, export
                cookies as JSON (Cookie-Editor or Playwright{" "}
                <code className="rounded bg-secondary px-1 py-0.5 text-[11px]">
                  storage_state.json
                </code>
                ), and paste below.
              </p>
              <div className="space-y-1.5">
                <Label htmlFor="browser-cookie-json">Session / Cookies JSON</Label>
                <Textarea
                  id="browser-cookie-json"
                  rows={8}
                  value={cookieJson}
                  onChange={(e) => setCookieJson(e.target.value)}
                  placeholder='{"cookies": [...]} or [{"name": "FedAuth", "value": "...", "domain": ".sharepoint.com"}]'
                  className="font-mono"
                />
              </div>
              <Button
                type="button"
                onClick={handleImport}
                disabled={loading || !cookieJson.trim()}
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Encrypt &amp; Save Session
              </Button>
            </TabsContent>
          </Tabs>
        </div>
      </DialogContent>
    </Dialog>
  );
};
