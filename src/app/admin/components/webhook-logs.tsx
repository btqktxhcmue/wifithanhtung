
"use client";

import { useState, useEffect } from 'react';
import { Terminal, Search, Clock, CheckCircle2, XCircle, Loader2, Info, AlertTriangle, Copy, ExternalLink, Settings2, AlertCircle, PlayCircle, MessageSquare, RotateCcw, ShieldCheck, Trash2, Link as LinkIcon } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogTrigger } from '@/components/ui/dialog';
import { useFirestore, useUser, errorEmitter, FirestorePermissionError } from '@/firebase';
import { collection, onSnapshot, query, orderBy, limit, doc, deleteDoc } from 'firebase/firestore';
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
  const [isDeletingAll, setIsDeletingAll] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isPayOSDialogOpen, setIsPayOSDialogOpen] = useState(false);

  // States for PayOS Simulation
  const [payosSimAmount, setPayosSimAmount] = useState('10000');
  const [payosSimDescription, setPayosSimDescription] = useState('WIFILINK username');

  const bankSamples = {
    bidv: `BIDV xin thông báo tới Quý khách\nThời gian giao dịch: 22:19 29/01/2026\nTài khoản thanh toán: 5111013476\nSố tiên GD: +10,000 VND\nSố dư cuối: 225,185,848 VND\nNội dung giao dịch: WIFI username \nMa giao dich: 0393BzIW-86WYjwgQF`,
    vcb: `VCB: +10,000VND vao TK 0011000123456; Luc 29-01-2026 22:19. SD: 100,225,185VND. ND: WIFI username Ma GD: 123456789`,
    tcb: `TCB: TK 1902... thanh toan +10,000VND; luc 29/01/2026 22:19. ND: WIFI username`
  };

  const [testMessage, setTestMessage] = useState(bankSamples.bidv);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setBaseUrl(window.location.origin);
    }
  }, []);

  useEffect(() => {
    if (!db || !user) return;

    const logsRef = collection(db, 'webhook_logs');
    const q = query(logsRef, orderBy('createdAt', 'desc'), limit(50));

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
      description: "Vui lòng dán vào PayOS hoặc MacroDroid.",
    });
  };

  const simulateWebhook = async () => {
    if (!user) return;
    setIsSimulating(true);
    try {
      const response = await fetch(`/api/webhook/paymacrodroid`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ webhookKey: '16021986', text: testMessage })
      });
      const result = await response.json();
      if (result.success) {
        toast({ title: "Thành công!", description: "Hệ thống đã kích hoạt từ tin nhắn ngân hàng." });
        setIsDialogOpen(false);
      } else {
        toast({ variant: "destructive", title: "Lỗi", description: result.message });
      }
    } catch (e: any) {
      toast({ variant: "destructive", title: "Lỗi kết nối", description: e.message });
    } finally {
      setIsSimulating(false);
    }
  };

  const simulatePayOS = async () => {
    if (!user) return;
    setIsSimulating(true);
    try {
      const payload = {
        code: "00",
        desc: "success",
        data: {
          orderCode: Number(Date.now().toString().slice(-6)),
          amount: Number(payosSimAmount),
          description: payosSimDescription,
          accountNumber: "0373187286",
          reference: "FT" + Date.now(),
          transactionDateTime: format(new Date(), 'yyyy-MM-dd HH:mm:ss'),
          currency: "VND",
          paymentLinkId: "pl_" + Math.random().toString(36).substring(7),
          code: "00",
          desc: "success"
        },
        signature: "test_signature_from_admin" 
      };

      const response = await fetch(`/api/webhook/payos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      
      const result = await response.json();
      toast({ title: "Đã gửi tin PayOS", description: "Vui lòng xem nhật ký để biết kết quả khớp đơn." });
      setIsPayOSDialogOpen(false);
    } catch (e: any) {
      toast({ variant: "destructive", title: "Lỗi kết nối", description: e.message });
    } finally {
      setIsSimulating(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!db || !confirm('Xóa bản tin nhật ký này?')) return;
    const logRef = doc(db, 'webhook_logs', id);
    deleteDoc(logRef).catch(e => {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: logRef.path,
        operation: 'delete',
      }));
    });
  };

  const handleDeleteAll = async () => {
    if (!db || logs.length === 0) return;
    if (!confirm(`CẢNH BÁO: Bạn có muốn xóa sạch ${logs.length} bản tin nhật ký hiện tại?`)) return;

    setIsDeletingAll(true);
    try {
      const deletePromises = logs.map(log => deleteDoc(doc(db, 'webhook_logs', log.id)));
      await Promise.all(deletePromises);
      toast({ title: "Thành công", description: "Đã xóa toàn bộ nhật ký đang hiển thị." });
    } catch (error: any) {
      toast({ variant: "destructive", title: "Lỗi", description: "Không thể xóa sạch dữ liệu." });
    } finally {
      setIsDeletingAll(false);
    }
  };

  const webhookUrl = `${baseUrl}/api/webhook/paymacrodroid`;
  const payosWebhookUrl = `${baseUrl}/api/webhook/payos`;

  const filteredLogs = logs.filter(l => 
    l.message?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    l.rawBody?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-20 px-1 sm:px-0">
      <div className="flex flex-col sm:flex-row justify-between items-center gap-4 text-center sm:text-left">
        <div className="w-full sm:w-auto">
          <h2 className="text-2xl sm:text-3xl font-bold font-headline text-slate-800">Cấu hình & Nhật ký</h2>
          <p className="text-muted-foreground text-sm">Quản lý kết nối PayOS và MacroDroid</p>
        </div>

        <div className="flex flex-wrap gap-2 w-full sm:w-auto">
          <Button 
            variant="destructive" 
            className="h-11 rounded-xl font-bold gap-2 px-4 shadow-lg shadow-red-500/10 order-last sm:order-none w-full sm:w-auto"
            onClick={handleDeleteAll}
            disabled={isDeletingAll || logs.length === 0}
          >
            {isDeletingAll ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
            Xóa Tất Cả
          </Button>

          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" className="bg-primary/5 text-primary border-primary/20 hover:bg-primary/10 gap-2 h-11 rounded-xl flex-1 font-bold">
                <PlayCircle className="w-4 h-4" /> Thử SMS
              </Button>
            </DialogTrigger>
            <DialogContent className="w-[95%] sm:max-w-[500px] rounded-2xl overflow-hidden max-h-[90vh] overflow-y-auto">
              <DialogHeader className="pr-8">
                <DialogTitle className="text-left">Giả lập tin nhắn ngân hàng</DialogTitle>
                <DialogDescription className="text-xs text-left">Dán tin nhắn để kiểm tra MacroDroid</DialogDescription>
              </DialogHeader>
              <div className="py-4 space-y-4">
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase text-primary tracking-widest flex items-center gap-2">
                    <LinkIcon className="w-3 h-3" /> Link Webhook (Dán vào MacroDroid)
                  </Label>
                  <div className="flex items-center gap-2 bg-slate-900 text-emerald-400 p-3 rounded-xl border border-slate-800 group w-full">
                    <div className="min-w-0 flex-1">
                      <code className="text-[10px] truncate block font-mono">{webhookUrl}</code>
                    </div>
                    <Button variant="ghost" size="icon" onClick={() => copyToClipboard(webhookUrl)} className="h-8 w-8 text-slate-400 hover:text-white shrink-0">
                      <Copy className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>

                <div className="pt-2">
                  <Label className="text-[10px] font-black uppercase text-slate-400 mb-2 block">Chọn mẫu tin nhắn</Label>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" size="sm" onClick={() => setTestMessage(bankSamples.bidv)} className="text-[10px] h-8 rounded-lg">BIDV</Button>
                    <Button variant="outline" size="sm" onClick={() => setTestMessage(bankSamples.vcb)} className="text-[10px] h-8 rounded-lg">VCB</Button>
                    <Button variant="outline" size="sm" onClick={() => setTestMessage(bankSamples.tcb)} className="text-[10px] h-8 rounded-lg">TCB</Button>
                  </div>
                </div>
                
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase text-slate-400">Nội dung tin nhắn</Label>
                  <Textarea value={testMessage} onChange={(e) => setTestMessage(e.target.value)} className="min-h-[150px] font-mono text-xs rounded-xl" />
                </div>
              </div>
              <DialogFooter>
                <Button onClick={simulateWebhook} disabled={isSimulating} className="w-full h-11 rounded-xl font-bold shadow-lg">
                  {isSimulating ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : "Gửi Test SMS"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <Dialog open={isPayOSDialogOpen} onOpenChange={setIsPayOSDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" className="bg-emerald-50 text-emerald-600 border-emerald-200 hover:bg-emerald-100 gap-2 h-11 rounded-xl flex-1 font-bold">
                <ShieldCheck className="w-4 h-4" /> Thử PayOS
              </Button>
            </DialogTrigger>
            <DialogContent className="w-[95%] sm:max-w-[500px] rounded-2xl overflow-hidden max-h-[90vh] overflow-y-auto">
              <DialogHeader className="pr-8">
                <DialogTitle className="text-left">Giả lập Webhook PayOS</DialogTitle>
                <DialogDescription className="text-xs text-left">Hệ thống sẽ gửi một bản tin JSON chuẩn PayOS tới Webhook của bạn.</DialogDescription>
              </DialogHeader>
              <div className="py-4 space-y-4">
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase text-emerald-600 tracking-widest flex items-center gap-2">
                    <LinkIcon className="w-3 h-3" /> Link Webhook (Dán vào PayOS)
                  </Label>
                  <div className="flex items-center gap-2 bg-slate-900 text-emerald-400 p-3 rounded-xl border border-slate-800 group w-full">
                    <div className="min-w-0 flex-1">
                      <code className="text-[10px] truncate block font-mono">{payosWebhookUrl}</code>
                    </div>
                    <Button variant="ghost" size="icon" onClick={() => copyToClipboard(payosWebhookUrl)} className="h-8 w-8 text-slate-400 hover:text-white shrink-0">
                      <Copy className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>

                <div className="grid gap-2">
                  <Label htmlFor="payos-amount" className="text-[10px] font-black uppercase text-slate-400">Số tiền mô phỏng (VNĐ)</Label>
                  <Input 
                    id="payos-amount" 
                    type="number" 
                    value={payosSimAmount} 
                    onChange={(e) => setPayosSimAmount(e.target.value)} 
                    placeholder="10000" 
                    className="h-11 rounded-xl"
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="payos-desc" className="text-[10px] font-black uppercase text-slate-400">Nội dung mô phỏng</Label>
                  <Input 
                    id="payos-desc" 
                    value={payosSimDescription} 
                    onChange={(e) => setPayosSimDescription(e.target.value)} 
                    placeholder="WIFILINK username" 
                    className="h-11 rounded-xl"
                  />
                  <p className="text-[10px] text-muted-foreground italic">Dùng dấu cách giữa tên site và username (ví dụ: WIFILINK user1).</p>
                </div>
              </div>
              <DialogFooter>
                <Button onClick={simulatePayOS} disabled={isSimulating} className="w-full bg-emerald-600 hover:bg-emerald-700 h-11 rounded-xl font-bold shadow-lg shadow-emerald-500/20">
                  {isSimulating ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <ShieldCheck className="w-4 h-4 mr-2" />}
                  Gửi Test Webhook
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <div className="relative w-full">
        <Search className="absolute left-3 top-3.5 w-4 h-4 text-muted-foreground" />
        <Input placeholder="Tìm trong nhật ký..." className="pl-10 h-12 shadow-sm rounded-xl border-slate-200" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
      </div>

      <div className="space-y-4">
        {loading ? (
          <div className="text-center p-20"><Loader2 className="animate-spin text-primary mx-auto w-8 h-8" /></div>
        ) : filteredLogs.length === 0 ? (
          <div className="text-center py-20 bg-white rounded-[2rem] border-2 border-dashed border-slate-100">
            <Info className="w-12 h-12 text-slate-200 mx-auto mb-4" />
            <p className="font-bold text-slate-400">Chưa có bản tin nào</p>
          </div>
        ) : (
          filteredLogs.map((log) => (
            <Card key={log.id} className="bg-white border-slate-100 overflow-hidden hover:border-primary/20 transition-all shadow-sm rounded-2xl relative group">
              <div className="flex flex-col md:flex-row">
                <div className={`md:w-1.5 w-full h-1.5 md:h-auto ${log.status === 'success' ? 'bg-emerald-500' : log.status === 'error' ? 'bg-red-500' : 'bg-blue-500'}`} />
                <div className="flex-1 p-5">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-3">
                      <div className={`p-2 rounded-lg ${log.status === 'success' ? 'bg-emerald-50 text-emerald-500' : log.status === 'error' ? 'bg-red-50 text-red-500' : 'bg-blue-50 text-blue-500'}`}>
                        {log.status === 'success' ? <CheckCircle2 className="w-5 h-5" /> : log.status === 'error' ? <AlertTriangle className="w-5 h-5" /> : <Info className="w-5 h-5" />}
                      </div>
                      <div>
                        <p className="text-sm font-bold text-slate-800">{log.message}</p>
                        <p className="text-[10px] text-muted-foreground font-medium">{log.createdAt?.toDate ? format(log.createdAt.toDate(), 'HH:mm:ss - dd/MM/yyyy', { locale: vi }) : 'Vừa xong'}</p>
                      </div>
                    </div>
                    <Button 
                      variant="ghost" 
                      size="icon" 
                      onClick={() => handleDelete(log.id)}
                      className="h-8 w-8 text-slate-300 hover:text-red-500 hover:bg-red-50 opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                  <div className="bg-slate-950 rounded-xl p-4 font-mono text-[10px] text-emerald-400 border border-slate-800 shadow-inner overflow-x-auto custom-scrollbar">
                    <pre className="leading-relaxed whitespace-pre">{log.rawBody || 'Nội dung trống.'}</pre>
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
