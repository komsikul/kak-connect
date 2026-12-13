import type { Metadata } from "next";
import { ChatShell } from "./ChatShell";

export const metadata: Metadata = { title: "Chat" };

export default function ChatIndexPage() {
  return <ChatShell slug={null} />;
}
