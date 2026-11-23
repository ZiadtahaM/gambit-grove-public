import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Contact, Copy, Globe, Link2, Lock, Swords, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiGet, apiPost, errorMessage } from "@/lib/api";
import { useProfile } from "@/lib/useProfile";
import { useSettings } from "@/lib/settings";
import { useSeo } from "@/lib/seo";
import type { Friend, Invite, Room, RoomSeat } from "@/lib/types";

export function storeSeat(seat: RoomSeat) {
  localStorage.setItem(`gg.room.${seat.room.id}`, JSON.stringify({ token: seat.token, color: seat.color }));
}

const COLOR_LABEL: Record<string, string> = { white: "I play White", black: "I play Black", random: "Random colour" };

export default function Multiplayer() {
  useSeo("Multiplayer Chess — Challenge Friends by Link", "Create a chess room, share the challenge link and play friends instantly. Open rooms, friend invites and guest play supported.");
  const navigate = useNavigate();
  const { profile, isSignedIn } = useProfile();
  const { settings, update } = useSettings();
  const [name, setName] = useState(settings.guestName || "");
  const [color, setColor] = useState("white");
  const [isPublic, setIsPublic] = useState(false);
  const [code, setCode] = useState("");
  const [inviteUrl, setInviteUrl] = useState("");
  const displayName = profile?.display_name || name;

  const rooms = useQuery({ queryKey: ["rooms-open"], queryFn: () => apiGet<Room[]>("/rooms"), refetchInterval: 5000 });
  const friends = useQuery({ queryKey: ["friends"], queryFn: () => apiGet<Friend[]>("/friends"), enabled: isSignedIn });

  const create = useMutation({
    mutationFn: () => apiPost<RoomSeat>("/rooms", { name: displayName || "Guest", color, public: isPublic }),
    onSuccess: (seat) => {
      storeSeat(seat);
      if (!profile) update({ guestName: name });
      navigate(`/room/${seat.room.id}`);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const invite = useMutation({
    mutationFn: () => apiPost<Invite>("/invites"),
    onSuccess: (inv) => {
      const url = `${window.location.origin}/invite/${inv.code}`;
      setInviteUrl(url);
      navigator.clipboard?.writeText(url).catch(() => undefined);
      toast.success("Friend invite link copied");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const joinByCode = () => {
    const c = code.trim().split("/").pop();
    if (c) navigate(`/room/${c}`);
  };

  return (
    <div className="mx-auto max-w-[1500px] px-4 py-8 lg:px-6">
      <h1 className="font-heading text-4xl font-bold tracking-tight text-white md:text-5xl">The Match Lounge</h1>
      <p className="mt-2 max-w-2xl text-slate-400">Create a challenge, share the link, and play live — moves sync automatically every couple of seconds. Your friend doesn't need an account.</p>

      <div className="mt-8 grid gap-6 lg:grid-cols-12">
        <section className="rounded-3xl border border-white/10 bg-[#0F1420] p-6 lg:col-span-5" data-testid="create-challenge-card">
          <h2 className="flex items-center gap-2 font-heading text-xl font-semibold text-white"><Swords className="size-5 text-amber-300" /> New challenge</h2>
          <div className="mt-5 space-y-4">
            {!profile && (
              <div className="space-y-1.5">
                <Label htmlFor="mp-name">Your name</Label>
                <Input id="mp-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Rookie Rhea" maxLength={30} data-testid="challenge-name-input" />
              </div>
            )}
            {profile && <p className="text-sm text-slate-300">Playing as <b className="text-white">{profile.display_name}</b></p>}
            <div className="space-y-1.5">
              <Label>Colour</Label>
              <Select value={color} onValueChange={(v: string) => setColor(v)}>
                <SelectTrigger className="w-full" data-testid="challenge-color-select"><SelectValue>{(v) => COLOR_LABEL[v as string]}</SelectValue></SelectTrigger>
                <SelectContent>
                  {Object.entries(COLOR_LABEL).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-300">
              <Checkbox checked={isPublic} onCheckedChange={(c) => setIsPublic(!!c)} data-testid="challenge-public-checkbox" />
              List in open rooms so anyone can join
            </label>
            <Button className="w-full bg-amber-400 text-black hover:bg-amber-300" disabled={create.isPending || (!profile && !name.trim())} onClick={() => create.mutate()} data-testid="create-challenge-button">
              <Link2 className="size-4" /> Create room & get link
            </Button>
          </div>
          <div className="mt-6 border-t border-white/10 pt-5">
            <Label htmlFor="join-code">Have a room code or link?</Label>
            <div className="mt-2 flex gap-2">
              <Input id="join-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. 1deb690c" data-testid="join-code-input" />
              <Button variant="outline" onClick={joinByCode} data-testid="join-code-button">Join</Button>
            </div>
          </div>
        </section>

        <section className="space-y-6 lg:col-span-7">
          <div className="rounded-3xl border border-white/10 bg-[#0F1420] p-6" data-testid="open-rooms-card">
            <h2 className="flex items-center gap-2 font-heading text-xl font-semibold text-white"><Globe className="size-5 text-sky-300" /> Open rooms</h2>
            <div className="mt-4 space-y-2">
              {rooms.isError && <p className="text-sm text-slate-400">Open rooms are unavailable right now.</p>}
              {rooms.data?.length === 0 && <p className="text-sm text-slate-400" data-testid="no-open-rooms">No open rooms right now — be the first to create one, or invite a friend directly.</p>}
              {rooms.data?.map((r) => (
                <div key={r.id} className="flex items-center justify-between rounded-xl bg-white/5 px-4 py-3" data-testid={`open-room-${r.id}`}>
                  <div>
                    <p className="text-sm text-white">{(r.white ?? r.black)?.name} is waiting</p>
                    <p className="font-mono text-xs text-slate-400">room {r.id} · you'd play {r.white ? "Black" : "White"}</p>
                  </div>
                  <Link to={`/room/${r.id}`} className={buttonVariants({ size: "sm" })} data-testid={`join-room-${r.id}`}>Join</Link>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-3xl border border-white/10 bg-[#0F1420] p-6" data-testid="friends-card">
            <h2 className="flex items-center gap-2 font-heading text-xl font-semibold text-white"><Users className="size-5 text-emerald-300" /> Friends</h2>
            {!isSignedIn ? (
              <p className="mt-3 text-sm text-slate-400"><Link to="/sign-in" className="text-sky-400 underline">Sign in</Link> to build a friends list and send invite links.</p>
            ) : (
              <>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button variant="outline" onClick={() => invite.mutate()} disabled={invite.isPending} data-testid="create-invite-button"><UserPlus className="size-4" /> Create friend invite link</Button>
                  {inviteUrl && (
                    <Button variant="ghost" onClick={() => { navigator.clipboard?.writeText(inviteUrl); toast.success("Copied"); }} data-testid="copy-invite-button"><Copy className="size-4" /> Copy</Button>
                  )}
                </div>
                {inviteUrl && <p className="mt-2 break-all font-mono text-xs text-sky-300" data-testid="invite-url">{inviteUrl}</p>}
                <ul className="mt-4 space-y-2">
                  {friends.data?.length === 0 && <li className="text-sm text-slate-400">No friends yet — share an invite link.</li>}
                  {friends.data?.map((f) => (
                    <li key={f.friend_id} className="flex items-center justify-between rounded-xl bg-white/5 px-4 py-2.5" data-testid={`friend-${f.friend_id}`}>
                      <Link to={`/players/${f.friend_id}`} className="text-sm text-white hover:underline">{f.friend_name}</Link>
                      <Button size="sm" variant="secondary" onClick={() => { setColor("white"); setIsPublic(false); create.mutate(); }} data-testid={`challenge-friend-${f.friend_id}`}>Challenge</Button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <div className="mt-5 flex items-start gap-3 rounded-xl border border-dashed border-white/15 p-4 text-sm text-slate-400" data-testid="contact-import-card">
              <Contact className="mt-0.5 size-5 shrink-0" />
              <div>
                <p className="flex items-center gap-1 font-medium text-slate-200"><Lock className="size-3" /> Contact import — not connected</p>
                <p>Importing contacts is only available through an authorized integration (e.g. Google Contacts with your explicit consent). It is not enabled yet; share invite links instead.</p>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
