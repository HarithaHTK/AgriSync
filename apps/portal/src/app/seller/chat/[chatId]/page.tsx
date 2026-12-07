import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChatWorkspace } from "@/components/chat/chat-workspace";
import { requireSeller } from "@/lib/session";

export const metadata: Metadata = { title: "AI chat · AgriSync" };

/** One of the seller's saved AI chats. */
export default async function SellerChatSessionPage({ params }: { params: Promise<{ chatId: string }> }) {
  await requireSeller();
  const { chatId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(chatId)) notFound();
  return <ChatWorkspace basePath="/seller/chat" chatId={chatId} />;
}
