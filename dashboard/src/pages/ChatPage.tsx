import { ChatHistory } from "../components/chat/ChatHistory";
import { ChatInput } from "../components/chat/ChatInput";
import { ToolTrace } from "../components/chat/ToolTrace";
import { useChat } from "../hooks/useChat";

export function ChatPage() {
  const { messages, events, isStreaming, sendMessage, cancel } = useChat();

  return (
    <div className="flex flex-1 h-screen">
      {/* Chat column */}
      <div className="flex flex-col flex-1 min-w-0">
        <ChatHistory messages={messages} isStreaming={isStreaming} />
        <ChatInput onSend={sendMessage} onCancel={cancel} isStreaming={isStreaming} />
      </div>

      {/* Trace column */}
      <ToolTrace events={events} />
    </div>
  );
}
