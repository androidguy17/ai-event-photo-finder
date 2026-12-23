import React from "react";
import { FolderArchive, Globe, Link2 } from "lucide-react";
import type { IngestionMode } from "../../api";

export const MODE_LABELS: Record<
  IngestionMode,
  { title: string; subtitle: string; icon: React.ReactNode }
> = {
  onedrive_link: {
    title: "OneDrive / Graph Link",
    subtitle: "Public shared link or optional Graph token",
    icon: <Link2 className="h-4 w-4 shrink-0" />,
  },
  playwright_sso: {
    title: "Microsoft 365 Browser SSO",
    subtitle: "Sign in directly for restricted SharePoint folders",
    icon: <Globe className="h-4 w-4 shrink-0" />,
  },
  zip_source: {
    title: "ZIP Upload / Cloud URL",
    subtitle: "Upload a .zip or paste a Drive / S3 / R2 link",
    icon: <FolderArchive className="h-4 w-4 shrink-0" />,
  },
};
