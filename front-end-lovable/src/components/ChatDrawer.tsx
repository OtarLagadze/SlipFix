import { useState, useRef, useEffect } from "react";
import { MessageCircle, X, Minimize2, Maximize2 } from "lucide-react";
import { Button } from "./ui/button";
import { cn } from "@/lib/utils";
import { CalendarEvent } from "@/hooks/useCalendarEvents";
import { toast } from "sonner";

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
}

interface ChatDrawerProps {
  events?: CalendarEvent[];
  onAddEvent?: (event: { title: string; startHour: number; startMinute: number; durationMinutes: number; priority?: number; date?: Date; addToGoogle?: boolean }) => void;
  onUpdateEvent?: (title: string, updates: Partial<CalendarEvent>) => void;
  onDeleteEvent?: (title: string) => void;
}

const INITIAL_MESSAGE: Message = {
  id: "welcome",
  role: "assistant",
  content: `Hello! I'm Slipfix. I can add, update, or remove events from your schedule. Just tell me what you need!`,
  timestamp: new Date(),
};

const SUGGESTIONS = [
  "What's on my schedule?",
  "Add a meeting at 2pm",
  "Remove the first task",
];

const CHAT_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/slipfix-chat`;

// Simple message component
const ChatMessageItem = ({ message }: { message: Message }) => (
  <div className={cn(
    "flex",
    message.role === "user" ? "justify-end" : "justify-start"
  )}>
    <div className={cn(
      "max-w-[85%] rounded-xl px-3 py-2 text-sm",
      message.role === "user" 
        ? "bg-primary text-primary-foreground" 
        : "bg-muted"
    )}>
      <p className="whitespace-pre-wrap">{message.content}</p>
    </div>
  </div>
);

// Simple input component
const ChatInputField = ({ onSend, isLoading, suggestions }: { 
  onSend: (msg: string) => void; 
  isLoading: boolean;
  suggestions: string[];
}) => {
  const [input, setInput] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (input.trim() && !isLoading) {
      onSend(input.trim());
      setInput("");
    }
  };

  return (
    <div className="border-t border-border p-3 bg-card">
      {suggestions.length > 0 && (
        <div className="flex gap-2 mb-2 flex-wrap">
          {suggestions.map((s) => (
            <button
              key={s}
              onClick={() => onSend(s)}
              className="text-xs px-2.5 py-1 rounded-full bg-muted hover:bg-muted/80 transition-colors"
            >
              {s}
            </button>
          ))}
        </div>
      )}
      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask Slipfix..."
          className="flex-1 bg-muted rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20"
          disabled={isLoading}
        />
        <Button type="submit" size="sm" disabled={!input.trim() || isLoading}>
          Send
        </Button>
      </form>
    </div>
  );
};

export function ChatDrawer({ events = [], onAddEvent, onUpdateEvent, onDeleteEvent }: ChatDrawerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [messages, setMessages] = useState<Message[]>([INITIAL_MESSAGE]);
  const [isLoading, setIsLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const executeToolCalls = (toolCalls: any[]) => {
    for (const call of toolCalls) {
      const { name, arguments: argsStr } = call.function;
      try {
        const args = JSON.parse(argsStr);
        console.log("Executing tool:", name, args);

        if (name === "create_event" && onAddEvent) {
          const eventDate = args.date ? new Date(args.date) : new Date();
          const addToGoogle = args.addToGoogle === true;
          onAddEvent({
            title: args.title,
            startHour: args.startHour,
            startMinute: args.startMinute || 0,
            durationMinutes: args.durationMinutes || 60,
            priority: args.priority || 3,
            date: eventDate,
            addToGoogle,
          });
          toast.success(`Added "${args.title}"${addToGoogle ? " to Google Calendar" : ""}`);
        } else if (name === "update_event" && onUpdateEvent) {
          const updates: Partial<CalendarEvent> = {};
          if (args.newTitle) updates.title = args.newTitle;
          if (args.startHour !== undefined) updates.startHour = args.startHour;
          if (args.startMinute !== undefined) updates.startMinute = args.startMinute;
          if (args.durationMinutes !== undefined) updates.durationMinutes = args.durationMinutes;
          if (args.priority !== undefined) updates.priority = args.priority;
          onUpdateEvent(args.title, updates);
          toast.success(`Updated "${args.title}"`);
        } else if (name === "delete_event" && onDeleteEvent) {
          onDeleteEvent(args.title);
          toast.success(`Removed "${args.title}"`);
        }
      } catch (e) {
        console.error("Error executing tool call:", e);
      }
    }
  };

  const handleSend = async (content: string) => {
    const userMessage: Message = {
      id: `user-${Date.now()}`,
      role: "user",
      content,
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setIsLoading(true);

    try {
      const today = new Date();
      const todayEvents = events.filter(e => 
        e.date.toDateString() === today.toDateString()
      );

      const apiMessages = messages
        .filter(m => m.id !== "welcome")
        .map(m => ({ role: m.role, content: m.content }));
      apiMessages.push({ role: "user", content });

      const resp = await fetch(CHAT_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
        },
        body: JSON.stringify({ 
          messages: apiMessages,
          events: todayEvents.map(e => ({
            id: e.id,
            title: e.title,
            startHour: e.startHour,
            startMinute: e.startMinute,
            durationMinutes: e.durationMinutes,
            type: e.type,
            priority: e.priority,
            source: e.source,
            date: e.date.toISOString().split('T')[0],
          }))
        }),
      });

      if (!resp.ok) {
        throw new Error("Failed to get response");
      }

      const data = await resp.json();
      console.log("Chat response:", data);

      // Execute any tool calls
      if (data.tool_calls && data.tool_calls.length > 0) {
        executeToolCalls(data.tool_calls);
      }

      // Add assistant message
      const aiContent = data.content || (data.tool_calls?.length > 0 ? "Done! I've updated your schedule." : "I couldn't understand that.");
      setMessages((prev) => [...prev, {
        id: `ai-${Date.now()}`,
        role: "assistant",
        content: aiContent,
        timestamp: new Date()
      }]);
    } catch (error) {
      console.error("Chat error:", error);
      setMessages((prev) => [...prev, {
        id: `ai-${Date.now()}`,
        role: "assistant",
        content: "Sorry, I encountered an error. Please try again.",
        timestamp: new Date()
      }]);
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) {
    return (
      <Button
        onClick={() => setIsOpen(true)}
        size="lg"
        className="fixed bottom-6 right-6 h-14 w-14 rounded-2xl shadow-lg hover:shadow-xl transition-all z-50"
      >
        <MessageCircle className="w-6 h-6" />
      </Button>
    );
  }

  return (
    <div
      className={cn(
        "fixed bottom-6 right-6 bg-card rounded-2xl shadow-xl border border-border z-50 flex flex-col overflow-hidden transition-all duration-300",
        isExpanded ? "w-[480px] h-[600px]" : "w-[380px] h-[480px]"
      )}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/30">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
            <span className="font-serif text-sm text-primary">S</span>
          </div>
          <div>
            <h3 className="font-serif text-sm font-medium">Slipfix</h3>
            <p className="text-[10px] text-muted-foreground">AI Scheduler</p>
          </div>
          {isLoading && (
            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse ml-2" />
          )}
        </div>
        
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setIsExpanded(!isExpanded)}
            className="h-7 w-7"
          >
            {isExpanded ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setIsOpen(false)}
            className="h-7 w-7"
          >
            <X className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4" ref={scrollRef}>
        <div className="py-4 space-y-3">
          {messages.map((message) => (
            <ChatMessageItem key={message.id} message={message} />
          ))}
        </div>
      </div>

      {/* Input */}
      <ChatInputField
        onSend={handleSend}
        isLoading={isLoading}
        suggestions={messages.length === 1 ? SUGGESTIONS : []}
      />
    </div>
  );
}
