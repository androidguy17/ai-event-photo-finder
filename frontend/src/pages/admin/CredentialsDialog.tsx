import React, { useEffect, useState } from "react";
import { KeyRound, Loader2, Lock, RefreshCw, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  adminClearM365AutoSettings,
  adminGetCredentialsSettings,
  adminUpdateDashboardPassword,
  adminUpdateM365AutoSettings,
  type CredentialsSettingsResponse,
  type SessionRenewResult,
} from "../../api";
import { Button } from "../../components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";

interface CredentialsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdated: () => Promise<void>;
}

export const CredentialsDialog: React.FC<CredentialsDialogProps> = ({
  open,
  onOpenChange,
  onUpdated,
}) => {
  const [loading, setLoading] = useState(false);
  const [settings, setSettings] = useState<CredentialsSettingsResponse | null>(null);

  // M365 auto-renewal form
  const [m365Email, setM365Email] = useState("");
  const [m365Password, setM365Password] = useState("");
  const [savingM365, setSavingM365] = useState(false);
  const [lastRenewResults, setLastRenewResults] = useState<SessionRenewResult[] | null>(null);

  // Admin dashboard password form
  const [currentAdminPw, setCurrentAdminPw] = useState("");
  const [newAdminPw, setNewAdminPw] = useState("");
  const [confirmAdminPw, setConfirmAdminPw] = useState("");
  const [savingAdminPw, setSavingAdminPw] = useState(false);

  const loadSettings = async () => {
    setLoading(true);
    try {
      const data = await adminGetCredentialsSettings();
      setSettings(data);
      setM365Email(data.m365_auto.email || "");
      setM365Password("");
    } catch (err: any) {
      toast.error(err.message || "Could not load credential settings.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      setLastRenewResults(null);
      setCurrentAdminPw("");
      setNewAdminPw("");
      setConfirmAdminPw("");
      void loadSettings();
    }
  }, [open]);

  const handleSaveM365 = async (testNow: boolean) => {
    const email = m365Email.trim();
    if (!email || !email.includes("@")) {
      toast.error("Enter a valid Microsoft 365 email address.");
      return;
    }
    setSavingM365(true);
    setLastRenewResults(null);
    try {
      const res = await adminUpdateM365AutoSettings({
        email,
        password: m365Password.trim() || undefined,
        test_now: testNow,
      });
      setSettings((prev) =>
        prev ? { ...prev, m365_auto: res.m365_auto } : null
      );
      setM365Password("");
      setLastRenewResults(res.renew_results);
      await onUpdated();
      if (testNow && res.renew_results && res.renew_results.length > 0) {
        const anyValid = res.renew_results.some((r) => r.valid);
        const firstDetail = res.renew_results[0]?.detail || "";
        if (anyValid) {
          toast.success(firstDetail || "Saved & renewed M365 session.");
        } else {
          toast.error(firstDetail || "Saved credentials, but live login check failed.");
        }
      } else {
        toast.success("Saved M365 auto-renewal credentials (encrypted & synced).");
      }
    } catch (err: any) {
      toast.error(err.message || "Could not save M365 credentials.");
    } finally {
      setSavingM365(false);
    }
  };

  const handleClearM365 = async () => {
    setSavingM365(true);
    try {
      await adminClearM365AutoSettings();
      await loadSettings();
      await onUpdated();
      toast.success("Cleared saved M365 override.");
    } catch (err: any) {
      toast.error(err.message || "Could not clear override.");
    } finally {
      setSavingM365(false);
    }
  };

  const handleUpdateAdminPw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentAdminPw || !newAdminPw.trim()) {
      toast.error("Fill in both current and new admin passwords.");
      return;
    }
    if (newAdminPw.trim().length < 6) {
      toast.error("New password must be at least 6 characters.");
      return;
    }
    if (newAdminPw !== confirmAdminPw) {
      toast.error("New passwords do not match.");
      return;
    }
    setSavingAdminPw(true);
    try {
      await adminUpdateDashboardPassword({
        current_password: currentAdminPw,
        new_password: newAdminPw.trim(),
      });
      setCurrentAdminPw("");
      setNewAdminPw("");
      setConfirmAdminPw("");
      await loadSettings();
      toast.success("Admin dashboard password updated & synced.");
    } catch (err: any) {
      toast.error(err.message || "Could not update admin password.");
    } finally {
      setSavingAdminPw(false);
    }
  };

  const sourceLabel =
    settings?.m365_auto.source === "admin_db"
      ? "Saved in Admin DB (encrypted)"
      : settings?.m365_auto.source === "env"
        ? "Loaded from .env / Cloud Run env"
        : "Not configured";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[88dvh] flex flex-col p-0">
        <DialogHeader>
          <DialogTitle>Login &amp; Auto-Renewal Settings</DialogTitle>
          <DialogDescription>
            Update the Microsoft 365 auto-renewal account or change your /admin dashboard password.
            All credentials saved here are Fernet-encrypted and synced to cloud storage.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {loading && !settings ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-accent" />
            </div>
          ) : (
            <>
              {/* Section 1: M365 Auto-Renewal Credentials */}
              <div className="rounded-2xl border border-stoneborder bg-paper/75 p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ink">
                    <KeyRound className="h-3.5 w-3.5 text-accent" />
                    <span>M365 Auto-Renewal Login</span>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full border border-ink/25 bg-surface px-2 py-0.5 text-[10.5px] font-semibold text-muted">
                    <ShieldCheck className="h-3 w-3 text-mint-ink" />
                    {sourceLabel}
                  </span>
                </div>

                <div className="space-y-2.5">
                  <div className="space-y-1">
                    <Label htmlFor="m365-auto-email">Microsoft 365 Email</Label>
                    <Input
                      id="m365-auto-email"
                      type="email"
                      value={m365Email}
                      onChange={(e) => setM365Email(e.target.value)}
                      placeholder="name@bitsom.edu.in"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="m365-auto-password">
                      Microsoft 365 Password{" "}
                      {settings?.m365_auto.configured && (
                        <span className="font-normal text-muted">(leave blank to keep current)</span>
                      )}
                    </Label>
                    <Input
                      id="m365-auto-password"
                      type="password"
                      value={m365Password}
                      onChange={(e) => setM365Password(e.target.value)}
                      placeholder={settings?.m365_auto.configured ? "••••••••••••" : "Enter password"}
                      autoComplete="new-password"
                    />
                  </div>
                </div>

                {lastRenewResults && lastRenewResults.length > 0 && (
                  <div className="space-y-1.5">
                    {lastRenewResults.map((r, i) => (
                      <div
                        key={i}
                        className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                          r.valid
                            ? "border-mint-ink/30 bg-mint/60 text-mint-ink"
                            : "border-danger/30 bg-danger-soft text-danger"
                        }`}
                      >
                        {r.session_id ? (
                          <span className="font-bold">Session #{r.session_id}: </span>
                        ) : null}
                        {r.detail}
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button
                    type="button"
                    size="sm"
                    disabled={savingM365}
                    onClick={() => void handleSaveM365(true)}
                  >
                    {savingM365 ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" />
                    )}
                    Save &amp; Test Renew
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={savingM365}
                    onClick={() => void handleSaveM365(false)}
                  >
                    Save Only
                  </Button>
                  {settings?.m365_auto.source === "admin_db" && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={savingM365}
                      onClick={() => void handleClearM365()}
                      className="text-danger hover:bg-danger-soft"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Clear
                    </Button>
                  )}
                </div>
              </div>

              {/* Section 2: Admin Dashboard Password */}
              <form
                onSubmit={handleUpdateAdminPw}
                className="rounded-2xl border border-stoneborder bg-paper/75 p-4 space-y-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ink">
                    <Lock className="h-3.5 w-3.5 text-accent" />
                    <span>Admin Dashboard Password</span>
                  </div>
                  {settings?.admin_password_overridden && (
                    <span className="rounded-full border border-ink/25 bg-butter/70 px-2 py-0.5 text-[10.5px] font-semibold text-ink">
                      Custom password active
                    </span>
                  )}
                </div>

                <div className="space-y-2.5">
                  <div className="space-y-1">
                    <Label htmlFor="current-admin-pw">Current Admin Password</Label>
                    <Input
                      id="current-admin-pw"
                      type="password"
                      value={currentAdminPw}
                      onChange={(e) => setCurrentAdminPw(e.target.value)}
                      autoComplete="current-password"
                    />
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label htmlFor="new-admin-pw">New Password</Label>
                      <Input
                        id="new-admin-pw"
                        type="password"
                        value={newAdminPw}
                        onChange={(e) => setNewAdminPw(e.target.value)}
                        placeholder="Min 6 characters"
                        autoComplete="new-password"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="confirm-admin-pw">Confirm New Password</Label>
                      <Input
                        id="confirm-admin-pw"
                        type="password"
                        value={confirmAdminPw}
                        onChange={(e) => setConfirmAdminPw(e.target.value)}
                        autoComplete="new-password"
                      />
                    </div>
                  </div>
                </div>

                <Button type="submit" variant="outline" size="sm" disabled={savingAdminPw}>
                  {savingAdminPw ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Lock className="h-3.5 w-3.5" />
                  )}
                  Update Admin Password
                </Button>
              </form>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
