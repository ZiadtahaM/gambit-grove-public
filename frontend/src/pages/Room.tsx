import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Chess } from "chess.js";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Flag, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import BoardStage from "@/components/chess/BoardStage";
import { apiGet, apiPost, errorMessage } from "@/lib/api";
import { useProfile } from "@/lib/useProfile";
import { useSettings } from "@/lib/settings";
import { useSeo } from "@/lib/seo";
import { playSound } from "@/lib/audio";
import type { Room, RoomSeat } from "@/lib/types";
import { storeSeat } from "./Multiplayer";

function readSeat(id: string): { token: string; color: "w" | "b" } | null {
  try {
    return JSON.parse(localStorage.getItem(`gg.room.${id}`) ?? "null");
  } catch {
    return null;
  }
}

export default function RoomPage() {
  const { roomId = "" } = useParams();
  useSeo("Chess Challenge Room", "Join this chess challenge and play live in Gambit Grove.", { noindex: true });
  const qc = useQueryClient();
  const { profile } = useProfile();
  const { settings, update } = useSettings();
  const settingsRef = settings;
  const [seat, setSeat] = useState(() => readSeat(roomId));
  const [name, setName] = useState(settings.guestName);
  const key = ["room", roomId];

  const [live, setLive] = useState(false);
  const room = useQuery({
    queryKey: key,
    queryFn: () => apiGet<Room>(`/rooms/${roomId}`),
    // websocket pushes updates instantly; polling stays as a slow safety net
    refetchInterval: (q) => (q.state.data?.status === "finished" ? false : live ? 10000 : 1500),
  });

  useEffect(() => {
    let ws: WebSocket | null = null;
    let ping: ReturnType<typeof setInterval> | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let closed = false;
    const connect = () => {
      const proto = window.location.protocol === "https:" ? "wss" : "ws";
      ws = new WebSocket(`${proto}://${window.location.host}/api/rooms/${roomId}/ws`);
      ws.onopen = () => {
        setLive(true);
        ping = setInterval(() => ws?.readyState === WebSocket.OPEN && ws.send("ping"), 20000);
      };
      ws.onmessage = (e) => {
        try {
          const r = JSON.parse(e.data) as Room;
          const prev = qc.getQueryData<Room>(["room", roomId]);
          if (prev && r.moves.length > prev.moves.length && settingsRef.sounds) playSound("move");
          qc.setQueryData(["room", roomId], r);
        } catch {
          /* ignore */
        }
      };
      ws.onclose = () => {
        setLive(false);
        clearInterval(ping);
        if (!closed) retry = setTimeout(connect, 2500);
      };
    };
    connect();
    return () => {
      closed = true;
      clearInterval(ping);
      clearTimeout(retry);
      ws?.close();
    };
  }, [roomId, qc]);

  const join = useMutation({
    mutationFn: () => apiPost<RoomSeat>(`/rooms/${roomId}/join`, { name: profile?.display_name || name || "Guest" }),
    onSuccess: (s) => {
      storeSeat(s);
      setSeat({ token: s.token, color: s.color });
      if (!profile) update({ guestName: name });
      qc.setQueryData(key, s.room);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const move = useMutation({
    mutationFn: (uci: string) => apiPost<Room>(`/rooms/${roomId}/move`, { token: seat?.token, uci }),
    onSuccess: (r) => qc.setQueryData(key, r),
    onError: (e) => {
      toast.error(errorMessage(e));
      qc.invalidateQueries({ queryKey: key });
    },
  });

  const resign = useMutation({
    mutationFn: () => apiPost<Room>(`/rooms/${roomId}/resign`, { token: seat?.token }),
    onSuccess: (r) => qc.setQueryData(key, r),
    onError: (e) => toast.error(errorMessage(e)),
  });

  const r = room.data;
  const game = useMemo(() => (r ? new Chess(r.fen) : null), [r]);
  const lastMove = useMemo<[string, string] | null>(() => {
    if (!r?.moves.length) return null;
    try {
      const g = new Chess();
      for (const m of r.moves) g.move(m);
      const h = g.history({ verbose: true });
      const l = h[h.length - 1];
      return [l.from, l.to];
    } catch {
      return null;
    }
  }, [r?.moves]);
  const link = `${window.location.origin}/room/${roomId}`;
  const myTurn = !!(r && seat && r.status === "active" && game?.turn() === seat.color);
  const openSeat = r && r.status === "waiting" && (!r.white || !r.black);

  const onMove = (from: string, to: string, promotion = "q") => {
    if (!game || !myTurn) return false;
    const g = new Chess(game.fen());
    try {
      const mv = g.move({ from, to, promotion });
      if (settings.sounds) playSound(mv.captured ? "capture" : "move");
      qc.setQueryData<Room>(key, { ...r!, fen: g.fen(), moves: [...r!.moves, mv.san] });
      move.mutate(`${mv.from}${mv.to}${mv.promotion ?? ""}`);
      return true;
    } catch {
      return false;
    }
  };

  const copy = () => {
    navigator.clipboard?.writeText(link).then(() => toast.success("Challenge link copied"), () => toast.info(link));
  };

  const resultText = r?.result
    ? `${r.result === "1-0" ? "White wins" : r.result === "0-1" ? "Black wins" : "Draw"} · ${r.result_reason}`
    : null;

  return (
    <div className="mx-auto grid max-w-[1400px] gap-6 px-4 py-8 lg:grid-cols-12 lg:px-6">
      <section className="lg:col-span-8">
        {room.isError ? (
          <div className="rounded-2xl border border-white/10 bg-[#0F1420] p-10 text-center">
            <h1 className="font-heading text-2xl text-white">Room not found</h1>
            <p className="mt-2 text-slate-400">The link may be wrong or the room expired.</p>
            <Link to="/multiplayer" className={buttonVariants({ variant: "outline" }) + " mt-6"}>Back to lounge</Link>
          </div>
        ) : (
          <BoardStage fen={r?.fen ?? new Chess().fen()} orientation={seat?.color ?? "w"} movable={myTurn ? seat!.color : null} onMove={onMove} lastMove={lastMove} />
        )}
      </section>
      <aside className="flex flex-col gap-4 lg:col-span-4">
        <div className="rounded-2xl border border-white/10 bg-[#0F1420] p-5" data-testid="room-info">
          <div className="flex items-center justify-between">
            <h1 className="font-heading text-xl font-semibold text-white">Room <span className="font-mono text-amber-300">{roomId}</span></h1>
            <span className="flex items-center gap-2">
              <span className={live ? "flex items-center gap-1 text-[11px] text-emerald-300" : "flex items-center gap-1 text-[11px] text-slate-500"} data-testid="room-live-indicator">
                <span className={live ? "size-2 animate-pulse rounded-full bg-emerald-400" : "size-2 rounded-full bg-slate-500"} /> {live ? "Live" : "Syncing"}
              </span>
              <Badge variant="outline" data-testid="room-status">{r?.status ?? "…"}</Badge>
            </span>
          </div>
          <div className="mt-4 space-y-2 text-sm">
            <p className="flex justify-between"><span className="text-slate-400">♔ White</span><span className="text-white" data-testid="room-white-player">{r?.white?.name ?? "waiting…"}</span></p>
            <p className="flex justify-between"><span className="text-slate-400">♚ Black</span><span className="text-white" data-testid="room-black-player">{r?.black?.name ?? "waiting…"}</span></p>
          </div>
          {resultText && <p className="mt-4 rounded-lg bg-amber-400/15 px-3 py-2 text-sm text-amber-100" data-testid="room-result">{resultText}</p>}
          {r?.status === "active" && seat && <p className="mt-4 text-sm text-slate-300" data-testid="room-turn">{myTurn ? "Your move." : "Waiting for opponent…"}</p>}
          {!seat && r && !openSeat && <p className="mt-4 text-sm text-slate-400">You're spectating.</p>}
        </div>

        {seat && r?.status === "waiting" && (
          <div className="rounded-2xl border border-sky-400/30 bg-sky-500/10 p-5" data-testid="share-link-card">
            <p className="flex items-center gap-2 text-sm font-medium text-sky-100"><Share2 className="size-4" /> Send this link to your opponent</p>
            <p className="mt-2 break-all font-mono text-xs text-sky-200" data-testid="room-share-link">{link}</p>
            <Button size="sm" className="mt-3" onClick={copy} data-testid="copy-room-link-button"><Copy className="size-4" /> Copy link</Button>
          </div>
        )}

        {!seat && openSeat && (
          <div className="rounded-2xl border border-amber-300/30 bg-amber-400/10 p-5" data-testid="join-room-card">
            <p className="text-sm text-amber-100">{(r.white ?? r.black)?.name} challenged you!</p>
            {!profile && <Input className="mt-3" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" maxLength={30} data-testid="join-name-input" />}
            <Button className="mt-3 w-full bg-amber-400 text-black hover:bg-amber-300" onClick={() => join.mutate()} disabled={join.isPending || (!profile && !name.trim())} data-testid="accept-challenge-button">Accept challenge</Button>
          </div>
        )}

        <div className="rounded-2xl border border-white/10 bg-[#0F1420] p-4 font-mono text-sm" data-testid="room-moves">
          {r?.moves.length ? r.moves.map((m, i) => <span key={i} className="mr-2 inline-block">{i % 2 === 0 && <span className="text-slate-500">{i / 2 + 1}.</span>} {m}</span>) : <span className="text-slate-500">No moves yet.</span>}
        </div>
        {seat && r?.status === "active" && (
          <Button variant="ghost" className="text-red-300" onClick={() => resign.mutate()} data-testid="room-resign-button"><Flag className="size-4" /> Resign</Button>
        )}
      </aside>
    </div>
  );
}
