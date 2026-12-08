import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChatWorkspace } from "@/components/chat/chat-workspace";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "AI chat · AgriSync" };

/** One of the admin's saved AI chats. */
export default async function AdminChatSessionPage({ params }: { params: Promise<{ chatId: string }> }) {
  await requireAdmin();
  const { chatId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(chatId)) notFound();
  return <ChatWorkspace basePath="/admin/chat" chatId={chatId} />;
}
