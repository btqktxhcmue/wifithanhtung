"use client";

import { useState, useEffect } from 'react';
import { Terminal, Search, Clock, CheckCircle2, XCircle, Loader2 } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { useFirestore, useUser, errorEmitter, FirestorePermissionError } from '@/firebase';
import { collection, onSnapshot, query, orderBy } from 'firebase/firestore';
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

    const txRef = collection(db, 'admins', user.uid, 'transactions');
    const q = query(txRef, orderBy('createdAt', 'desc'));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        setLogs(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
        setLoading(false);
      },
      (error) => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: txRef.path,
          operation: 'list',
        }));
      }
    );

    return () => unsubscribe();
  }, [db, user]);

  const filteredLogs = logs.filter(l => 
    l.username?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    l.webhookLog?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    l.planName?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-20">
      <div className="flex flex-col sm:flex-row justify-between items-center gap-4 text-center sm:text-left">
        <div>
          <h2 className="text-3xl font-bold font-headline">Webhook Logs</h2>
          <p className="text-muted-foreground">Nhật ký chi tiết quá trình xử lý kích hoạt tự động</p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-muted-foreground" />
          <Input 
            placeholder="Tìm theo tên hoặc nội dung log..." 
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
            Chưa có nhật ký Webhook nào được ghi nhận.
          </Card>
        ) : (
          filteredLogs.map((log) => (
            <Card key={log.id} className="bg-white border-slate-100 overflow-hidden group hover:border-primary/20 transition-all shadow-sm">
              <div className="flex flex-col md:flex-row">
                <div className={`md:w-1 w-full h-1 md:h-auto ${
                  log.status === 'success' ? 'bg-emerald-500' : 
                  log.status === 'pending' ? 'bg-amber-500' : 'bg-red-500'
                }`} />
                <div className="flex-1 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                        <Clock className="w-4 h-4 text-slate-400" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-bold text-slate-800">{log.username}</p>
                          <Badge variant="outline" className="text-[9px] h-4 bg-slate-50 uppercase tracking-tighter">
                            {log.planName}
                          </Badge>
                        </div>
                        <p className="text-[10px] text-muted-foreground">
                          {log.createdAt?.toDate ? format(log.createdAt.toDate(), 'dd/MM/yyyy HH:mm:ss', { locale: vi }) : '---'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className={
                        log.status === 'success' ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 
                        log.status === 'pending' ? 'bg-amber-50 text-amber-600 border-amber-100' : 
                        'bg-red-50 text-red-600 border-red-100'
                      }>
                        {log.status === 'success' && <CheckCircle2 className="w-3 h-3 mr-1" />}
                        {log.status === 'pending' && <Loader2 className="w-3 h-3 mr-1 animate-spin" />}
                        {log.status === 'failed' && <XCircle className="w-3 h-3 mr-1" />}
                        {log.status === 'success' ? 'Thành công' : log.status === 'pending' ? 'Đang xử lý' : 'Thất bại'}
                      </Badge>
                      <Badge variant="secondary" className="text-[10px] font-mono opacity-60">ID: {log.id.slice(-6)}</Badge>
                    </div>
                  </div>
                  
                  <div className="bg-[#0f1115] rounded-xl p-5 font-code text-xs text-emerald-400 overflow-x-auto border border-slate-800 shadow-inner">
                    <div className="flex gap-3">
                      <Terminal className="w-4 h-4 text-slate-600 flex-shrink-0 mt-0.5" />
                      <div className="flex flex-col gap-1 w-full">
                        <span className="text-slate-500 opacity-50 mb-1"># mikro-automation-v1.0</span>
                        <p className="leading-relaxed whitespace-pre-wrap">
                          {log.webhookLog || '> Waiting for inbound webhook data...'}
                        </p>
                        {log.status === 'success' && (
                          <span className="text-emerald-500/50 mt-2">✓ Process completed successfully.</span>
                        )}
                        {log.status === 'failed' && (
                          <span className="text-red-400/50 mt-2">✗ Process terminated with errors.</span>
                        )}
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
