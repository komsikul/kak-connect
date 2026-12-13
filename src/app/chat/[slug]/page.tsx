import type { Metadata } from "next";
import { ChatShell } from "../ChatShell";

export async function generateMetadata(props: PageProps<"/chat/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  return { title: `#${slug}` };
}

export default async function ChatRoomPage(props: PageProps<"/chat/[slug]">) {
  const { slug } = await props.params;
  return <ChatShell slug={slug} />;
}
