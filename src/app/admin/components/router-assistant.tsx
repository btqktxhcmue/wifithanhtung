"use client";

import { useState, useRef, useEffect } from 'react';
import { Send, Copy, Sparkles, Terminal, MessageSquare, User, Bot, Loader2, RotateCcw, HelpCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { appAssistant, type AppAssistantInput } from '@/ai/flows/generate-routeros-commands';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

interface Message {
  role: 'user' | 'model';
  text: string;
}

export default function RouterAssistant() {
  const { toast } = useToast();
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;
    
    const userMessage = input.trim();
    setInput('');
    const newMessages: Message[] = [...messages, { role: 'user', text: userMessage }];
    setMessages(newMessages);
    
    setIsLoading(true);
    try {
      const result = await appAssistant({ 
        message: userMessage,
        history: messages 
      });
      
      setMessages([...newMessages, { role: 'model', text: result.text }]);
    } catch (error) {
      toast({
        title: "Lỗi kết nối AI",
        description: "Không thể nhận phản hồi lúc này. Vui lòng thử lại.",
        variant: "destructive"
      });
    } finally {
      setIsLoading(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast({ title: "Đã sao chép nội dung!" });
  };

  const clearChat = () => {
    setMessages([]);
    toast({ description: "Đã làm mới cuộc hội thoại." });
  };

  return (
    <div className="flex flex-col h-[calc(100vh-160px)] space-y-4 animate-in fade-in duration-500">
      <div className="flex flex-col sm:flex-row justify-between items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold font-headline flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-primary fill-primary/10" /> Trợ Lý WiFiLink AI
          </h2>
          <p className="text-muted-foreground text-sm">Hỏi về cách dùng app hoặc yêu cầu script MikroTik</p>
        </div>
        <Button variant="outline" size="sm" onClick={clearChat} className="gap-2 rounded-xl h-9">
          <RotateCcw className="w-3.5 h-3.5" /> Làm mới chat
        </Button>
      </div>

      <Card className="flex-1 flex flex-col bg-white border-slate-100 shadow-xl rounded-[2rem] overflow-hidden">
        <div 
          ref={scrollRef}
          className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 custom-scrollbar bg-slate-50/30"
        >
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center space-y-6 opacity-60">
              <div className="p-6 bg-primary/5 rounded-full">
                <Bot className="w-16 h-16 text-primary" />
              </div>
              <div className="max-w-xs space-y-2">
                <p className="font-bold text-slate-800">Xin chào! Tôi có thể giúp gì cho bạn?</p>
                <p className="text-xs text-muted-foreground">Bạn có thể hỏi: "Làm sao để cấu hình thanh toán tự động?" hoặc "Tạo script giới hạn băng thông 10M"</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full max-w-md px-4">
                 <button onClick={() => setInput("Hướng dẫn tôi cách thêm Router MikroTik")} className="text-[10px] p-2 bg-white border rounded-xl hover:bg-slate-50 transition-colors">Cách thêm Router</button>
                 <button onClick={() => setInput("Làm sao để tự động kích hoạt tài khoản?")} className="text-[10px] p-2 bg-white border rounded-xl hover:bg-slate-50 transition-colors">Tự động kích hoạt</button>
                 <button onClick={() => setInput("Gói cước trên web hiển thị ở đâu?")} className="text-[10px] p-2 bg-white border rounded-xl hover:bg-slate-50 transition-colors">Quản lý gói cước</button>
                 <button onClick={() => setInput("Tạo script chặn ping từ WAN")} className="text-[10px] p-2 bg-white border rounded-xl hover:bg-slate-50 transition-colors">Tạo script MikroTik</button>
              </div>
            </div>
          ) : (
            messages.map((msg, idx) => (
              <div 
                key={idx} 
                className={cn(
                  "flex items-start gap-3 animate-in slide-in-from-bottom-2",
                  msg.role === 'user' ? "flex-row-reverse" : "flex-row"
                )}
              >
                <div className={cn(
                  "w-8 h-8 rounded-full flex items-center justify-center shrink-0 shadow-sm",
                  msg.role === 'user' ? "bg-slate-800 text-white" : "bg-primary text-white"
                )}>
                  {msg.role === 'user' ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                </div>
                <div className={cn(
                  "relative max-w-[85%] sm:max-w-[70%] p-4 rounded-2xl text-sm leading-relaxed shadow-sm group",
                  msg.role === 'user' 
                    ? "bg-slate-800 text-white rounded-tr-none" 
                    : "bg-white border border-slate-100 text-slate-800 rounded-tl-none"
                )}>
                  <div className="whitespace-pre-wrap">{msg.text}</div>
                  <button 
                    onClick={() => copyToClipboard(msg.text)}
                    className={cn(
                      "absolute top-2 right-2 p-1 opacity-0 group-hover:opacity-100 transition-opacity rounded bg-black/10 hover:bg-black/20",
                      msg.role === 'user' ? "text-white/50" : "text-slate-400"
                    )}
                    title="Sao chép"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))
          )}
          {isLoading && (
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-full bg-primary text-white flex items-center justify-center shrink-0 animate-pulse">
                <Bot className="w-4 h-4" />
              </div>
              <div className="bg-white border border-slate-100 p-4 rounded-2xl rounded-tl-none shadow-sm flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-primary" />
                <span className="text-xs text-muted-foreground font-medium">Đang suy nghĩ...</span>
              </div>
            </div>
          )}
        </div>

        <div className="p-4 sm:p-6 bg-white border-t border-slate-50">
          <div className="relative max-w-4xl mx-auto flex items-end gap-2 bg-slate-100/50 p-2 rounded-[1.5rem] border border-slate-200 focus-within:border-primary/50 transition-all">
            <Textarea 
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder="Nhập câu hỏi hoặc yêu cầu script..."
              className="min-h-[44px] max-h-32 border-none bg-transparent shadow-none focus-visible:ring-0 text-slate-800 placeholder:text-slate-400 py-2 custom-scrollbar"
            />
            <Button 
              size="icon" 
              className="h-10 w-10 shrink-0 rounded-full shadow-lg shadow-primary/20 transition-all active:scale-95"
              onClick={handleSend}
              disabled={isLoading || !input.trim()}
            >
              <Send className="w-4 h-4" />
            </Button>
          </div>
          <p className="text-[10px] text-center text-muted-foreground mt-3 flex items-center justify-center gap-1">
            <HelpCircle className="w-3 h-3" /> Nhấn Enter để gửi. Shift + Enter để xuống dòng.
          </p>
        </div>
      </Card>
    </div>
  );
}
