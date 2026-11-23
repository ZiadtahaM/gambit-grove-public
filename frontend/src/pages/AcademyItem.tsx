import { useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Chess } from "chess.js";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2, Lightbulb, RotateCcw, Swords } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import BoardStage from "@/components/chess/BoardStage";
import { CHAPTERS, findItem, type LessonQuiz, type Puzzle } from "@/data/academy";
import { apiPost, errorMessage } from "@/lib/api";
import { useProfile } from "@/lib/useProfile";
import { useSeo } from "@/lib/seo";
import { playSound } from "@/lib/audio";
import { MARK_COLORS, type Arrow } from "@/lib/chessUtil";
import LessonWalkthrough, { type WalkView } from "@/components/academy/LessonWalkthrough";
import { useSettings } from "@/lib/settings";
import type { CompleteIn, Profile, QuizStarIn } from "@/lib/types";

export default function AcademyItem() {
  const { itemId = "" } = useParams();
  return <AcademyItemView key={itemId} itemId={itemId} />;
}

function AcademyItemView({ itemId }: { itemId: string }) {
  const item = findItem(itemId);
  const navigate = useNavigate();
  useSeo(item ? `${item.title} — Academy` : "Academy", item ? (item.kind === "lesson" ? item.body[0] : item.prompt) : "Chess Academy lesson");
  const { isSignedIn, profile } = useProfile();
  const { settings } = useSettings();
  const qc = useQueryClient();
  const [fen, setFen] = useState(item && "fen" in item && item.fen ? item.fen : new Chess().fen());
  const [solved, setSolved] = useState(false);
  const [tries, setTries] = useState(0);
  const [hint, setHint] = useState(0);
  const [last, setLast] = useState<[string, string] | null>(null);
  const [walk, setWalk] = useState<WalkView | null>(null);
  const [quiz, setQuiz] = useState<{ q: LessonQuiz; id: string; tries: number } | null>(null);
  const [guestStars, setGuestStars] = useState<string[]>([]);
  const quizResolve = useRef<((ok: boolean) => void) | null>(null);
  const quizBusy = useRef(false);
  const startQuiz = (q: LessonQuiz, id: string) =>
    new Promise<boolean>((resolve) => {
      quizResolve.current = resolve;
      setQuiz({ q, id, tries: 0 });
    });
  const cancelQuiz = () => {
    quizResolve.current?.(false);
    quizResolve.current = null;
    setQuiz(null);
  };

  const complete = useMutation({
    mutationFn: (b: CompleteIn) => apiPost<Profile>("/academy/complete", b),
    onSuccess: (p, submission) => {
      qc.setQueryData(["me"], p);
      if (p.completed.includes(submission.item_id)) toast.success("Academy progress saved");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const stars = isSignedIn ? (profile?.quiz_stars ?? []) : guestStars;

  if (!item) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="font-heading text-3xl text-white">Scroll not found</h1>
        <Link to="/academy" className={buttonVariants({ variant: "outline" }) + " mt-6"}>Back to Academy</Link>
      </div>
    );
  }

  const chapter = CHAPTERS.find((c) => c.id === item.chapterId)!;
  const idx = chapter.items.findIndex((i) => i.id === item.id);
  const nextItem = chapter.items[idx + 1] ?? CHAPTERS.find((c) => c.number === chapter.number + 1)?.items[0];
  const alreadyDone = profile?.completed.includes(item.id);

  const markDone = (move?: string) => {
    if (isSignedIn) complete.mutate({ item_id: item.id, move });
  };

  const puzzle = item.kind === "puzzle" ? (item as Puzzle) : null;
  const onQuizMove = async (from: string, to: string, promotion: string) => {
    if (!quiz || quizBusy.current) return;
    const resolve = quizResolve.current;
    const g = new Chess(quiz.q.fen);
    let mv;
    try {
      mv = g.move({ from, to, promotion });
    } catch {
      return false;
    }
    const uci = `${mv.from}${mv.to}${mv.promotion ?? ""}`;
    let correct = quiz.q.answers.includes(uci);
    let earnedStar = !isSignedIn && quiz.tries === 0 && !stars.includes(quiz.id);
    if (isSignedIn) {
      quizBusy.current = true;
      try {
        const submission: QuizStarIn = { quiz_id: quiz.id, move: uci };
        const response = await apiPost<{ correct: boolean; profile: Profile }>("/academy/quiz-star", submission);
        qc.setQueryData(["me"], response.profile);
        correct = response.correct;
        earnedStar = !stars.includes(quiz.id) && response.profile.quiz_stars.includes(quiz.id);
      } catch (error) {
        toast.error(errorMessage(error));
        return;
      } finally {
        quizBusy.current = false;
      }
      if (resolve !== quizResolve.current) return;
    }
    if (correct) {
      setWalk({ fen: g.fen(), marks: { [mv.to]: MARK_COLORS.best }, arrows: [] });
      setLast([mv.from, mv.to]);
      if (settings.sounds) playSound("win");
      if (earnedStar) {
        if (!isSignedIn) setGuestStars((previous) => [...previous, quiz.id]);
        toast.success(isSignedIn ? "First try — star earned! +5 XP" : "First try — star earned!");
      } else {
        toast.success("Correct!");
      }
      const r = quizResolve.current;
      quizResolve.current = null;
      setQuiz(null);
      r?.(true);
    } else {
      const tries = quiz.tries + 1;
      setQuiz({ ...quiz, tries });
      if (settings.sounds) playSound("error");
      const a = quiz.q.answers[0];
      if (tries >= 2) setWalk((w) => ({ fen: quiz.q.fen, marks: { [a.slice(0, 2)]: MARK_COLORS.hint }, arrows: tries >= 3 ? [{ from: a.slice(0, 2), to: a.slice(2, 4), color: "#34D399" }] : (w?.arrows ?? []) }));
      toast.error(tries >= 3 ? "Here's the answer — follow the green arrow." : tries >= 2 ? `Hint: ${quiz.q.hint}` : `${mv.san} isn't the move we're looking for — try again.`);
    }
    return false;
  };

  const onMove = (from: string, to: string, promotion = "q") => {
    if (quiz) {
      void onQuizMove(from, to, promotion);
      return false;
    }
    if (!puzzle || solved) return false;
    const g = new Chess(fen);
    let mv;
    try {
      mv = g.move({ from, to, promotion });
    } catch {
      return false;
    }
    const uci = `${mv.from}${mv.to}${mv.promotion ?? ""}`;
    const sol = puzzle.solution;
    if (uci === sol || (sol.length === 4 && uci.startsWith(sol))) {
      setFen(g.fen());
      setLast([mv.from, mv.to]);
      setSolved(true);
      if (settings.sounds) playSound("win");
      toast.success("Solved!");
      markDone(uci);
    } else {
      setTries((n) => n + 1);
      if (settings.sounds) playSound("error");
      toast.error(`${mv.san} isn't it — try again.`);
    }
    return false;
  };

  const marks: Record<string, string> = { ...(walk?.marks ?? {}) };
  const arrows: Arrow[] = [...(walk?.arrows ?? [])];
  const boardFen = walk?.fen ?? fen;
  if (puzzle && hint >= 1) marks[puzzle.solution.slice(0, 2)] = MARK_COLORS.hint;
  if (puzzle && hint >= 2) arrows.push({ from: puzzle.solution.slice(0, 2), to: puzzle.solution.slice(2, 4), color: "#F59E0B" });

  const orientation = (new Chess(quiz ? quiz.q.fen : puzzle ? puzzle.fen : fen).turn() as "w" | "b");

  return (
    <div className="mx-auto grid max-w-[1400px] gap-8 px-4 py-8 lg:grid-cols-12 lg:px-6">
      <div className="lg:col-span-7">
        {("fen" in item && item.fen) || puzzle || walk?.fen ? (
          <BoardStage fen={boardFen} orientation={orientation} movable={quiz ? orientation : puzzle && !solved ? orientation : null} onMove={onMove} lastMove={last} marks={marks} arrows={arrows} />
        ) : (
          <div className="grid aspect-square place-items-center rounded-2xl border border-white/10 bg-[#0F1420] p-8 text-center">
            <div>
              <div className="text-7xl text-amber-300">♜</div>
              <p className="mt-4 text-slate-400">This scroll is theory — practise it on the board below.</p>
            </div>
          </div>
        )}
      </div>
      <div className="flex flex-col gap-5 lg:col-span-5">
        <Link to="/academy" className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-white" data-testid="back-to-academy"><ArrowLeft className="size-4" /> Chapter {chapter.number}: {chapter.title}</Link>
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-amber-300">{item.kind}</p>
          <h1 className="font-heading text-3xl font-bold tracking-tight text-white md:text-4xl" data-testid="academy-item-title">{item.title}</h1>
          {alreadyDone && <p className="mt-2 inline-flex items-center gap-1 text-sm text-emerald-300"><CheckCircle2 className="size-4" /> Completed</p>}
        </div>

        {item.kind === "lesson" ? (
          <div className="space-y-4">
            <LessonWalkthrough lesson={item} stars={stars} onView={setWalk} onQuiz={startQuiz} onQuizCancel={cancelQuiz} onFinish={() => { if (isSignedIn && !alreadyDone) markDone(); else toast.success("Walkthrough finished"); }} />
            {item.body.map((p, i) => (
              <p key={i} className="leading-relaxed text-slate-300">{p}</p>
            ))}
            <div className="flex flex-wrap gap-2 pt-2">
              {item.practiceFen && (
                <Button variant="outline" onClick={() => navigate(`/play?fen=${encodeURIComponent(item.practiceFen!)}&drill=${encodeURIComponent(item.practiceLabel ?? "Practice position")}`)} data-testid="practice-drill-button">
                  <Swords className="size-4" /> {item.practiceLabel}
                </Button>
              )}
              <Button onClick={() => { if (isSignedIn) markDone(); else toast.info("Sign in to save lesson progress"); }} disabled={complete.isPending || !!alreadyDone} className="bg-amber-400 text-black hover:bg-amber-300" data-testid="complete-lesson-button">
                <CheckCircle2 className="size-4" /> {alreadyDone ? "Completed" : "Mark lesson complete"}
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-lg text-slate-200" data-testid="puzzle-prompt">{puzzle!.prompt}</p>
            {solved ? (
              <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/10 p-4 text-emerald-100" data-testid="puzzle-solved">
                <b>Solved!</b> {puzzle!.explain}
              </div>
            ) : (
              <p className="text-sm text-slate-400">Make your move on the board. {tries > 0 && `Attempts: ${tries}`}</p>
            )}
            <div className="flex flex-wrap gap-2">
              {!solved && <Button variant="outline" onClick={() => setHint((h) => Math.min(2, h + 1))} data-testid="puzzle-hint-button"><Lightbulb className="size-4" /> Hint {hint}/2</Button>}
              <Button variant="ghost" onClick={() => { setFen(puzzle!.fen); setSolved(false); setLast(null); setHint(0); }} data-testid="puzzle-reset-button"><RotateCcw className="size-4" /> Reset</Button>
            </div>
            {!isSignedIn && <p className="text-xs text-slate-400"><Link to="/sign-in" className="text-sky-400 underline">Sign in</Link> to save puzzle progress and earn XP.</p>}
          </div>
        )}

        {nextItem && (
          <Link to={`/academy/${nextItem.id}`} className={buttonVariants({ variant: "secondary" }) + " self-start"} data-testid="next-item-button">
            Next: {nextItem.title} →
          </Link>
        )}
      </div>
    </div>
  );
}
