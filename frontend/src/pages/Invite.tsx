import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { apiGet, apiPost, errorMessage } from "@/lib/api";
import { useProfile } from "@/lib/useProfile";
import { useSeo } from "@/lib/seo";
import type { Friend, Invite } from "@/lib/types";

export default function InvitePage() {
  const { code = "" } = useParams();
  useSeo("You're invited to Gambit Grove", "A friend invited you to play chess at Gambit Grove.", { noindex: true });
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { isSignedIn } = useProfile();
  const inv = useQuery({ queryKey: ["invite", code], queryFn: () => apiGet<Invite>(`/invites/${code}`) });
  const accept = useMutation({
    mutationFn: () => apiPost<Friend>(`/invites/${code}/accept`),
    onSuccess: (f) => {
      qc.invalidateQueries({ queryKey: ["friends"] });
      toast.success(`You and ${f.friend_name} are now friends`);
      navigate("/multiplayer");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <div className="mx-auto max-w-lg px-4 py-24 text-center" data-testid="invite-page">
      <div className="text-6xl text-amber-300">♞</div>
      {inv.isError ? (
        <h1 className="mt-4 font-heading text-3xl text-white">This invite link is invalid</h1>
      ) : (
        <>
          <h1 className="mt-4 font-heading text-3xl font-bold text-white" data-testid="invite-title">{inv.data ? `${inv.data.inviter_name} invited you` : "Loading invite…"}</h1>
          <p className="mt-3 text-slate-400">Accept to become friends, challenge each other by link and follow each other's progress.</p>
          <div className="mt-6 flex justify-center gap-3">
            {isSignedIn ? (
              <Button onClick={() => accept.mutate()} disabled={accept.isPending || !inv.data} className="bg-amber-400 text-black hover:bg-amber-300" data-testid="accept-invite-button">Accept invite</Button>
            ) : (
              <Link to="/sign-up" className={buttonVariants()} data-testid="invite-signup-button">Sign up to accept</Link>
            )}
            <Link to="/play" className={buttonVariants({ variant: "outline" })}>Just play</Link>
          </div>
        </>
      )}
    </div>
  );
}
