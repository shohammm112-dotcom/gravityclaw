import { useState, useCallback, useRef } from "react";
import { streamChat } from "../lib/sse";
import type { ChatMessage, AgentStreamEvent } from "../lib/types";

export function useChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [events, setEvents] = useState<AgentStreamEvent[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const controllerRef = useRef<AbortController | null>(null);

  const sendMessage = useCallback((text: string) => {
    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: text,
      timestamp: Date.now(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setEvents([]);
    setIsStreaming(true);

    controllerRef.current = streamChat(
      text,
      (event) => {
        setEvents((prev) => [...prev, { ...event, timestamp: Date.now() }]);
        if (event.type === "done" && event.data.reply) {
          const assistantMsg: ChatMessage = {
            id: crypto.randomUUID(),
            role: "assistant",
            content: event.data.reply as string,
            timestamp: Date.now(),
          };
          setMessages((prev) => [...prev, assistantMsg]);
        }
      },
      () => setIsStreaming(false),
      (err) => {
        console.error("Chat error:", err);
        setIsStreaming(false);
      },
    );
  }, []);

  const cancel = useCallback(() => {
    controllerRef.current?.abort();
    setIsStreaming(false);
  }, []);

  return { messages, events, isStreaming, sendMessage, cancel };
}
