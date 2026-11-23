import { useRef, useState } from "react";
import { Chess, type Move } from "chess.js";
import BoardStage from "@/components/chess/BoardStage";
import { Button } from "@/components/ui/button";
import { findItem } from "@/data/academy";
import { engine } from "@/lib/useEngine";
import type { Arrow } from "@/lib/chessUtil";

const repository = "https://github.com/amanicsis-gif/gambit-grove-public";
const lesson = findItem("c1-p1");
if (!lesson || lesson.kind !== "puzzle") throw new Error("Demo puzzle is unavailable");

type Mode = "play" | "lesson";

function positionStatus(game: Chess) {
  if (game.isCheckmate()) return game.turn() === "b" ? "Checkmate. You win!" : "Checkmate. The engine wins.";
  if (game.isDraw()) return "Draw.";
  if (game.turn() === "w") return game.inCheck() ? "Your king is in check." : "Your turn. You play White.";
  return "The engine is thinking…";
}

export default function Demo() {
  const game = useRef(new Chess());
  const generation = useRef(0);
  const busy = useRef(false);
  const [mode, setMode] = useState<Mode>("play");
  const [fen, setFen] = useState(game.current.fen());
  const [lastMove, setLastMove] = useState<[string, string] | null>(null);
  const [arrows, setArrows] = useState<Arrow[]>([]);
  const [status, setStatus] = useState(positionStatus(game.current));
  const [retry, setRetry] = useState(false);
  const [solved, setSolved] = useState(false);

  function reset(next: Mode) {
    generation.current++;
    busy.current = false;
    game.current = next === "lesson" ? new Chess(lesson!.fen) : new Chess();
    setMode(next);
    setFen(game.current.fen());
    setLastMove(null);
    setArrows([]);
    setRetry(false);
    setSolved(false);
    setStatus(next === "lesson" ? "Find a checkmate in one move." : positionStatus(game.current));
  }

  function showMove(move: Move) {
    setFen(game.current.fen());
    setLastMove([move.from, move.to]);
    setArrows([]);
  }

  async function reply() {
    if (busy.current) return;
    busy.current = true;
    const token = generation.current;
    setRetry(false);
    setStatus("The engine is thinking…");
    try {
      const answer = await engine.play(game.current.fen(), 2);
      if (token !== generation.current) return;
      if (!answer) throw new Error("No engine move");
      const move = game.current.move(answer);
      showMove(move);
      setStatus(`Engine played ${move.san}. ${positionStatus(game.current)}`);
    } catch {
      if (token !== generation.current) return;
      setRetry(true);
      setStatus("The engine could not move. Try again or start a new game.");
    } finally {
      if (token === generation.current) busy.current = false;
    }
  }

  function onMove(from: string, to: string, promotion?: string) {
    if (busy.current || game.current.turn() !== "w" || game.current.isGameOver()) return false;
    let move: Move;
    try {
      move = game.current.move({ from, to, promotion });
    } catch {
      return false;
    }
    if (mode === "lesson") {
      if (!game.current.isCheckmate()) {
        game.current.undo();
        setStatus("That move is legal. Look for a move that ends the game.");
        return false;
      }
      showMove(move);
      setSolved(true);
      setStatus("Solved! Checkmate.");
      return true;
    }
    showMove(move);
    if (game.current.isGameOver()) setStatus(positionStatus(game.current));
    else void reply();
    return true;
  }

  return (
    <main className="min-h-screen bg-[#0e1714] text-[#f5f2e7]">
      <div className="mx-auto max-w-6xl px-5 py-8 sm:px-10 lg:py-14">
        <header className="mb-8 flex items-center justify-between border-b border-emerald-100/15 pb-5">
          <span className="font-heading text-xl font-semibold tracking-tight">♞ Gambit Grove</span>
          <a className="text-sm text-emerald-200 underline underline-offset-4" href={repository}>View on GitHub</a>
        </header>
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-12">
          <section aria-label="Playable chessboard" className="min-w-0">
            <BoardStage key={mode + generation.current} fen={fen} orientation="w"
              movable={game.current.turn() === "w" && !game.current.isGameOver() ? "w" : null}
              lastMove={lastMove} arrows={arrows} onMove={onMove} showControls={false} />
          </section>
          <section className="min-w-0 space-y-5">
            <h1 className="font-heading text-4xl leading-tight sm:text-5xl">{mode === "play" ? "Play the engine" : "The back rank"}</h1>
            <p className="leading-relaxed text-emerald-50/75">{mode === "play" ? "Pick a white piece, then choose a highlighted square. The engine replies as Black." : "White to move. Find the rook move that checkmates the black king on its back rank."}</p>
            <div className="flex flex-wrap gap-2" aria-label="Choose demo mode">
              <Button variant={mode === "play" ? "default" : "outline"} aria-pressed={mode === "play"} onClick={() => reset("play")}>Play</Button>
              <Button variant={mode === "lesson" ? "default" : "outline"} aria-pressed={mode === "lesson"} onClick={() => reset("lesson")}>Sample lesson</Button>
            </div>
            <div className="rounded-2xl border border-emerald-100/15 bg-emerald-50/5 p-5">
              <p role="status" className="text-base font-medium">{status}</p>
              {solved && <p className="mt-3 text-sm leading-relaxed text-emerald-50/75">The rook covers the back rank. Black’s own pawns block the king’s escape squares.</p>}
              <div className="mt-4 flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => reset(mode)}>{mode === "play" ? "New game" : "Reset lesson"}</Button>
                {retry && <Button onClick={() => void reply()}>Retry engine move</Button>}
                {mode === "lesson" && !solved && <Button variant="ghost" onClick={() => {
                  setArrows([{ from: "a1", to: "a8", color: "#F59E0B" }]);
                  setStatus("Try moving the rook from a1 to a8.");
                }}>Show hint</Button>}
              </div>
            </div>
            <a className="text-sm text-emerald-200 underline underline-offset-4" href={`${repository}/blob/main/docs/start-contributing.md`}>Help improve Gambit Grove</a>
          </section>
        </div>
      </div>
    </main>
  );
}
