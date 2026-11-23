import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { CalendarClock, Info, Trophy, Users } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { apiGet, apiPost, errorMessage } from "@/lib/api";
import { useProfile } from "@/lib/useProfile";
import { useSeo } from "@/lib/seo";
import { HOUSES } from "@/data/academy";
import type { Tournament } from "@/lib/types";

export default function Tournaments() {
  useSeo("Graduation Tournaments", "Academy graduates compete in the Graduation Cup — a weekly rapid chess tournament with fair handling when player counts are low.");
  const { profile, isSignedIn } = useProfile();
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ["tournaments"], queryFn: () => apiGet<Tournament[]>("/tournaments") });
  const act = useMutation({
    mutationFn: ({ id, action }: { id: string; action: "register" | "withdraw" }) => apiPost<Tournament>(`/tournaments/${id}/${action}`),
    onSuccess: (_t, v) => {
      qc.invalidateQueries({ queryKey: ["tournaments"] });
      toast.success(v.action === "register" ? "You're registered!" : "Withdrawn");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <div>
      <section className="relative isolate overflow-hidden">
        <img src="https://images.unsplash.com/photo-1714583173985-fa58ef40c8d4?crop=entropy&cs=srgb&fm=jpg&q=80&w=1600" alt="Tournament stage lights" className="absolute inset-0 -z-10 h-full w-full object-cover opacity-30" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-b from-[#090B10]/70 to-[#090B10]" />
        <div className="mx-auto max-w-[1500px] px-4 py-14 lg:px-6">
          <p className="font-mono text-xs tracking-widest text-amber-300">THE ARENA</p>
          <h1 className="mt-2 font-heading text-4xl font-bold tracking-tight text-white md:text-5xl">Graduation Tournaments</h1>
          <p className="mt-3 max-w-2xl text-slate-300">Finish your Academy chapters, then prove it over the board. Brackets are built when enough graduates register.</p>
        </div>
      </section>
      <div className="mx-auto max-w-[1500px] space-y-6 px-4 lg:px-6">
        {list.isPending && <div className="h-48 animate-pulse rounded-3xl bg-white/5" />}
        {list.isError && <p className="text-slate-400">Tournaments are unavailable right now.</p>}
        {list.data?.map((t) => {
          const joined = !!profile && t.entrants.some((e) => e.user_id === profile.user_id);
          const pct = Math.min(100, (t.entrants.length / t.min_players) * 100);
          const low = t.entrants.length < t.min_players;
          return (
            <article key={t.id} className="grid gap-6 rounded-3xl border border-white/10 bg-[#0F1420] p-6 md:p-8 lg:grid-cols-12" data-testid={`tournament-${t.id}`}>
              <div className="lg:col-span-7">
                <div className="flex items-center gap-2">
                  <Trophy className="size-6 text-amber-300" />
                  <h2 className="font-heading text-2xl font-bold text-white">{t.name}</h2>
                  <Badge variant="outline" className="capitalize">{t.status}</Badge>
                </div>
                <p className="mt-2 text-slate-300">{t.description}</p>
                <p className="mt-3 flex items-center gap-2 font-mono text-sm text-slate-300"><CalendarClock className="size-4" /> {new Date(t.starts_at).toLocaleString()}</p>
                <p className="mt-2 text-sm text-slate-400">{t.eligibility}</p>
                <div className="mt-5">
                  <div className="flex justify-between text-xs text-slate-400"><span><Users className="mr-1 inline size-3" />{t.entrants.length} registered</span><span>min {t.min_players} · max {t.max_players}</span></div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-gradient-to-r from-amber-400 to-amber-600 transition-[width] duration-500" style={{ width: `${pct}%` }} data-testid="tournament-fill-bar" /></div>
                </div>
                {low && (
                  <div className="mt-4 flex gap-2 rounded-xl border border-sky-400/30 bg-sky-500/10 p-3 text-sm text-sky-100" data-testid="low-count-notice">
                    <Info className="mt-0.5 size-4 shrink-0" />
                    <span>Needs {t.min_players - t.entrants.length} more player{t.min_players - t.entrants.length === 1 ? "" : "s"}. {t.low_count_plan}</span>
                  </div>
                )}
                <div className="mt-5 flex flex-wrap gap-2">
                  {!isSignedIn ? (
                    <Link to="/sign-in" className={buttonVariants()} data-testid="tournament-signin-button">Sign in to register</Link>
                  ) : !profile?.house ? (
                    <Link to="/academy" className={buttonVariants({ variant: "outline" })} data-testid="tournament-sorting-button">Complete the Sorting to qualify</Link>
                  ) : joined ? (
                    <Button variant="outline" onClick={() => act.mutate({ id: t.id, action: "withdraw" })} disabled={act.isPending} data-testid="tournament-withdraw-button">Withdraw</Button>
                  ) : (
                    <Button className="bg-amber-400 text-black hover:bg-amber-300" onClick={() => act.mutate({ id: t.id, action: "register" })} disabled={act.isPending} data-testid="tournament-register-button">Register</Button>
                  )}
                  <Link to="/play?drill=Tournament%20warm-up" className={buttonVariants({ variant: "ghost" })} data-testid="tournament-practice-button">Practice vs sparring bot</Link>
                </div>
              </div>
              <div className="lg:col-span-5">
                <h3 className="text-sm font-semibold text-slate-200">Entrants</h3>
                <ul className="mt-3 space-y-2" data-testid="tournament-entrants">
                  {t.entrants.length === 0 && <li className="text-sm text-slate-400">No entrants yet — seats are open.</li>}
                  {t.entrants.map((e, i) => (
                    <li key={e.user_id} className="flex items-center justify-between rounded-lg bg-white/5 px-3 py-2 text-sm">
                      <span className="text-white">{i + 1}. {e.name}</span>
                      {e.house && <span style={{ color: HOUSES[e.house]?.color }}>{HOUSES[e.house]?.crest}</span>}
                    </li>
                  ))}
                  {[...Array(Math.max(0, t.min_players - t.entrants.length))].map((_, i) => (
                    <li key={`open-${i}`} className="rounded-lg border border-dashed border-white/10 px-3 py-2 text-sm text-slate-500">Open seat</li>
                  ))}
                </ul>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
