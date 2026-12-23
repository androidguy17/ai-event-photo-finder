import React from "react";
import { ArrowLeft, Loader2 } from "lucide-react";
import { BrandMark } from "../../components/BrandMark";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";

interface AdminLoginProps {
  password: string;
  loginError: string;
  submitting: boolean;
  onPasswordChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onBackHome: () => void;
}

export const AdminLogin: React.FC<AdminLoginProps> = ({
  password,
  loginError,
  submitting,
  onPasswordChange,
  onSubmit,
  onBackHome,
}) => (
  <div className="min-h-dvh flex flex-col items-center justify-center px-5 py-10">
    <div className="w-full max-w-sm rounded-2xl border border-stoneborder bg-surface p-6 sm:p-7 shadow-card space-y-6">
      <div className="flex items-center gap-3">
        <BrandMark className="h-9 w-9" />
        <div>
          <h1 className="font-serif text-2xl font-medium leading-tight text-ink">
            Organizer Console
          </h1>
          <p className="text-xs text-muted">Manage events, sources, and photo scans</p>
        </div>
      </div>

      <form onSubmit={onSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="admin-password">Admin password</Label>
          <Input
            id="admin-password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => onPasswordChange(e.target.value)}
            placeholder="Enter ADMIN_PASSWORD"
          />
        </div>

        {loginError && (
          <p
            role="alert"
            className="rounded-xl border border-danger-border bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger"
          >
            {loginError}
          </p>
        )}

        <Button type="submit" size="lg" disabled={submitting} className="w-full">
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>Sign In</span>
        </Button>
      </form>

      <button
        type="button"
        onClick={onBackHome}
        className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl text-xs font-medium text-muted hover:bg-secondary hover:text-ink transition-colors"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to public events
      </button>
    </div>
  </div>
);
