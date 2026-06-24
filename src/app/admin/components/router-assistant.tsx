"use client";

import { useState } from 'react';
import { MessageSquareCode, Send, Copy, Sparkles, Terminal, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { generateRouterOSCommands } from '@/ai/flows/generate-routeros-commands';
import { useToast } from '@/hooks/use-toast';

export default function RouterAssistant() {
  const { toast } = useToast();
  const [prompt, setPrompt] = useState('');
  const [result, setResult] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleGenerate = async () => {
    if (!prompt.trim()) return;
    
    setIsLoading(true);
    try {
      const { commands } = await generateRouterOSCommands({ description: prompt });
      setResult(commands);
    } catch (error) {
      toast({
        title: "Lỗi tạo lệnh",
        description: "Không thể tạo lệnh. Vui lòng thử lại.",
        variant: "destructive"
      });
    } finally {
      setIsLoading(false);
    }
  };

  const copyToClipboard = () => {
    navigator.clipboard.writeText(result);
    toast({
      title: "Đã sao chép!",
      description: "Lệnh đã được sao chép vào bộ nhớ tạm.",
    });
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500">
      <div className="flex flex-col items-center sm:items-start text-center sm:text-left gap-2">
        <h2 className="text-3xl font-bold font-headline flex items-center justify-center sm:justify-start gap-3">
          <Sparkles className="w-8 h-8 text-accent fill-accent/20" /> Trợ Lý RouterOS AI
        </h2>
        <p className="text-muted-foreground">Tạo các lệnh MikroTik chuyên nghiệp bằng ngôn ngữ tự nhiên</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="space-y-6">
          <Card className="bg-card/40 border-white/5">
            <CardHeader>
              <CardTitle className="text-lg text-center sm:text-left">Bạn muốn cấu hình gì?</CardTitle>
              <CardDescription className="text-center sm:text-left">Mô tả mục tiêu mạng của bạn bằng tiếng Việt hoặc tiếng Anh</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Textarea 
                placeholder="Ví dụ: Giới hạn tốc độ người dùng 'john' xuống 10M/10M..." 
                className="min-h-[200px] bg-white/5 border-white/10 text-slate-800 placeholder:text-muted-foreground focus:ring-accent"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
              />
              <Button 
                className="w-full h-12 gap-2 bg-accent text-accent-foreground hover:bg-accent/90" 
                onClick={handleGenerate}
                disabled={isLoading || !prompt.trim()}
              >
                {isLoading ? (
                  <>Đang xử lý trí tuệ AI...</>
                ) : (
                  <>
                    <Send className="w-4 h-4" /> Tạo Lệnh Ngay
                  </>
                )}
              </Button>
            </CardContent>
          </Card>

          <Card className="bg-white/5 border-dashed border-white/10">
            <CardContent className="p-6">
              <h4 className="text-sm font-bold mb-3 flex items-center justify-center sm:justify-start gap-2">
                <ChevronRight className="w-4 h-4 text-accent" /> Gợi ý thử nghiệm:
              </h4>
              <ul className="space-y-2 text-sm text-muted-foreground text-center sm:text-left">
                <li className="p-2 hover:bg-white/5 rounded-lg cursor-pointer transition-colors border border-transparent hover:border-white/10" onClick={() => setPrompt("Giới hạn tốc độ người dùng 'john' là 10M/10M")}>
                  • Giới hạn tốc độ người dùng 'john' là 10M/10M
                </li>
                <li className="p-2 hover:bg-white/5 rounded-lg cursor-pointer transition-colors border border-transparent hover:border-white/10" onClick={() => setPrompt("Thiết lập firewall cơ bản để chặn yêu cầu ping từ mạng WAN")}>
                  • Thiết lập firewall cơ bản để chặn yêu cầu ping từ WAN
                </li>
                <li className="p-2 hover:bg-white/5 rounded-lg cursor-pointer transition-colors border border-transparent hover:border-white/10" onClick={() => setPrompt("Tạo VLAN 10 trên cổng sfp-sfpplus1 với tên 'VLAN-NHANVIEN'")}>
                  • Tạo VLAN 10 trên sfp-sfpplus1 với tên 'VLAN-NHANVIEN'
                </li>
              </ul>
            </CardContent>
          </Card>
        </div>

        <Card className="bg-[#0f1115] border-white/10 flex flex-col min-h-[400px]">
          <CardHeader className="border-b border-white/5 bg-black/40">
            <div className="flex justify-between items-center">
              <div className="flex items-center gap-2">
                <Terminal className="w-4 h-4 text-muted-foreground" />
                <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Kết Quả Lệnh RouterOS</span>
              </div>
              {result && (
                <Button variant="ghost" size="sm" className="h-8 gap-2 text-white" onClick={copyToClipboard}>
                  <Copy className="w-3.5 h-3.5" /> Sao Chép
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="flex-1 p-0 flex flex-col">
            {result ? (
              <pre className="p-6 overflow-auto text-sm text-primary font-code leading-relaxed h-full">
                <code>{result}</code>
              </pre>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-10 opacity-30 text-white">
                <MessageSquareCode className="w-16 h-16 mb-4" />
                <p className="text-sm font-code">Đang chờ AI tạo lệnh...</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
