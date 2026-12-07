import type { Metadata } from "next";
import { ChatWorkspace } from "@/components/chat/chat-workspace";
import { requireBuyer } from "@/lib/session";

export const metadata: Metadata = { title: "AI chat · AgriSync" };

/** AI chat: the buyer's saved chats with the assistant. Opens the most recent one. */
export default async function BuyerChatPage() {
  await requireBuyer();
  return <ChatWorkspace basePath="/dashboard/chat" />;
}
