import type { Metadata } from "next";
import { ProfileEditor } from "./ProfileEditor";

export const metadata: Metadata = { title: "Profil Saya", robots: { index: false } };

export default function ProfilePage() {
  return (
    <main className="pb-safe mx-auto max-w-2xl px-4 py-8">
      <ProfileEditor />
    </main>
  );
}
