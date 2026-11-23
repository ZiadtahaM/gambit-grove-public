import { useSeo } from "@/lib/seo";

const SECTIONS: [string, string][] = [
  ["What we collect", "When you create an account we store your sign-in identity (managed by our authentication provider), a display name and avatar, your Academy progress (lessons, puzzles, XP, achievements, House placement), saved games, friends you accept, tournament registrations and optional synced settings. Guests can play without an account; guest settings stay in your browser's local storage."],
  ["AI tutor & voice", "Messages you send to the tutor, together with the current board position, are processed by an AI language model to generate replies and are stored with an anonymous session id so the conversation has context. Voice recordings are sent for transcription only when you press the microphone, and are not stored after transcription. Spoken replies are generated on request."],
  ["Multiplayer", "Challenge rooms store the names you enter, the moves played and a private seat token kept in your browser. Anyone with a room link can view that game."],
  ["Contacts", "We do not import or access your contacts. Contact import would only ever be offered through an authorized integration with your explicit consent."],
  ["Cookies & storage", "We use essential cookies for sign-in sessions and local storage for preferences and room seats. We do not use advertising trackers."],
  ["WordPress embedding", "When Gambit Grove is embedded on a WordPress site (e.g. IONOS Managed WordPress), the host site's own privacy policy also applies to that page. The embed loads Gambit Grove in an iframe; your Gambit Grove data stays with Gambit Grove."],
  ["Your rights", "You can edit your display name in your profile and manage or delete your account from the account menu. Contact the site operator to request export or deletion of your stored progress."],
];

export default function Privacy() {
  useSeo("Privacy Policy", "How Gambit Grove handles your account, Academy progress, AI tutor messages, voice input and multiplayer data.");
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="font-heading text-4xl font-bold tracking-tight text-white">Privacy Charter</h1>
      <p className="mt-2 font-mono text-xs text-slate-500">Last updated {new Date().getFullYear()}</p>
      <p className="mt-6 leading-relaxed text-slate-300">Gambit Grove is built to teach chess, not to harvest data. This charter explains what we store and why.</p>
      <div className="mt-8 space-y-8">
        {SECTIONS.map(([t, b]) => (
          <section key={t} data-testid={`privacy-${t.toLowerCase().replace(/[^a-z]+/g, "-")}`}>
            <h2 className="font-heading text-xl font-semibold text-white">{t}</h2>
            <p className="mt-2 leading-relaxed text-slate-300">{b}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
