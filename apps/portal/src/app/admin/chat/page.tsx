import type { Metadata } from "next";
import { ChatWorkspace } from "@/components/chat/chat-workspace";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "AI chat · AgriSync" };

/** AI chat: the admin's saved chats with the assistant. Opens the most recent one. */
export default async function AdminChatPage() {
  await requireAdmin();
  return <ChatWorkspace basePath="/admin/chat" />;
}
