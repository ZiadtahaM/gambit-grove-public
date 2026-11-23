import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type BoardView = "3d" | "2d";
export type BoardTheme = "grandmaster_noir" | "cyber_lumina" | "royal_wood" | "tournament_green";
export type PieceSet2D = "cburnett" | "merida" | "alpha";
export type PieceStyle3D = "ivory_ebony" | "marble_onyx" | "gold_silver";
export type Backdrop = "observatory" | "neon_grid" | "great_hall";
export type CameraPreset = "white" | "black" | "top" | "side" | "cinematic";
export type CoachMode = "guided" | "balanced" | "independent";

export interface Settings {
  view: BoardView;
  theme: BoardTheme;
  pieceSet2d: PieceSet2D;
  pieceStyle3d: PieceStyle3D;
  backdrop: Backdrop;
  camera: CameraPreset;
  difficulty: number;
  personality: string;
  coachMode: CoachMode;
  voiceReplies: boolean;
  sounds: boolean;
  reducedMotion: boolean;
  showCoords: boolean;
  threatSpotlight: boolean;
  guestName: string;
}

export const DEFAULT_SETTINGS: Settings = {
  view: "3d",
  theme: "royal_wood",
  pieceSet2d: "cburnett",
  pieceStyle3d: "ivory_ebony",
  backdrop: "observatory",
  camera: "white",
  difficulty: 2,
  personality: "sophia_mentor",
  coachMode: "balanced",
  voiceReplies: false,
  sounds: true,
  reducedMotion: false,
  showCoords: true,
  threatSpotlight: false,
  guestName: "",
};

const KEY = "gg.settings.v2";

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<Settings>) };
  } catch {
    /* ignore */
  }
  const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  return { ...DEFAULT_SETTINGS, reducedMotion: !!reduced };
}

interface Ctx {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  replace: (s: Settings) => void;
}

const SettingsContext = createContext<Ctx | null>(null);

export function SettingsProvider({ children, demo = false }: { children: ReactNode; demo?: boolean }) {
  const [settings, setSettings] = useState<Settings>(() => demo ? { ...load(), view: "2d", theme: "tournament_green" } : load());
  useEffect(() => {
    if (!demo) localStorage.setItem(KEY, JSON.stringify(settings));
  }, [demo, settings]);
  return (
    <SettingsContext.Provider
      value={{
        settings,
        update: (patch) => setSettings((s) => ({ ...s, ...patch })),
        replace: (s) => setSettings({ ...DEFAULT_SETTINGS, ...s }),
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSettings(): Ctx {
  const c = useContext(SettingsContext);
  if (!c) throw new Error("useSettings outside provider");
  return c;
}
