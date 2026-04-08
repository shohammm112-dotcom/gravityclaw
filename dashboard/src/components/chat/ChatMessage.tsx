import { User, Bot } from "lucide-react";
import type { ChatMessage as ChatMessageType } from "../../lib/types";

export function ChatMessage({ message }: { message: ChatMessageType }) {
  const isUser = message.role === "user";

  return (
    <div className={`flex gap-3 ${isUser ? "flex-row-reverse" : ""}`}>
      <div
        className={`h-8 w-8 shrink-0 rounded-lg flex items-center justify-center ${
          isUser ? "bg-zinc-700" : "bg-indigo-500/20"
        }`}
      >
        {isUser ? (
          <User size={16} className="text-zinc-300" />
        ) : (
          <Bot size={16} className="text-indigo-400" />
        )}
      </div>
      <div
        className={`max-w-[80%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
          isUser
            ? "bg-indigo-500/15 text-zinc-200 rounded-tr-sm"
            : "bg-white/5 text-zinc-300 border border-white/5 rounded-tl-sm"
        }`}
      >
        <p className="whitespace-pre-wrap break-words">{message.content}</p>
        <span className="block mt-1.5 text-[10px] text-zinc-600">
          {new Date(message.timestamp).toLocaleTimeString()}
        </span>
      </div>
    </div>
  );
}
