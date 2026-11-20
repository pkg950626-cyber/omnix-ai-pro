import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

type AuthState = { session: Session | null; user: User | null; ready: boolean };
const AuthContext = createContext<AuthState>({ session: null, user: null, ready: false });

/** Mounted once in __root: the single auth-state subscriber for the whole app. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [state, setState] = useState<AuthState>({ session: null, user: null, ready: false });

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (mounted) setState({ session: data.session, user: data.session?.user ?? null, ready: true });
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      setState({ session, user: session?.user ?? null, ready: true });
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      router.invalidate();
      if (event === "SIGNED_OUT") queryClient.clear();
      else queryClient.invalidateQueries();
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [router, queryClient]);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}

export type Plan = Tables<"plans">;
export type Profile = Tables<"profiles">;
export type Account = { profile: Profile; plan: Plan | null; isOwner: boolean };

export const accountQueryKey = ["account"] as const;

/** The signed-in user's profile, plan and owner flag (all read through RLS). */
export function useAccount() {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...accountQueryKey, user?.id],
    enabled: !!user,
    queryFn: async (): Promise<Account> => {
      const uid = user!.id;
      const [{ data: profile, error }, { data: isOwner }] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", uid).single(),
        supabase.rpc("is_owner", { _user_id: uid }),
      ]);
      if (error) throw error;
      const { data: plan } = await supabase.from("plans").select("*").eq("id", profile.plan_id).maybeSingle();
      return { profile, plan, isOwner: !!isOwner };
    },
  });
}

export function useRefreshAccount() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: accountQueryKey });
}

export async function signOut() {
  await supabase.auth.signOut();
}

/** Signed URL for a private file in the media bucket (avatars, generations). */
export async function signedMediaUrl(path: string, expiresIn = 60 * 60) {
  const { data, error } = await supabase.storage.from("media").createSignedUrl(path, expiresIn);
  if (error) throw error;
  return data.signedUrl;
}
