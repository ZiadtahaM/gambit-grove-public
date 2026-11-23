import { useEffect } from "react";
import { useAuth, useUser } from "@clerk/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiPut } from "@/lib/api";
import type { Profile, ProfileUpdate } from "@/lib/types";

/** The signed-in player's profile (null for guests). */
export function useProfile() {
  const { isSignedIn, isLoaded } = useAuth();
  const q = useQuery({
    queryKey: ["me"],
    queryFn: () => apiGet<Profile>("/me"),
    enabled: isLoaded && !!isSignedIn,
    staleTime: 30_000,
  });
  return { ...q, profile: isSignedIn ? q.data ?? null : null, isSignedIn: !!isSignedIn, isLoaded };
}

export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: ProfileUpdate) => apiPut<Profile>("/me", body),
    onSuccess: (p) => qc.setQueryData(["me"], p),
  });
}

/** Fill display name / avatar from the Clerk account the first time a profile is created. */
export function ProfileSync() {
  const { user } = useUser();
  const { profile } = useProfile();
  const update = useUpdateProfile();
  const needs = !!profile && !profile.display_name && !!user;
  useEffect(() => {
    if (!needs || update.isPending || !user) return;
    const name = user.fullName || user.username || user.primaryEmailAddress?.emailAddress?.split("@")[0] || "Player";
    update.mutate({ display_name: name.slice(0, 40), avatar_url: user.imageUrl });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needs]);
  return null;
}
