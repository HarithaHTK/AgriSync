import type { Metadata } from "next";
import { ChatWorkspace } from "@/components/chat/chat-workspace";
import { requireSeller } from "@/lib/session";

export const metadata: Metadata = { title: "AI chat · AgriSync" };

/** AI chat: the seller's saved chats with the assistant. Opens the most recent one. */
export default async function SellerChatPage() {
  await requireSeller();
  return <ChatWorkspace basePath="/seller/chat" />;
}
