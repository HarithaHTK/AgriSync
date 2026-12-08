import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChatWorkspace } from "@/components/chat/chat-workspace";
import { requireBuyer } from "@/lib/session";

export const metadata: Metadata = { title: "AI chat · AgriSync" };

/** One of the buyer's saved AI chats. */
export default async function BuyerChatSessionPage({ params }: { params: Promise<{ chatId: string }> }) {
  await requireBuyer();
  const { chatId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(chatId)) notFound();
  return <ChatWorkspace basePath="/dashboard/chat" chatId={chatId} />;
}
