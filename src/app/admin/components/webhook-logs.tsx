
"use client";

import { useState, useEffect } from 'react';
import { Terminal, Search, Clock, CheckCircle2, XCircle, Loader2, Info, AlertTriangle, Copy, ExternalLink, Settings2 } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setBaseUrl(window.location.origin);
    }
  }, []);

  useEffect(() => {
    if (!db || !user) return;

    const logsRef = collection(db, 'admins', user.uid, 'webhook_logs');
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
      description: "Đường dẫn đã được lưu vào bộ nhớ tạm.",
    });
  };

  // Webhook URL bây giờ bao gồm adminId để hệ thống biết log này của ai
  const webhookUrl = user ? `${baseUrl}/api/webhook/payment?adminId=${user.uid}` : 'Đang tải...';

  const filteredLogs = logs.filter(l => 
    l.message?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    l.rawBody?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-20">
      <div className="flex flex-col sm:flex-row justify-between items-center gap-4 text-center sm:text-left">
        <div>
          <h2 className="text-3xl font-bold font-headline">Nhật ký Webhook</h2>
          <p className="text-muted-foreground">Theo dõi dữ liệu thô gửi đến từ MacroDroid</p>
        </div>
      </div>

      {/* Cấu hình Webhook Card */}
      <Card className="bg-slate-900 text-white border-none shadow-xl overflow-hidden">
        <CardHeader className="border-b border-white/10 bg-white/5">
          <div className="flex items-center gap-2">
            <Settings2 className="w-5 h-5 text-primary" />
            <CardTitle className="text-lg">Cấu hình MacroDroid mới (Quan trọng)</CardTitle>
          </div>
          <CardDescription className="text-slate-400">Vui lòng cập nhật URL mới có chứa mã Admin của bạn</CardDescription>
        </CardHeader>
        <CardContent className="p-6 space-y-6">
          <div className="grid grid-cols-1 gap-6">
            <div className="space-y-3">
              <label className="text-xs font-bold uppercase tracking-widest text-slate-500">HTTP Webhook URL (POST)</label>
              <div className="flex items-center gap-2 bg-black/40 p-3 rounded-xl border border-white/10 group">
                <code className="text-sm text-primary truncate flex-1">{webhookUrl}</code>
                <Button variant="ghost" size="icon" onClick={() => copyToClipboard(webhookUrl)} className="h-8 w-8 text-slate-400 hover:text-white">
                  <Copy className="w-4 h-4" />
                </Button>
              </div>
              <p className="text-[10px] text-amber-400 font-bold">** URL này đã được gắn mã định danh cá nhân để đảm bảo hiển thị Log.</p>
            </div>
          </div>

          <div className="bg-white/5 rounded-2xl p-4 border border-white/5">
            <h4 className="text-sm font-bold mb-3 flex items-center gap-2">
              <ExternalLink className="w-4 h-4 text-primary" /> Mẫu JSON Body cho MacroDroid:
            </h4>
            <div className="bg-black/60 rounded-lg p-4 font-code text-[12px] text-slate-300 leading-relaxed">
              {"{"}<br />
              &nbsp;&nbsp;"webhookKey": "16021986",<br />
              &nbsp;&nbsp;"text": "[[sms_message]]"<br />
              {"}"}
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="relative w-full">
        <Search className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
        <Input 
          placeholder="Tìm trong dữ liệu thô..." 
          className="pl-10 bg-white border-slate-200 h-11 shadow-sm" 
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </div>

      <div className="grid gap-4">
        {loading ? (
          <div className="flex justify-center p-20"><Loader2 className="animate-spin text-primary" /></div>
        ) : filteredLogs.length === 0 ? (
          <Card className="p-20 text-center text-muted-foreground border-dashed bg-white">
            Chưa có Log nào. Hãy copy URL phía trên và gửi thử yêu cầu từ MacroDroid.
          </Card>
        ) : (
          filteredLogs.map((log) => (
            <Card key={log.id} className="bg-white border-slate-100 overflow-hidden group hover:border-primary/20 transition-all shadow-sm">
              <div className="flex flex-col md:flex-row">
                <div className={`md:w-1 w-full h-1 md:h-auto ${
                  log.status === 'success' ? 'bg-emerald-500' : 
                  log.status === 'error' ? 'bg-red-500' : 'bg-blue-500'
                }`} />
                <div className="flex-1 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-3">
                      <div className={`p-2 rounded-lg ${
                        log.status === 'success' ? 'bg-emerald-50' : 
                        log.status === 'error' ? 'bg-red-50' : 'bg-blue-50'
                      }`}>
                        {log.status === 'success' ? <CheckCircle2 className="w-4 h-4 text-emerald-500" /> : 
                         log.status === 'error' ? <AlertTriangle className="w-4 h-4 text-red-500" /> : 
                         <Info className="w-4 h-4 text-blue-500" />}
                      </div>
                      <div>
                        <p className="text-sm font-bold text-slate-800">{log.message}</p>
                        <p className="text-[10px] text-muted-foreground">
                          {log.createdAt?.toDate ? format(log.createdAt.toDate(), 'dd/MM/yyyy HH:mm:ss', { locale: vi }) : '---'}
                        </p>
                      </div>
                    </div>
                  </div>
                  
                  <div className="bg-[#0f1115] rounded-lg p-4 font-code text-[11px] text-emerald-400 overflow-x-auto border border-slate-800 shadow-inner">
                    <span className="text-slate-500 block mb-2">Dữ liệu thô nhận được (Raw Body):</span>
                    <pre className="leading-relaxed whitespace-pre-wrap">
                      {log.rawBody || 'Không có dữ liệu.'}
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
