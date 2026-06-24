
"use client";

import { useState, useEffect } from 'react';
import { CreditCard, Search, ArrowDownCircle, ArrowUpCircle, CheckCircle, Clock, XCircle, Loader2, Info } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useFirestore, useUser, errorEmitter, FirestorePermissionError } from '@/firebase';
import { collection, onSnapshot, query, orderBy } from 'firebase/firestore';
import { format } from 'date-fns';
import { vi } from 'date-fns/locale';

export default function TransactionHistory() {
  const { db } = useFirestore();
  const { user } = useUser();
  const [transactions, setTransactions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    if (!db || !user) return;

    const txRef = collection(db, 'admins', user.uid, 'transactions');
    const q = query(txRef, orderBy('createdAt', 'desc'));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        setTransactions(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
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

  const filteredTransactions = transactions.filter(t => 
    t.username?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    t.planName?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex flex-col sm:flex-row justify-between items-center sm:items-center gap-4 text-center sm:text-left">
        <div>
          <h2 className="text-3xl font-bold font-headline">Lịch sử Giao dịch</h2>
          <p className="text-muted-foreground">Theo dõi doanh thu và trạng thái thanh toán VietQR</p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-muted-foreground" />
          <Input 
            placeholder="Tìm giao dịch..." 
            className="pl-10 bg-white/5 border-white/10 h-10" 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      <Card className="bg-card/40 border-white/5">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="border-white/5 hover:bg-transparent">
                <TableHead>Người dùng</TableHead>
                <TableHead>Gói cước</TableHead>
                <TableHead>Số tiền</TableHead>
                <TableHead>Trạng thái</TableHead>
                <TableHead>Nhật ký Webhook</TableHead>
                <TableHead>Thời gian</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-48 text-center"><Loader2 className="animate-spin inline-block mr-2" /> Đang tải...</TableCell>
                </TableRow>
              ) : filteredTransactions.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-48 text-center text-muted-foreground">Chưa có giao dịch nào.</TableCell>
                </TableRow>
              ) : (
                filteredTransactions.map((t) => (
                  <TableRow key={t.id} className="border-white/5 hover:bg-white/5">
                    <TableCell className="font-medium">{t.username}</TableCell>
                    <TableCell>{t.planName}</TableCell>
                    <TableCell className="font-bold text-accent">
                      {Number(t.amount).toLocaleString()}đ
                    </TableCell>
                    <TableCell>
                      <Badge className={
                        t.status === 'success' ? 'bg-green-500/20 text-green-400 border-none' : 
                        t.status === 'pending' ? 'bg-orange-500/20 text-orange-400 border-none' : 
                        'bg-red-500/20 text-red-400 border-none'
                      }>
                        {t.status === 'success' ? 'Thành công' : t.status === 'pending' ? 'Chờ thanh toán' : 'Thất bại'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <div className="flex items-center gap-1 cursor-help max-w-[200px] truncate text-xs text-muted-foreground">
                              {t.webhookLog ? (
                                <><Info className="w-3.5 h-3.5 text-blue-400" /> {t.webhookLog}</>
                              ) : 'Chưa có log'}
                            </div>
                          </TooltipTrigger>
                          <TooltipContent className="max-w-xs">
                            <p>{t.webhookLog || 'Hệ thống chưa nhận được dữ liệu từ Webhook cho giao dịch này.'}</p>
                          </TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                    </TableCell>
                    <TableCell className="text-xs">
                      {t.createdAt?.toDate ? format(t.createdAt.toDate(), 'dd/MM/yyyy HH:mm', { locale: vi }) : '---'}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
