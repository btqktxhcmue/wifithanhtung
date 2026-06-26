
"use client";

import { useState, useEffect } from 'react';
import { Search, Trash2, Loader2, Info, CheckCircle2, DollarSign, Package, User, AlertTriangle } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useFirestore, useUser, errorEmitter, FirestorePermissionError } from '@/firebase';
import { collection, onSnapshot, query, orderBy, limit, doc, deleteDoc, updateDoc, getDoc, setDoc, serverTimestamp, Timestamp } from 'firebase/firestore';
import { format, addHours, addDays, addMonths, isAfter } from 'date-fns';
import { vi } from 'date-fns/locale';
import { useToast } from '@/hooks/use-toast';
import { getMikroTikUsers, upsertMikroTikUser, createMikroTikUser } from '@/actions/mikrotik';
import { cn } from '@/lib/utils';

export default function TransactionHistory() {
  const { toast } = useToast();
  const { db } = useFirestore();
  const { user } = useUser();
  const [transactions, setTransactions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [isDeletingAll, setIsDeletingAll] = useState(false);

  useEffect(() => {
    if (!db || !user) return;

    const txRef = collection(db, 'admins', user.uid, 'transactions');
    const q = query(txRef, orderBy('createdAt', 'desc'), limit(100));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setTransactions(docs);
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: txRef.path,
          operation: 'list',
        }));
      }
    );

    return () => unsubscribe();
  }, [db, user]);

  const handleDelete = async (id: string) => {
    if (!db || !user || !confirm('Xóa giao dịch này khỏi lịch sử?')) return;
    const docRef = doc(db, 'admins', user.uid, 'transactions', id);
    deleteDoc(docRef).catch(e => {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: docRef.path,
        operation: 'delete',
      }));
    });
  };

  const handleDeleteAll = async () => {
    if (!db || !user || transactions.length === 0) return;
    if (!confirm('CẢNH BÁO: Bạn có muốn xóa TOÀN BỘ 100 giao dịch mới nhất?')) return;

    setIsDeletingAll(true);
    try {
      const deletePromises = transactions.map(t => 
        deleteDoc(doc(db, 'admins', user.uid, 'transactions', t.id))
      );
      await Promise.all(deletePromises);
      toast({ title: "Thành công", description: "Đã xóa sạch lịch sử giao dịch." });
    } catch (error: any) {
      toast({ variant: "destructive", title: "Lỗi", description: "Không thể xóa toàn bộ dữ liệu." });
    } finally {
      setIsDeletingAll(false);
    }
  };

  const handleManualActivate = async (tx: any) => {
    if (!db || !user) return;
    setProcessingId(tx.id);

    try {
      const routerSnap = await getDoc(doc(db, 'admins', user.uid, 'routers', tx.routerId));
      const planSnap = await getDoc(doc(db, 'admins', user.uid, 'plans', tx.planId));

      if (!routerSnap.exists() || !planSnap.exists()) {
        toast({ variant: "destructive", title: "Lỗi cấu hình", description: "Không tìm thấy Router hoặc Gói cước." });
        setProcessingId(null);
        return;
      }

      const routerConfig = routerSnap.data();
      const planConfig = planSnap.data();

      const userFsId = tx.username.replace(/[^a-zA-Z0-9]/g, '_');
      const userRef = doc(db, 'admins', user.uid, 'hotspot_users', userFsId);
      const existingUserSnap = await getDoc(userRef);
      let currentExpiry: Date | undefined = undefined;
      let isNewUser = !existingUserSnap.exists();

      if (existingUserSnap.exists()) {
        const userData = existingUserSnap.data();
        if (userData.expiredAt) {
          currentExpiry = userData.expiredAt.toDate();
        }
      }

      const calculateExpiry = (duration: string, monthsStr: string, baseDate?: Date) => {
        const now = new Date();
        const base = (baseDate && isAfter(baseDate, now)) ? baseDate : now;
        const val = parseInt(duration) || 30;
        const m = parseFloat(monthsStr) || 1;
        const d = duration.toLowerCase();
        if (d.includes('giờ') || d.includes('hour')) return addHours(base, val * m);
        if (d.includes('ngày') || d.includes('day')) return addDays(base, Math.round(val * m));
        if (d.includes('tháng') || d.includes('month')) return addDays(base, Math.round(val * 30 * m));
        return addMonths(base, Math.round(m));
      };

      const expiryDate = calculateExpiry(planConfig.duration, tx.months || "1", currentExpiry);
      const expiryStr = format(expiryDate, 'yyyy-MM-dd');

      const mtAuth = {
        host: routerConfig.host, port: routerConfig.port,
        username: routerConfig.username, password: routerConfig.password
      };

      const usersRes = await getMikroTikUsers(mtAuth);
      const existingMtUser = usersRes.success && Array.isArray(usersRes.data) 
        ? usersRes.data.find((u: any) => u.name === tx.username)
        : null;

      let mtResult;
      if (existingMtUser) {
        mtResult = await upsertMikroTikUser(mtAuth, {
          '.id': existingMtUser['.id'],
          name: tx.username, 
          password: tx.password,
          profile: planConfig.mikrotikProfile, 
          comment: expiryStr, 
          disabled: 'false'
        }, true);
      } else {
        mtResult = await createMikroTikUser({
          ...mtAuth,
          hotspotUser: tx.username, 
          hotspotPass: tx.password,
          profile: planConfig.mikrotikProfile, 
          comment: expiryStr
        });
      }

      if (!mtResult.success) {
        toast({ variant: "destructive", title: "Lỗi Router", description: mtResult.message });
        setProcessingId(null);
        return;
      }

      const txDocRef = doc(db, 'admins', user.uid, 'transactions', tx.id);
      await updateDoc(txDocRef, { 
        status: 'success', 
        webhookLog: `Xác nhận thủ công bởi Admin. Hạn mới: ${expiryStr}`,
        activatedAt: serverTimestamp()
      });
      
      await setDoc(userRef, {
        username: tx.username, 
        password: tx.password,
        fullName: tx.fullName || '',
        status: 'active', 
        planName: planConfig.name, 
        routerName: routerConfig.name,
        expiredAt: Timestamp.fromDate(expiryDate), 
        updatedAt: serverTimestamp(),
        createdAt: isNewUser ? serverTimestamp() : existingUserSnap.data()?.createdAt || serverTimestamp()
      }, { merge: true });

      toast({ title: "Thành công", description: `Đã kích hoạt và cộng dồn cho ${tx.username}.` });
    } catch (e: any) {
      toast({ variant: "destructive", title: "Lỗi", description: e.message });
    } finally {
      setProcessingId(null);
    }
  };

  const filteredTransactions = transactions.filter(t => 
    t.username?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    t.planName?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getFriendlyPlanName = (name: string) => {
    if (!name) return 'Gói cước';
    const isFirestoreId = /^[a-zA-Z0-9]{20}$/.test(name);
    if (isFirestoreId) return 'Gói cước';
    return name;
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-20 px-1 sm:px-0">
      <div className="flex flex-col sm:flex-row justify-between items-center gap-4 text-center sm:text-left">
        <div className="w-full">
          <h2 className="text-2xl sm:text-3xl font-bold font-headline text-slate-800">Lịch sử Giao dịch</h2>
          <p className="text-muted-foreground text-sm">Quản lý tối đa 100 bản tin gần nhất</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-2.5 w-4 h-4 text-muted-foreground" />
            <Input 
              placeholder="Tìm tên hoặc gói..." 
              className="pl-10 bg-white border-slate-200 h-10 shadow-sm rounded-xl" 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <Button 
            variant="destructive" 
            size="sm" 
            className="gap-2 h-10 shadow-lg shadow-red-500/10 rounded-xl font-bold"
            onClick={handleDeleteAll}
            disabled={isDeletingAll || transactions.length === 0}
          >
            {isDeletingAll ? <Loader2 className="w-4 h-4 animate-spin" /> : <AlertTriangle className="w-4 h-4" />}
            Xóa Tất Cả
          </Button>
        </div>
      </div>

      <Card className="bg-white border-slate-100 shadow-sm rounded-2xl overflow-hidden">
        <CardContent className="p-0">
          <div className="overflow-x-auto custom-scrollbar">
            <div className="min-w-[900px]">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/50 hover:bg-transparent">
                    <TableHead className="font-bold whitespace-nowrap px-4"><div className="flex items-center gap-2"><User className="w-4 h-4" /> Người dùng</div></TableHead>
                    <TableHead className="font-bold whitespace-nowrap px-4"><div className="flex items-center gap-2"><Package className="w-4 h-4" /> Gói cước</div></TableHead>
                    <TableHead className="font-bold whitespace-nowrap px-4"><div className="flex items-center gap-2"><DollarSign className="w-4 h-4" /> Số tiền</div></TableHead>
                    <TableHead className="font-bold whitespace-nowrap px-4 text-center">Trạng thái</TableHead>
                    <TableHead className="font-bold whitespace-nowrap px-4">Nhật ký</TableHead>
                    <TableHead className="font-bold whitespace-nowrap px-4">Thời gian</TableHead>
                    <TableHead className="text-right font-bold whitespace-nowrap px-4">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={7} className="h-48 text-center"><Loader2 className="animate-spin inline-block mr-2" /> Đang tải...</TableCell>
                    </TableRow>
                  ) : filteredTransactions.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="h-48 text-center text-muted-foreground text-xs">Chưa có giao dịch nào.</TableCell>
                    </TableRow>
                  ) : (
                    filteredTransactions.map((t) => (
                      <TableRow key={t.id} className="hover:bg-slate-50/30 transition-colors group">
                        <TableCell className="px-4 py-3">
                          <div className="flex flex-col whitespace-nowrap">
                            <span className="text-slate-900 font-bold text-sm">{t.username}</span>
                            <span className="text-[9px] text-muted-foreground uppercase font-medium">{t.fullName || 'Khách vãng lai'}</span>
                          </div>
                        </TableCell>
                        <TableCell className="px-4">
                          <Badge variant="secondary" className="bg-blue-50 text-blue-700 border-blue-100 text-[10px] font-bold whitespace-nowrap px-2">
                            {getFriendlyPlanName(t.planName)}
                          </Badge>
                        </TableCell>
                        <TableCell className="px-4">
                          <span className="font-black text-primary text-sm whitespace-nowrap">
                            {Number(t.amount).toLocaleString()}đ
                          </span>
                        </TableCell>
                        <TableCell className="px-4 text-center">
                          <Badge className={cn(
                            "text-[10px] shadow-none font-bold whitespace-nowrap px-2 py-0.5",
                            t.status === 'success' ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 
                            t.status === 'pending' ? 'bg-orange-50 text-orange-600 border-orange-100' : 
                            'bg-red-50 text-red-600 border-red-100'
                          )}>
                            {t.status === 'success' ? 'Thành công' : t.status === 'pending' ? 'Chờ thanh toán' : 'Thất bại'}
                          </Badge>
                        </TableCell>
                        <TableCell className="px-4">
                          <TooltipProvider>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <div className="flex items-center gap-1 cursor-help max-w-[120px] truncate text-[11px] text-muted-foreground whitespace-nowrap font-medium">
                                  {t.webhookLog ? (
                                    <><Info className="w-3 h-3 text-blue-400" /> {t.webhookLog}</>
                                  ) : 'Trống'}
                                </div>
                              </TooltipTrigger>
                              <TooltipContent className="max-w-xs">
                                <p className="text-xs">{t.webhookLog || 'Hệ thống chưa nhận được dữ liệu.'}</p>
                              </TooltipContent>
                            </Tooltip>
                          </TooltipProvider>
                        </TableCell>
                        <TableCell className="px-4">
                          <span className="text-[10px] text-muted-foreground whitespace-nowrap font-medium">
                            {t.createdAt?.toDate ? format(t.createdAt.toDate(), 'HH:mm dd/MM/yy', { locale: vi }) : '---'}
                          </span>
                        </TableCell>
                        <TableCell className="text-right px-4">
                          <div className="flex justify-end gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                            {t.status === 'pending' && (
                              <Button 
                                variant="ghost" 
                                size="icon" 
                                className="h-8 w-8 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 shrink-0"
                                onClick={() => handleManualActivate(t)}
                                disabled={processingId === t.id}
                                title="Kích hoạt & Cộng dồn"
                              >
                                {processingId === t.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                              </Button>
                            )}
                            <Button 
                              variant="ghost" 
                              size="icon" 
                              className="h-8 w-8 text-slate-400 hover:text-red-500 hover:bg-red-50 shrink-0"
                              onClick={() => handleDelete(t.id)}
                              title="Xóa giao dịch"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
