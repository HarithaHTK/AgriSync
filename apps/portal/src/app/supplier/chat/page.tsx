import type { Metadata } from "next";
import { ChatWorkspace } from "@/components/chat/chat-workspace";
import { requireSupplier } from "@/lib/session";

export const metadata: Metadata = { title: "AI chat · AgriSync" };

/** AI chat: the supplier's saved chats with the assistant. Opens the most recent one. */
export default async function SupplierChatPage() {
  await requireSupplier();
  return <ChatWorkspace basePath="/supplier/chat" />;
}
