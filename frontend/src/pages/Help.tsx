import { Link } from "react-router-dom";
import { useSeo } from "@/lib/seo";

const SECTIONS = [
  { id: "rules", title: "Chess basics", items: [
    ["How pieces move", "King one square any direction; Queen any distance in straight lines and diagonals; Rook straight lines; Bishop diagonals; Knight an L-shape and can jump; Pawns forward one (two from the start), capture diagonally."],
    ["Special moves", "Castling (king two squares toward a rook, rook hops over), en passant, and promotion — pawns reaching the last rank promote (Gambit Grove auto-promotes to a queen)."],
    ["Game endings", "Checkmate wins. Stalemate, threefold repetition, the 50-move rule and insufficient material are draws."],
  ] },
  { id: "playing", title: "Playing in the chamber", items: [
    ["Moving", "Tap a piece then a highlighted square, or drag the piece onto its square — in both 2D and 3D. In 2D, every square is also a keyboard-focusable button — use Tab and Enter."],
    ["Promotion", "When a pawn reaches the last row you choose a Queen, Rook, Bishop or Knight."],
    ["Threat spotlight", "Press Threats above the board to outline in red every one of your pieces that is under attack."],
    ["3D & 2D", "Toggle above the board. In 3D, drag to orbit, scroll/pinch to zoom, and choose a camera preset: Classic, Opponent side, Top-down or Cinematic orbit."],
    ["Hints", "Hints are progressive: 1) which piece, 2) where it goes, 3) the move with an explanation. “Show me” animates the engine's best line, then returns to your game."],
    ["Rewind & retry", "Rewind takes back your last move. Click any move in the list to view it, then “Retry from here”. The post-game review lists key moments with one-click retries."],
    ["Annotations", "After each move: green = best, blue = good, amber = inaccuracy, red = blunder. A green arrow shows the stronger move."],
    ["Winning positions", "When the engine sees you ahead by 3+ pawns, a gold banner appears with conversion advice. Converting a winning endgame earns the Converter achievement."],
  ] },
  { id: "tutor", title: "Your AI tutor", items: [
    ["Personalities", "Magnus (tactics), Lady Sophia (principles), Archon Neon (endgames). Switch any time from the tutor panel."],
    ["Coaching modes", "Guided explains proactively, Balanced nudges and speaks up on blunders, Independent stays quiet unless asked."],
    ["Voice", "Press the microphone to speak, press again to send. Turn on the speaker icon to hear replies. Voice requires microphone permission."],
  ] },
  { id: "academy", title: "Academy & tournaments", items: [
    ["The Sorting", "Nine questions place you in a House and suggest a starting chapter. Retake it any time."],
    ["Narrated lessons", "Every lesson has a guided walkthrough: your tutor speaks each step aloud while arrows and highlights appear on the board. Pause, go back or mute anytime."],
    ["Progress", "Signed-in players save lessons, puzzles, XP and achievements. Each chapter unlocks the next."],
    ["Graduation Cup", "Complete the Sorting to register. If fewer than the minimum register, the cup rolls over a week and your seat is kept."],
  ] },
  { id: "multiplayer", title: "Multiplayer", items: [
    ["Challenge links", "Create a room and share the link — your opponent joins with just a name. Moves sync every ~1.5 seconds."],
    ["Friends", "Signed-in players can create invite links; accepting one adds each other as friends."],
  ] },
  { id: "wordpress", title: "WordPress / IONOS integration", items: [
    ["Embedding", "Go to Settings → Embed and copy the iframe code into a Custom HTML block on your IONOS Managed WordPress page. Add ?embed=1 to hide the header/footer."],
    ["Linking", "You can also link menu items directly to /play, /academy or /multiplayer."],
  ] },
];

const KEYS = [["Tab / Shift+Tab", "Move between squares (2D)"], ["Enter / Space", "Select piece / target square"], ["Drag", "Orbit camera (3D)"], ["Scroll / pinch", "Zoom (3D)"]];

export default function Help() {
  useSeo("Help & Chess Guide", "How to play chess in Gambit Grove: rules, hints, rewinds, AI tutor modes, the Academy, multiplayer links and WordPress embedding.");
  return (
    <div className="mx-auto grid max-w-[1300px] gap-10 px-4 py-10 lg:grid-cols-12 lg:px-6">
      <nav className="lg:col-span-3" aria-label="Help sections">
        <div className="sticky top-24 space-y-1">
          {SECTIONS.map((s) => <a key={s.id} href={`#${s.id}`} className="block rounded-md px-3 py-1.5 text-sm text-slate-400 transition-colors duration-150 hover:bg-white/5 hover:text-white" data-testid={`help-nav-${s.id}`}>{s.title}</a>)}
        </div>
      </nav>
      <div className="space-y-12 lg:col-span-9">
        <header>
          <h1 className="font-heading text-4xl font-bold tracking-tight text-white md:text-5xl">Knowledge Scrolls</h1>
          <p className="mt-3 text-slate-400">Everything you need to play, learn and teach in the Grove. Still stuck? Ask your tutor in the <Link to="/play" className="text-sky-400 underline">game chamber</Link>.</p>
        </header>
        {SECTIONS.map((s) => (
          <section key={s.id} id={s.id} className="scroll-mt-24">
            <h2 className="font-heading text-2xl font-semibold text-white">{s.title}</h2>
            <dl className="mt-4 space-y-4">
              {s.items.map(([t, d]) => (
                <div key={t} className="rounded-2xl border border-white/10 bg-[#0F1420] p-5">
                  <dt className="font-medium text-amber-200">{t}</dt>
                  <dd className="mt-1 leading-relaxed text-slate-300">{d}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        <section>
          <h2 className="font-heading text-2xl font-semibold text-white">Controls</h2>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {KEYS.map(([k, d]) => <div key={k} className="flex justify-between rounded-xl bg-white/5 px-4 py-3 text-sm"><kbd className="font-mono text-amber-200">{k}</kbd><span className="text-slate-300">{d}</span></div>)}
          </div>
        </section>
      </div>
    </div>
  );
}
