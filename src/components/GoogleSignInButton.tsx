"use client";
import { useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { GOOGLE_CLIENT_ID } from "@/lib/config";

type Gis = {
  accounts: {
    id: {
      initialize: (o: Record<string, unknown>) => void;
      renderButton: (el: HTMLElement, o: Record<string, unknown>) => void;
      cancel: () => void;
    };
  };
};
declare global { interface Window { google?: Gis } }

const SRC = "https://accounts.google.com/gsi/client";

function loadGis(): Promise<Gis> {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.id) return resolve(window.google);
    let s = document.querySelector<HTMLScriptElement>(`script[src="${SRC}"]`);
    if (!s) {
      s = document.createElement("script");
      s.src = SRC; s.async = true; s.defer = true;
      document.head.appendChild(s);
    }
    s.addEventListener("load", () => (window.google ? resolve(window.google) : reject(new Error("gis"))));
    s.addEventListener("error", () => reject(new Error("gis")));
    setTimeout(() => reject(new Error("timeout")), 10000);
  });
}

async function makeNonce(): Promise<[raw: string, hashed: string]> {
  const raw = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  const hashed = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
  return [raw, hashed];
}

/**
 * Tombol resmi "Login dengan Google" (Google Identity Services).
 * Token dari Google langsung ditukar ke Supabase (signInWithIdToken), jadi layar Google
 * menampilkan alamat situs ini. Bila gagal dimuat, `onUnavailable` dipanggil agar tombol lama dipakai.
 */
export function GoogleSignInButton({ supabase, onError, onUnavailable }: {
  supabase: SupabaseClient; onError: (msg: string) => void; onUnavailable: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) { onUnavailable(); return; }
    let alive = true;
    (async () => {
      try {
        const [g, [raw, hashed]] = await Promise.all([loadGis(), makeNonce()]);
        if (!alive || !box.current) return;
        g.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          nonce: hashed,
          ux_mode: "popup",
          itp_support: true,
          use_fedcm_for_button: true,
          callback: async (resp: { credential?: string }) => {
            if (!resp.credential) return onError("Login Google dibatalkan.");
            const { error } = await supabase.auth.signInWithIdToken({ provider: "google", token: resp.credential, nonce: raw });
            if (error) onError(error.message);
          },
        });
        g.accounts.id.renderButton(box.current, {
          type: "standard", theme: "outline", size: "large", shape: "pill", text: "continue_with",
          logo_alignment: "center", locale: "id", width: Math.min(box.current.offsetWidth || 320, 400),
        });
        setReady(true);
      } catch {
        if (alive) onUnavailable();
      }
    })();
    return () => { alive = false; window.google?.accounts?.id?.cancel(); };
  }, [supabase, onError, onUnavailable]);

  return (
    <div className="relative mt-6 flex min-h-12 w-full justify-center">
      {/* color-scheme light: tanpa ini iframe Google diberi latar putih kotak saat tema gelap */}
      <div ref={box} className="w-full max-w-[400px] overflow-hidden rounded-full" style={{ colorScheme: "light" }} />
      {!ready && <div className="skeleton absolute h-12 w-full max-w-[400px] rounded-full" aria-hidden />}
    </div>
  );
}
