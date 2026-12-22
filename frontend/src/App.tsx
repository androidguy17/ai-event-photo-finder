import React, { useEffect, useState } from "react";
import { AdminPage } from "./pages/AdminPage";
import { AttendeePage } from "./pages/AttendeePage";
import { HomePage } from "./pages/HomePage";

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

export function App() {
  const [pathname, navigate] = usePathname();

  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    return <AdminPage onNavigate={navigate} />;
  }

  const eventMatch = pathname.match(/^\/e\/([^/]+)\/?$/);
  if (eventMatch) {
    return <AttendeePage slug={decodeURIComponent(eventMatch[1])} onNavigate={navigate} />;
  }

  return <HomePage onNavigate={navigate} />;
}

export default App;
