"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { getSupabase } from "@/lib/supabase/client";

export type MyProfile = {
  id: string;
  display_name: string;
  avatar_mode: "google" | "upload" | "initials";
  google_avatar_url: string | null;
  uploaded_avatar_path: string | null;
  bio: string | null;
  profile_visibility: "public" | "private";
  is_suspended: boolean;
};

type AuthState = {
  supabase: SupabaseClient | null;
  user: User | null;
  profile: MyProfile | null;
  roles: string[];
  loading: boolean;
  refresh: () => Promise<void>;
  hasRole: (...r: string[]) => boolean;
};

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const supabase = getSupabase();
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<MyProfile | null>(null);
  const [roles, setRoles] = useState<string[]>([]);
  const [loading, setLoading] = useState(Boolean(supabase));

  const load = useCallback(
    async (u: User | null) => {
      if (!supabase || !u) {
        setProfile(null);
        setRoles([]);
        setLoading(false);
        return;
      }
      const [p, r] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", u.id).maybeSingle(),
        supabase.rpc("my_roles"),
      ]);
      setProfile((p.data as MyProfile) ?? null);
      setRoles(Array.isArray(r.data) ? (r.data as string[]) : []);
      setLoading(false);
    },
    [supabase],
  );

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user);
      load(data.user);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      const u = session?.user ?? null;
      setUser(u);
      // Hindari memanggil Supabase langsung di dalam callback (bisa deadlock).
      setTimeout(() => load(u), 0);
    });
    return () => sub.subscription.unsubscribe();
  }, [supabase, load]);

  const value = useMemo<AuthState>(
    () => ({
      supabase,
      user,
      profile,
      roles,
      loading,
      refresh: () => load(user),
      hasRole: (...r) => roles.includes("superadmin") || r.some((x) => roles.includes(x)),
    }),
    [supabase, user, profile, roles, loading, load],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth harus di dalam AuthProvider");
  return v;
}

/** Anggota resmi = role member atau lebih tinggi (bukan admin_it saja). */
export function isMemberLevel(roles: string[]) {
  return roles.some((r) => ["member", "mentor", "moderator", "pengurus", "superadmin"].includes(r));
}
