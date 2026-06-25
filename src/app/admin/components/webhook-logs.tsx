"use client";

import { useState, useEffect } from 'react';
import { Terminal, Search, Clock, CheckCircle2, XCircle, Loader2, Info, AlertTriangle, Copy, ExternalLink, Settings2, AlertCircle, PlayCircle, MessageSquare } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogTrigger } from '@/components/ui/dialog';
import { useFirestore, useUser, errorEmitter, FirestorePermissionError } from '@/firebase';
import { collection, onSnapshot, query, orderBy, limit } from 'firebase/firestore';
import { format } from 'date-fns';
import { vi } from 'date-fns/locale';
import { useToast } from '@/hooks/use-toast';

export default function WebhookLogs() {
  const { toast } = useToast();
  const { db } = useFirestore();
  const { user } = useUser();
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [isSimulating, setIsSimulating] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  // Mẫu tin nhắn mặc định
  const defaultSample = `BIDV xin thông báo tới Quý khách
Thời gian giao dịch: 22:19 29/01/2026
Tài khoản thanh toán: 5111013476
Số tiên GD: +30,000 VND
Số dư cuối: 225,185,848 VND
Nội dung giao dịch: LONG NHI WIFI_vvvv 
Mă giao dịch: 0393BzIW-86WYjwgQF`;

  const [testMessage, setTestMessage] = useState(defaultSample);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setBaseUrl(window.location.origin);
    }
  }, []);

  useEffect(() => {
    if (!db || !user) return;

    const logsRef = collection(db, 'webhook_logs');
    const q = query(logsRef, orderBy('createdAt', 'desc'), limit(100));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        setLogs(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
        setLoading(false);
      },
      (error) => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: logsRef.path,
          operation: 'list',
        }));
      }
    );

    return () => unsubscribe();
  }, [db, user]);

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast({
      title: "Đã sao chép",
      description: "Vui lòng dán vào MacroDroid.",
    });
  };

  const simulateWebhook = async () => {
    if (!user) return;
    setIsSimulating(true);
    
    try {
      const response = await fetch(`/api/webhook/macro_payment?adminId=${user.uid}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          webhookKey: '16021986',
          text: testMessage
        })
      });
      
      const result = await response.json();
      
      if (result.success) {
        toast({
          title: "Giả lập thành công",
          description: "Hệ thống đã nhận diện được tin nhắn và đang kích hoạt Router.",
        });
        setIsDialogOpen(false);
      } else {
        toast({
          variant: "destructive",
          title: "Kết quả giả lập",
          description: result.message || "Không tìm thấy giao dịch phù hợp trong DB.",
        });
      }
    } catch (e: any) {
      toast({
        variant: "destructive",
        title: "Lỗi giả lập",
        description: e.message || "Không thể gọi tới Webhook.",
      });
    } finally {
      setIsSimulating(false);
    }
  };

  const webhookUrl = user ? `${baseUrl}/api/webhook/macro_payment?adminId=${user.uid}` : 'Đang tải...';

  const filteredLogs = logs.filter(l => 
    l.message?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    l.rawBody?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    l.adminId?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-20">
      <div className="flex flex-col sm:flex-row justify-between items-center gap-4 text-center sm:text-left">
        <div>
          <h2 className="text-3xl font-bold font-headline text-slate-800">Kho Nhật Ký Chung</h2>
          <p className="text-muted-foreground text-sm">Xem và kiểm tra dữ liệu Webhook từ tất cả các trạm phát</p>
        </div>

        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button 
              variant="outline" 
              className="bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100 gap-2 shadow-sm"
            >
              <PlayCircle className="w-4 h-4" />
              Giả lập Webhook (Tùy chỉnh)
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[500px]">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <MessageSquare className="w-5 h-5 text-amber-500" />
                Nội dung tin nhắn giả lập
              </DialogTitle>
              <DialogDescription>
                Dán nội dung tin nhắn ngân hàng vào đây. Hãy đảm bảo phần <b>Nội dung giao dịch</b> khớp với Username và số tiền trong DB.
              </DialogDescription>
            </DialogHeader>
            <div className="py-4">
              <Textarea 
                value={testMessage}
                onChange={(e) => setTestMessage(e.target.value)}
                placeholder="Nhập tin nhắn ngân hàng..."
                className="min-h-[200px] font-mono text-xs leading-relaxed"
              />
            </div>
            <DialogFooter className="gap-2 sm:gap-0">
              <Button variant="ghost" onClick={() => setTestMessage(defaultSample)} className="text-xs">Đặt lại mẫu BIDV</Button>
              <Button onClick={simulateWebhook} disabled={isSimulating} className="bg-amber-600 hover:bg-amber-700">
                {isSimulating ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <PlayCircle className="w-4 h-4 mr-2" />}
                Gửi Webhook Test
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <Card className="bg-slate-900 text-white border-none shadow-xl">
        <CardHeader className="border-b border-white/10 bg-white/5">
          <div className="flex items-center gap-2">
            <Settings2 className="w-5 h-5 text-primary" />
            <CardTitle className="text-lg">Cấu hình MacroDroid</CardTitle>
          </div>
          <CardDescription className="text-slate-400 text-xs">Mọi dữ liệu gửi về link này đều sẽ được hiển thị công khai cho tất cả Admin bên dưới</CardDescription>
        </CardHeader>
        <CardContent className="p-6 space-y-6">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-amber-400 text-xs font-bold">
              <AlertCircle className="w-4 h-4" /> LINK WEBHOOK CỦA BẠN:
            </div>
            <div className="flex items-center gap-2 bg-black/40 p-3 rounded-xl border border-white/10 overflow-hidden">
              <code className="text-[11px] text-primary truncate flex-1">{webhookUrl}</code>
              <Button variant="ghost" size="icon" onClick={() => copyToClipboard(webhookUrl)} className="h-8 w-8 text-slate-400 hover:text-white shrink-0">
                <Copy className="w-4 h-4" />
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white/5 rounded-2xl p-4 border border-white/5">
              <h4 className="text-xs font-bold mb-3 flex items-center gap-2 uppercase tracking-widest text-primary">
                <ExternalLink className="w-3.5 h-3.5" /> Mẫu JSON POST:
              </h4>
              <div className="bg-black/60 rounded-lg p-4 font-code text-[11px] text-slate-300 leading-relaxed border border-white/5">
                {"{"}<br />
                &nbsp;&nbsp;"webhookKey": "16021986",<br />
                &nbsp;&nbsp;"text": "[[sms_message]]"<br />
                {"}"}
              </div>
            </div>
            <div className="bg-white/5 rounded-2xl p-4 border border-white/5 flex flex-col justify-center">
              <h4 className="text-xs font-bold mb-2 uppercase tracking-widest text-emerald-400">Trạng thái kho lưu trữ</h4>
              <p className="text-[10px] text-slate-400 leading-relaxed">
                Hệ thống đang hoạt động ở chế độ <b>Kho Chung</b>. Bất kỳ Admin nào cũng có thể nhìn thấy dữ liệu thô để cùng hỗ trợ khách hàng nhanh nhất.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="relative w-full">
        <Search className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
        <Input 
          placeholder="Tìm trong nội dung nhật ký, mã admin, bản tin thô..." 
          className="pl-10 bg-white border-slate-200 h-11 shadow-sm" 
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </div>

      <div className="grid gap-4">
        {loading ? (
          <div className="flex flex-col items-center justify-center p-20 gap-3">
            <Loader2 className="animate-spin text-primary w-8 h-8" />
            <p className="text-xs text-muted-foreground">Đang truy vấn kho dữ liệu chung...</p>
          </div>
        ) : filteredLogs.length === 0 ? (
          <Card className="p-20 text-center text-muted-foreground border-dashed bg-white rounded-3xl">
            <p className="font-bold">Kho nhật ký đang trống</p>
            <p className="text-xs mt-2">Đảm bảo MacroDroid đang gửi yêu cầu HTTP POST đến địa chỉ Webhook phía trên.</p>
          </Card>
        ) : (
          filteredLogs.map((log) => (
            <Card key={log.id} className="bg-white border-slate-100 overflow-hidden hover:border-primary/30 transition-all shadow-sm group">
              <div className="flex flex-col md:flex-row">
                <div className={`md:w-1 w-full h-1 md:h-auto ${
                  log.status === 'success' ? 'bg-emerald-500' : 
                  log.status === 'error' ? 'bg-red-500' : 
                  log.status === 'warning' ? 'bg-amber-500' : 'bg-blue-500'
                }`} />
                <div className="flex-1 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <div className="flex items-center gap-3">
                      <div className={`p-2 rounded-xl ${
                        log.status === 'success' ? 'bg-emerald-50' : 
                        log.status === 'error' ? 'bg-red-50' : 
                        log.status === 'warning' ? 'bg-amber-50' : 'bg-blue-50'
                      }`}>
                        {log.status === 'success' ? <CheckCircle2 className="w-5 h-5 text-emerald-500" /> : 
                         log.status === 'error' ? <AlertTriangle className="w-5 h-5 text-red-500" /> : 
                         <Info className="w-5 h-5 text-blue-500" />}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-bold text-slate-800">{log.message}</p>
                          <Badge variant="outline" className="text-[9px] font-mono h-4 bg-slate-50 text-slate-500 border-slate-200">ID: {log.adminId}</Badge>
                        </div>
                        <p className="text-[10px] text-muted-foreground mt-0.5">
                          {log.createdAt?.toDate ? format(log.createdAt.toDate(), 'dd/MM/yyyy HH:mm:ss', { locale: vi }) : 'Vừa xong'}
                        </p>
                      </div>
                    </div>
                  </div>
                  
                  <div className="bg-[#0b0e14] rounded-2xl p-4 font-code text-[11px] text-emerald-400 overflow-x-auto border border-slate-800 shadow-inner group-hover:border-primary/20 transition-all">
                    <span className="text-slate-500 block mb-2 font-sans text-[10px] uppercase tracking-widest font-bold">Incoming Raw Request Body:</span>
                    <pre className="leading-relaxed whitespace-pre-wrap">
                      {log.rawBody || 'Bản tin trống.'}
                    </pre>
                  </div>
                </div>
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
