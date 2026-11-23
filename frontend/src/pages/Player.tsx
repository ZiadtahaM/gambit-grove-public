import { useParams, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { buttonVariants } from "@/components/ui/button";
import { apiGet } from "@/lib/api";
import { useSeo } from "@/lib/seo";
import type { PublicProfile } from "@/lib/types";
import { Dossier } from "./Profile";

export default function PlayerPage() {
  const { userId = "" } = useParams();
  const q = useQuery({ queryKey: ["player", userId], queryFn: () => apiGet<PublicProfile>(`/players/${userId}`) });
  useSeo(q.data ? `${q.data.display_name} — Player` : "Player", "A Gambit Grove player profile.");
  return (
    <div className="mx-auto max-w-[1500px] space-y-6 px-4 py-8 lg:px-6">
      {q.isPending && <div className="h-64 animate-pulse rounded-3xl bg-white/5" />}
      {q.isError && (
        <div className="py-16 text-center">
          <h1 className="font-heading text-2xl text-white">Player not found</h1>
          <Link to="/" className={buttonVariants({ variant: "outline" }) + " mt-4"}>Home</Link>
        </div>
      )}
      {q.data && (
        <Dossier name={q.data.display_name} avatar={q.data.avatar_url} house={q.data.house} rating={q.data.rating} xp={q.data.xp} level={q.data.level}
          stats={[{ label: "games", value: q.data.games_played }, { label: "wins", value: q.data.wins }, { label: "badges", value: q.data.achievements.length }, { label: "level", value: q.data.level ?? "—" }]}
          achievements={q.data.achievements} />
      )}
      <Link to="/multiplayer" className={buttonVariants()} data-testid="player-challenge-button">Challenge via link</Link>
    </div>
  );
}
