import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChatWorkspace } from "@/components/chat/chat-workspace";
import { requireSupplier } from "@/lib/session";

export const metadata: Metadata = { title: "AI chat · AgriSync" };

/** One of the supplier's saved AI chats. */
export default async function SupplierChatSessionPage({ params }: { params: Promise<{ chatId: string }> }) {
  await requireSupplier();
  const { chatId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(chatId)) notFound();
  return <ChatWorkspace basePath="/supplier/chat" chatId={chatId} />;
}
