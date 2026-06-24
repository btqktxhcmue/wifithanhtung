
"use client";

import { useState, useEffect } from 'react';
import { Terminal, Search, Clock, CheckCircle2, XCircle, Loader2, Info, AlertTriangle } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { useFirestore, useUser, errorEmitter, FirestorePermissionError } from '@/firebase';
import { collection, onSnapshot, query, orderBy, limit } from 'firebase/firestore';
import { format } from 'date-fns';
import { vi } from 'date-fns/locale';

export default function WebhookLogs() {
  const { db } = useFirestore();
  const { user } = useUser();
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    if (!db || !user) return;

    // Lắng nghe bản tin log từ collection webhook_logs mới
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

  const filteredLogs = logs.filter(l => 
    l.message?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    l.rawBody?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-20">
      <div className="flex flex-col sm:flex-row justify-between items-center gap-4 text-center sm:text-left">
        <div>
          <h2 className="text-3xl font-bold font-headline">Nhật ký Webhook</h2>
          <p className="text-muted-foreground">Theo dõi toàn bộ các yêu cầu từ MacroDroid gửi đến hệ thống</p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-muted-foreground" />
          <Input 
            placeholder="Tìm theo tin nhắn hoặc dữ liệu thô..." 
            className="pl-10 bg-white border-slate-200" 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      <div className="grid gap-4">
        {loading ? (
          <div className="flex justify-center p-20"><Loader2 className="animate-spin text-primary" /></div>
        ) : filteredLogs.length === 0 ? (
          <Card className="p-20 text-center text-muted-foreground border-dashed bg-white">
            Chưa có bản tin Webhook nào được ghi nhận. Hãy đảm bảo MacroDroid đã gửi đúng Webhook URL.
          </Card>
        ) : (
          filteredLogs.map((log) => (
            <Card key={log.id} className="bg-white border-slate-100 overflow-hidden group hover:border-primary/20 transition-all shadow-sm">
              <div className="flex flex-col md:row">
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
                        <p className={`text-sm font-bold ${
                          log.status === 'success' ? 'text-emerald-700' : 
                          log.status === 'error' ? 'text-red-700' : 'text-slate-800'
                        }`}>{log.message}</p>
                        <p className="text-[10px] text-muted-foreground">
                          {log.createdAt?.toDate ? format(log.createdAt.toDate(), 'dd/MM/yyyy HH:mm:ss', { locale: vi }) : '---'}
                        </p>
                      </div>
                    </div>
                    <Badge variant="outline" className="text-[10px] font-mono opacity-60">ID: {log.id.slice(-6)}</Badge>
                  </div>
                  
                  <div className="bg-[#0f1115] rounded-lg p-4 font-code text-[11px] text-emerald-400 overflow-x-auto border border-slate-800 shadow-inner">
                    <div className="flex gap-3">
                      <Terminal className="w-4 h-4 text-slate-600 flex-shrink-0 mt-0.5" />
                      <div className="flex flex-col gap-1 w-full">
                        <span className="text-slate-500 opacity-50 mb-1">Incoming Request Body:</span>
                        <pre className="leading-relaxed whitespace-pre-wrap">
                          {log.rawBody || 'No data received.'}
                        </pre>
                      </div>
                    </div>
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
