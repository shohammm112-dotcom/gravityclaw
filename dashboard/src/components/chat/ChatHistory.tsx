import { useEffect, useRef } from "react";
import { ChatMessage } from "./ChatMessage";
import { LoadingSpinner } from "../ui/LoadingSpinner";
import type { ChatMessage as ChatMessageType } from "../../lib/types";

export function ChatHistory({
  messages,
  isStreaming,
}: {
  messages: ChatMessageType[];
  isStreaming: boolean;
}) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isStreaming]);

  return (
    <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
      {messages.length === 0 && !isStreaming && (
        <div className="flex flex-col items-center justify-center h-full text-center">
          <div className="h-16 w-16 rounded-2xl bg-indigo-500/10 flex items-center justify-center mb-4">
            <span className="text-3xl">🦀</span>
          </div>
          <h3 className="text-lg font-medium text-zinc-300">Gravity Claw</h3>
          <p className="text-sm text-zinc-500 mt-1 max-w-sm">
            Ask me anything. I have access to your MCP tools, memory, and more.
          </p>
        </div>
      )}
      {messages.map((msg) => (
        <ChatMessage key={msg.id} message={msg} />
      ))}
      {isStreaming && (
        <div className="flex items-center gap-2 px-4 py-2 text-xs text-zinc-500">
          <LoadingSpinner size="sm" />
          <span>Thinking...</span>
        </div>
      )}
      <div ref={bottomRef} />
    </div>
  );
}
