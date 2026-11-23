import { Routes, Route } from "react-router-dom";
import { SignIn, SignUp } from "@clerk/react";
import ClerkAuthProvider from "@/components/auth/ClerkAuthProvider";
import AppShell from "@/components/layout/AppShell";
import { SettingsProvider } from "@/lib/settings";
import Home from "@/pages/Home";
import Play from "@/pages/Play";
import Academy from "@/pages/Academy";
import AcademyItem from "@/pages/AcademyItem";
import Multiplayer from "@/pages/Multiplayer";
import RoomPage from "@/pages/Room";
import Tournaments from "@/pages/Tournaments";
import ProfilePage from "@/pages/Profile";
import PlayerPage from "@/pages/Player";
import SettingsPage from "@/pages/Settings";
import Help from "@/pages/Help";
import Privacy from "@/pages/Privacy";
import InvitePage from "@/pages/Invite";
import NotFound from "@/pages/NotFound";

function AuthFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto grid min-h-[calc(100vh-4rem)] max-w-6xl items-center gap-10 px-4 py-10 lg:grid-cols-2">
      <div className="hidden flex-col gap-4 lg:flex">
        <span className="text-6xl text-amber-300">♞</span>
        <h1 className="font-heading text-5xl font-bold tracking-tight text-white">Take your seat in the Grove.</h1>
        <p className="max-w-md text-lg text-slate-300">Save Academy progress, earn achievements, challenge friends with a link and qualify for the Graduation Cup.</p>
      </div>
      <div className="flex items-center justify-center">{children}</div>
    </div>
  );
}

export default function App() {
  return (
    <ClerkAuthProvider>
      <SettingsProvider>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="/" element={<Home />} />
            <Route path="/play" element={<Play />} />
            <Route path="/academy" element={<Academy />} />
            <Route path="/academy/:itemId" element={<AcademyItem />} />
            <Route path="/multiplayer" element={<Multiplayer />} />
            <Route path="/room/:roomId" element={<RoomPage />} />
            <Route path="/tournaments" element={<Tournaments />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/players/:userId" element={<PlayerPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/help" element={<Help />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/invite/:code" element={<InvitePage />} />
            <Route path="/sign-in/*" element={<AuthFrame><SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" withSignUp /></AuthFrame>} />
            <Route path="/sign-up/*" element={<AuthFrame><SignUp routing="path" path="/sign-up" signInUrl="/sign-in" /></AuthFrame>} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </SettingsProvider>
    </ClerkAuthProvider>
  );
}
