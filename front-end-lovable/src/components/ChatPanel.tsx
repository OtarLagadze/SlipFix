import { useState, useRef, useEffect } from "react";
import { ChatMessage, Message } from "./ChatMessage";
import { ChatInput } from "./ChatInput";
import { ScrollArea } from "./ui/scroll-area";

const INITIAL_MESSAGE: Message = {
  id: "welcome",
  role: "assistant",
  content: `Hello! I'm Slipfix, your AI scheduling assistant. 

I'm here to help you intelligently plan, adapt, and optimize your time. I can help you:

• Understand your priorities and constraints
• Plan your days and weeks efficiently
• Handle scheduling conflicts gracefully
• Explain tradeoffs when changes are needed

What would you like to work on today?`,
  timestamp: new Date(),
};

const SUGGESTIONS = [
  "Plan my day",
  "I have a conflict",
  "Add a new task",
  "Optimize my week",
];

export function ChatPanel() {
  const [messages, setMessages] = useState<Message[]>([INITIAL_MESSAGE]);
  const [isLoading, setIsLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSend = async (content: string) => {
    const userMessage: Message = {
      id: `user-${Date.now()}`,
      role: "user",
      content,
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setIsLoading(true);

    // Simulate AI response (replace with actual API call)
    setTimeout(() => {
      const responses: Record<string, string> = {
        "Plan my day": `Great! Let me help you plan your day. 

Looking at your current schedule, I see you have:
• 2 fixed meetings (Team Standup, Client Call)
• 3 flexible blocks that we can optimize

**Quick questions to understand your priorities:**
1. What's your most important task today?
2. Do you prefer deep work in the morning or afternoon?
3. Any hard deadlines I should know about?`,
        
        "I have a conflict": `I understand you have a scheduling conflict. Let me help resolve it.

Could you tell me:
1. Which events are conflicting?
2. Which one has higher priority?
3. Is either of them flexible in terms of timing or duration?

I'll find the best solution while respecting your constraints.`,
        
        "Add a new task": `Sure! Let's add a new task to your schedule.

Please tell me about this task:
• What's the task name?
• How long will it take?
• Is there a deadline?
• Can it be split into multiple sessions?
• Is it flexible (can be moved) or fixed?`,
        
        "Optimize my week": `I'd love to help optimize your week! 

Before I analyze your schedule, let me understand your preferences:

1. **Work style**: Do you prefer batching similar tasks or spreading them out?
2. **Energy levels**: When do you typically have the most focus?
3. **Boundaries**: Any times that should stay completely free?

This will help me create a schedule that works *with* your natural rhythm.`,
      };

      const defaultResponse = `I understand. Let me think about that.

Based on what you've shared, I can see a few ways to approach this. Could you tell me a bit more about your priorities? Understanding what matters most will help me give you the best recommendations.

Remember: I won't make any changes without your explicit confirmation.`;

      const aiMessage: Message = {
        id: `ai-${Date.now()}`,
        role: "assistant",
        content: responses[content] || defaultResponse,
        timestamp: new Date(),
      };

      setMessages((prev) => [...prev, aiMessage]);
      setIsLoading(false);
    }, 1000);
  };

  return (
    <div className="flex flex-col h-full bg-background">
      {/* Header */}
      <div className="p-4 border-b border-border bg-card/50 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
            <span className="font-serif text-lg text-primary">S</span>
          </div>
          <div>
            <h1 className="font-serif text-xl font-medium text-foreground">Slipfix</h1>
            <p className="text-xs text-muted-foreground">AI Scheduling Assistant</p>
          </div>
          {isLoading && (
            <div className="ml-auto flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse-soft" />
              <span className="text-xs text-muted-foreground">Thinking...</span>
            </div>
          )}
        </div>
      </div>

      {/* Messages */}
      <ScrollArea className="flex-1 px-4" ref={scrollRef}>
        <div className="py-4 space-y-4">
          {messages.map((message) => (
            <ChatMessage key={message.id} message={message} />
          ))}
        </div>
      </ScrollArea>

      {/* Input */}
      <ChatInput
        onSend={handleSend}
        isLoading={isLoading}
        suggestions={messages.length === 1 ? SUGGESTIONS : []}
      />
    </div>
  );
}
