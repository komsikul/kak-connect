"use client";
import { useCallback, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { PublicProfile } from "@/lib/types";

/** Cache profil publik (nama + avatar) agar tidak diambil berulang. */
export function useProfiles(supabase: SupabaseClient | null) {
  const [profiles, setProfiles] = useState<Record<string, PublicProfile>>({});
  const pending = useRef(new Set<string>());
  const known = useRef<Record<string, PublicProfile>>({});

  const ensure = useCallback(
    async (ids: Array<string | null | undefined>) => {
      if (!supabase) return;
      const need = Array.from(new Set(ids.filter((x): x is string => Boolean(x)))).filter(
        (id) => !known.current[id] && !pending.current.has(id),
      );
      if (need.length === 0) return;
      need.forEach((id) => pending.current.add(id));
      const { data } = await supabase.from("profile_public").select("*").in("id", need);
      need.forEach((id) => pending.current.delete(id));
      if (data) {
        const map = Object.fromEntries((data as PublicProfile[]).map((p) => [p.id, p]));
        known.current = { ...known.current, ...map };
        setProfiles((prev) => ({ ...prev, ...map }));
      }
    },
    [supabase],
  );

  const invalidate = useCallback((id: string) => {
    delete known.current[id];
  }, []);

  return { profiles, ensure, invalidate };
}
