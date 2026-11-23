import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Pencil, Swords } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ACHIEVEMENTS, HOUSES, CHAPTERS } from "@/data/academy";
import { apiGet, errorMessage } from "@/lib/api";
import { useProfile, useUpdateProfile } from "@/lib/useProfile";
import { useSeo } from "@/lib/seo";
import { cn } from "@/lib/utils";
import type { Friend, GameRecord } from "@/lib/types";

export function Dossier({ name, avatar, house, rating, xp, level, stats, achievements }: { name: string; avatar: string | null; house: string | null; rating: number; xp: number; level: string | null; stats: { label: string; value: number | string }[]; achievements: string[] }) {
  const h = house ? HOUSES[house] : null;
  return (
    <section className="grid gap-6 rounded-3xl border border-white/10 bg-gradient-to-br from-[#151C2C] to-[#0B0F19] p-6 md:p-8 lg:grid-cols-12" data-testid="player-dossier">
      <div className="flex items-center gap-5 lg:col-span-6">
        {avatar ? <img src={avatar} alt="" className="size-20 rounded-2xl object-cover ring-2 ring-amber-300/40" /> : <div className="grid size-20 place-items-center rounded-2xl bg-white/5 text-4xl">♟</div>}
        <div>
          <h1 className="font-heading text-3xl font-bold tracking-tight text-white" data-testid="profile-name">{name || "Unnamed player"}</h1>
          <p className="text-sm" style={{ color: h?.color ?? "#94A3B8" }} data-testid="profile-house">{h ? `${h.crest} ${h.name}` : "Not yet sorted"}</p>
          {level && <p className="text-xs uppercase tracking-wider text-slate-400">{level}</p>}
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3 lg:col-span-6">
        <div className="rounded-xl bg-white/5 p-3 text-center"><div className="font-mono text-2xl text-amber-300" data-testid="profile-rating">{rating}</div><div className="text-xs text-slate-400">rating</div></div>
        <div className="rounded-xl bg-white/5 p-3 text-center"><div className="font-mono text-2xl text-white" data-testid="profile-xp">{xp}</div><div className="text-xs text-slate-400">XP</div></div>
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl bg-white/5 p-3 text-center"><div className="font-mono text-2xl text-white">{s.value}</div><div className="text-xs text-slate-400">{s.label}</div></div>
        ))}
      </div>
      <div className="lg:col-span-12">
        <h2 className="text-sm font-semibold text-slate-200">Achievements</h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4" data-testid="profile-achievements">
          {Object.entries(ACHIEVEMENTS).map(([id, a]) => {
            const has = achievements.includes(id);
            return (
              <div key={id} className={cn("rounded-xl border p-3", has ? "border-amber-300/40 bg-amber-400/10" : "border-white/5 opacity-50")} data-testid={`achievement-${id}`}>
                <p className={cn("text-sm font-medium", has ? "text-amber-100" : "text-slate-400")}>{has ? "★" : "☆"} {a.label}</p>
                <p className="text-xs text-slate-400">{a.desc}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default function ProfilePage() {
  useSeo("Player Profile", "Your Gambit Grove player profile: rating, House, achievements and game history.", { noindex: true });
  const { profile, isSignedIn, isLoaded, isPending } = useProfile();
  const update = useUpdateProfile();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const games = useQuery({ queryKey: ["games"], queryFn: () => apiGet<GameRecord[]>("/games"), enabled: isSignedIn });
  const friends = useQuery({ queryKey: ["friends"], queryFn: () => apiGet<Friend[]>("/friends"), enabled: isSignedIn });

  if (isLoaded && !isSignedIn) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center" data-testid="profile-signed-out">
        <div className="text-6xl text-amber-300">♚</div>
        <h1 className="mt-4 font-heading text-3xl font-bold text-white">Your player dossier awaits</h1>
        <p className="mt-3 text-slate-400">Sign in to keep your rating, House placement, Academy progress, achievements and friends.</p>
        <div className="mt-6 flex justify-center gap-3">
          <Link to="/sign-in" className={buttonVariants()} data-testid="profile-signin-button">Sign in</Link>
          <Link to="/play" className={buttonVariants({ variant: "outline" })}>Play as guest</Link>
        </div>
      </div>
    );
  }
  if (!profile) return <div className="mx-auto max-w-[1500px] px-4 py-8"><div className="h-64 animate-pulse rounded-3xl bg-white/5" />{!isPending && <p className="mt-4 text-slate-400">Profile unavailable right now.</p>}</div>;

  const lessonsDone = CHAPTERS.flatMap((c) => c.items).filter((i) => profile.completed.includes(i.id)).length;

  return (
    <div className="mx-auto max-w-[1500px] space-y-6 px-4 py-8 lg:px-6">
      <Dossier name={profile.display_name} avatar={profile.avatar_url} house={profile.house} rating={profile.rating} xp={profile.xp} level={profile.level}
        stats={[{ label: "games", value: profile.games_played }, { label: "W / L / D", value: `${profile.wins}/${profile.losses}/${profile.draws}` }, { label: "lessons", value: lessonsDone }, { label: "friends", value: friends.data?.length ?? 0 }]}
        achievements={profile.achievements} />

      <div className="flex flex-wrap items-center gap-2">
        {editing ? (
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); update.mutate({ display_name: name.trim() }, { onSuccess: () => { setEditing(false); toast.success("Name updated"); }, onError: (er) => toast.error(errorMessage(er)) }); }}>
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} data-testid="profile-name-input" />
            <Button type="submit" disabled={!name.trim()} data-testid="profile-name-save">Save</Button>
            <Button type="button" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
          </form>
        ) : (
          <Button variant="outline" onClick={() => { setName(profile.display_name); setEditing(true); }} data-testid="profile-edit-name-button"><Pencil className="size-4" /> Edit display name</Button>
        )}
        <Link to={`/players/${profile.user_id}`} className={buttonVariants({ variant: "ghost" })} data-testid="public-profile-link">View public profile</Link>
      </div>

      <section className="rounded-3xl border border-white/10 bg-[#0F1420] p-6">
        <h2 className="font-heading text-xl font-semibold text-white">Recent games</h2>
        {games.data?.length === 0 ? (
          <p className="mt-3 text-sm text-slate-400">No saved games yet. <Link to="/play" className="text-sky-400 underline"><Swords className="inline size-3" /> Play the engine</Link>.</p>
        ) : (
          <Table className="mt-3" data-testid="games-table">
            <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Result</TableHead><TableHead>Level</TableHead><TableHead>Colour</TableHead><TableHead>Accuracy</TableHead></TableRow></TableHeader>
            <TableBody>
              {games.data?.map((g) => (
                <TableRow key={g.id}>
                  <TableCell className="font-mono text-xs">{new Date(g.created_at).toLocaleDateString()}</TableCell>
                  <TableCell className={cn("capitalize", g.result === "win" ? "text-emerald-300" : g.result === "loss" ? "text-red-300" : "text-slate-300")}>{g.result}{g.endgame_converted ? " ♚" : ""}</TableCell>
                  <TableCell>{g.difficulty}</TableCell>
                  <TableCell>{g.color === "w" ? "White" : "Black"}</TableCell>
                  <TableCell className="font-mono">{g.accuracy ?? "—"}{g.accuracy != null ? "%" : ""}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
    </div>
  );
}
