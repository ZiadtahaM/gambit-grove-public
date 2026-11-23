import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ClerkProvider, useAuth } from "@clerk/react";
import { dark } from "@clerk/ui/themes";
import { setAuthTokenGetter } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";

const appearance = {
  theme: dark,
  variables: {
    colorPrimary: "#F59E0B",
    colorPrimaryForeground: "#000000",
    colorBackground: "#0F1420",
    colorForeground: "#F8FAFC",
    colorInput: "#151C2C",
    colorInputForeground: "#F8FAFC",
    colorBorder: "#1E293B",
    fontFamily: "'DM Sans Variable', sans-serif",
    borderRadius: "0.75rem",
  },
  captcha: { theme: "dark" as const },
};

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL ?? "";

interface ClerkConfig {
  enabled: boolean;
  publishable_key: string;
  proxy_url: string;
}

/** Registers Clerk's getToken with the api layer; clears per-user cache on sign-out. */
function AuthTokenBridge() {
  const { getToken, isSignedIn, isLoaded } = useAuth();
  useEffect(() => {
    setAuthTokenGetter(isSignedIn ? () => getToken() : null);
    if (isLoaded && !isSignedIn) {
      queryClient.removeQueries({ queryKey: ["me"] });
      queryClient.removeQueries({ queryKey: ["games"] });
      queryClient.removeQueries({ queryKey: ["friends"] });
    }
  }, [getToken, isSignedIn, isLoaded]);
  return null;
}

// Starts Clerk from the backend's runtime config, so deploy's live keys need no rebuild.
export default function ClerkAuthProvider({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const [config, setConfig] = useState<ClerkConfig | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async (attempt = 0) => {
      try {
        const cfg = (await (await fetch(`${BACKEND_URL}/api/clerk/config`)).json()) as ClerkConfig;
        if (cfg.enabled) {
          if (!cancelled) setConfig(cfg);
          return;
        }
      } catch {
        /* retry */
      }
      if (cancelled) return;
      if (attempt >= 20) {
        setUnavailable(true);
        return;
      }
      setTimeout(() => load(attempt + 1), 1500);
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  if (unavailable) return <p style={{ padding: 24, color: "#F8FAFC" }}>Sign-in is unavailable right now. Refresh the page to try again.</p>;
  if (!config)
    return (
      <div className="grid min-h-screen place-items-center bg-[#090B10]">
        <div className="font-heading text-2xl tracking-tight text-amber-300 animate-pulse">♞ Gambit Grove</div>
      </div>
    );
  return (
    <ClerkProvider
      publishableKey={config.publishable_key}
      proxyUrl={config.proxy_url || undefined}
      appearance={appearance}
      routerPush={(to: string) => navigate(to)}
      routerReplace={(to: string) => navigate(to, { replace: true })}
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      signInFallbackRedirectUrl="/"
      signUpFallbackRedirectUrl="/"
      afterSignOutUrl="/"
    >
      <AuthTokenBridge />
      {children}
    </ClerkProvider>
  );
}
