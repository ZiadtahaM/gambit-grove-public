import { useCallback, useRef, useState } from "react";
import { ApiError, apiStream } from "@/lib/api";
import { speak } from "@/lib/audio";
import { parseTutorTags } from "@/lib/coach";
import type { Arrow } from "@/lib/chessUtil";
import { useSettings } from "@/lib/settings";
import { TUTORS } from "@/data/academy";

export interface TutorAction {
  label: string;
  testid: string;
  run: () => void;
}

export interface TutorMsg {
  id: string;
  role: "student" | "tutor" | "note";
  text: string;
  tone?: "best" | "good" | "inaccuracy" | "blunder" | "info" | "win";
  actions?: TutorAction[];
  arrows?: Arrow[];
  squares?: string[];
}

export interface Annotation {
  arrows: Arrow[];
  squares: string[];
}

function sid() {
  return `tutor-${Math.random().toString(36).slice(2, 10)}-${Date.now().toString(36)}`;
}

export function useTutor(onAnnotate?: (a: Annotation) => void) {
  const { settings } = useSettings();
  const [messages, setMessages] = useState<TutorMsg[]>(() => [
    { id: "greet", role: "tutor", text: TUTORS[settings.personality]?.greeting ?? TUTORS.sophia_mentor.greeting },
  ]);
  const [streaming, setStreaming] = useState(false);
  const sessionRef = useRef(crypto.randomUUID());
  const annotateRef = useRef(onAnnotate);
  annotateRef.current = onAnnotate;

  const addNote = useCallback((text: string, tone: TutorMsg["tone"] = "info", actions?: TutorAction[]) => {
    setMessages((m) => [...m, { id: sid(), role: "note", text, tone, actions }]);
  }, []);

  const send = useCallback(
    async (text: string, ctx: { fen: string; pgn: string; engineNote: string }, opts: { silentStudent?: boolean; display?: string; speak?: boolean } = {}) => {
      const tutorId = sid();
      setMessages((m) => [
        ...m,
        ...(opts.silentStudent ? [] : [{ id: sid(), role: "student" as const, text: opts.display ?? text }]),
        { id: tutorId, role: "tutor" as const, text: "" },
      ]);
      setStreaming(true);
      try {
        const full = await apiStream(
          "/tutor/chat",
          { session_id: sessionRef.current, personality: settings.personality, mode: settings.coachMode, fen: ctx.fen, pgn: ctx.pgn, message: text, engine_note: ctx.engineNote },
          (chunk) => setMessages((m) => m.map((x) => (x.id === tutorId ? { ...x, text: x.text + chunk } : x))),
        );
        const { clean, arrows, squares } = parseTutorTags(full);
        setMessages((m) => m.map((x) => (x.id === tutorId ? { ...x, text: clean, arrows, squares } : x)));
        if (arrows.length || squares.length) annotateRef.current?.({ arrows, squares });
        if ((settings.voiceReplies || opts.speak) && clean.trim()) {
          speak(clean, TUTORS[settings.personality]?.voice ?? "nova").catch(() => undefined);
        }
      } catch (error) {
        const text = error instanceof ApiError && error.status === 401
          ? "Sign in to chat with the tutor. You can still use engine hints."
          : error instanceof ApiError && error.status === 429
            ? "You've reached the tutor and voice usage limit. Try again later."
            : "I couldn't reach the tutor right now. The engine notes above still apply — try again in a moment.";
        setMessages((m) => m.map((x) => x.id === tutorId ? { ...x, text } : x));
      } finally {
        setStreaming(false);
      }
    },
    [settings.personality, settings.coachMode, settings.voiceReplies],
  );

  const reset = useCallback(() => {
    sessionRef.current = crypto.randomUUID();
    setMessages([{ id: "greet", role: "tutor", text: TUTORS[settings.personality]?.greeting ?? "" }]);
  }, [settings.personality]);

  return { messages, streaming, send, addNote, reset };
}
