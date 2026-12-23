import React, { Suspense, useEffect, useState } from "react";
import { MotionConfig } from "framer-motion";
import { ArrowLeft, Loader2 } from "lucide-react";
import { Toaster } from "sonner";
import { BrandMark } from "./components/BrandMark";
import { Button } from "./components/ui/button";
import { TooltipProvider } from "./components/ui/tooltip";
import { AttendeePage } from "./pages/AttendeePage";
import { HomePage } from "./pages/HomePage";

const AdminPage = React.lazy(() =>
  import("./pages/AdminPage").then((mod) => ({ default: mod.AdminPage }))
);

function usePathname(): [string, (to: string) => void] {
  const [pathname, setPathname] = useState<string>(() => window.location.pathname);

  useEffect(() => {
    const onPop = () => setPathname(window.location.pathname);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const navigate = (to: string) => {
    if (to === window.location.pathname) return;
    window.history.pushState({}, "", to);
    setPathname(to);
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  };

  return [pathname, navigate];
}

function NotFoundPage({ onNavigate }: { onNavigate: (to: string) => void }) {
  return (
    <div className="min-h-dvh flex flex-col items-center justify-center px-5 text-center space-y-4">
      <BrandMark className="h-11 w-11" />
      <p className="text-xs font-semibold uppercase tracking-widest text-muted">404</p>
      <h1 className="font-serif text-3xl font-medium text-ink">Page not found</h1>
      <p className="max-w-sm text-sm text-muted leading-relaxed">
        The page you&apos;re looking for doesn&apos;t exist or may have moved.
      </p>
      <Button size="lg" onClick={() => onNavigate("/")}>
        <ArrowLeft className="h-4 w-4" />
        Back to events
      </Button>
    </div>
  );
}

function RouteFallback() {
  return (
    <div className="min-h-dvh flex items-center justify-center px-5">
      <div className="flex flex-col items-center gap-3 text-sm text-muted">
        <Loader2 className="h-6 w-6 animate-spin text-accent" />
        <span>Loading console...</span>
      </div>
    </div>
  );
}

export function App() {
  const [pathname, navigate] = usePathname();
  const isAdmin = pathname === "/admin" || pathname.startsWith("/admin/");
  const eventMatch = pathname.match(/^\/e\/([^/]+)\/?$/);
  const isHome = pathname === "/" || pathname === "";

  useEffect(() => {
    if (isAdmin) {
      document.title = "Organizer Console — FrameFind";
    } else if (isHome) {
      document.title = "FrameFind — Find Your Event Photos";
    } else if (!eventMatch) {
      document.title = "Page not found — FrameFind";
    }
  }, [pathname, isAdmin, isHome, eventMatch]);

  let content: React.ReactNode;
  if (isAdmin) {
    content = (
      <Suspense fallback={<RouteFallback />}>
        <AdminPage onNavigate={navigate} />
      </Suspense>
    );
  } else if (eventMatch) {
    content = (
      <AttendeePage slug={decodeURIComponent(eventMatch[1])} onNavigate={navigate} />
    );
  } else if (isHome) {
    content = <HomePage onNavigate={navigate} />;
  } else {
    content = <NotFoundPage onNavigate={navigate} />;
  }

  return (
    <MotionConfig reducedMotion="user">
      <TooltipProvider delayDuration={250}>
        {content}
        <Toaster
          position="top-center"
          richColors
          closeButton
          toastOptions={{
            style: { fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif' },
          }}
        />
      </TooltipProvider>
    </MotionConfig>
  );
}

export default App;
