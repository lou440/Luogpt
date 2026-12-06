import ChatApp from "@/components/ChatApp";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ c?: string | string[] }> }) {
  const sp = await searchParams;
  const id = typeof sp.c === "string" ? sp.c : null;
  return <ChatApp initialConversationId={id} />;
}
