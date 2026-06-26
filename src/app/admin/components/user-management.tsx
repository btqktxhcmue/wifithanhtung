
"use client";

import { useState, useEffect } from 'react';
import { Search, Trash2, Loader2, Calendar, User, Zap, Plus, Lock, UserCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { useFirestore, useUser, errorEmitter, FirestorePermissionError } from '@/firebase';
import { collection, onSnapshot, query, orderBy, deleteDoc, doc, updateDoc, getDoc, setDoc, serverTimestamp, Timestamp } from 'firebase/firestore';
import { format, addHours, addDays, addMonths, isAfter } from 'date-fns';
import { vi } from 'date-fns/locale';
import { useToast } from '@/hooks/use-toast';
import { getMikroTikUsers, upsertMikroTikUser, createMikroTikUser } from '@/actions/mikrotik';
import { cn } from '@/lib/utils';

export default function UserManagement() {
  const { toast } = useToast();
  const { db } = useFirestore();
  const { user } = useUser();
  
  const [hotspotUsers, setHotspotUsers] = useState<any[]>([]);
  const [plans, setPlans] = useState<any[]>([]);
  const [routers, setRouters] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [showExpiredOnly, setShowExpiredOnly] = useState(false);
  
  // Create User States
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [createForm, setCreateForm] = useState({
    fullName: '',
    username: '',
    password: '',
    planId: '',
    months: '1',
    routerId: ''
  });

  // Renewal Dialog States
  const [isRenewDialogOpen, setIsRenewDialogOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<any>(null);
  const [renewPlanId, setRenewPlanId] = useState('');
  const [renewMonths, setRenewMonths] = useState('1');
  const [renewRouterId, setRenewRouterId] = useState('');
  const [isRenewing, setIsRenewing] = useState(false);

  useEffect(() => {
    if (!db || !user) return;

    const usersRef = collection(db, 'admins', user.uid, 'hotspot_users');
    const qUsers = query(usersRef, orderBy('updatedAt', 'desc'));
    
    const unsubUsers = onSnapshot(qUsers, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setHotspotUsers(docs);
      setLoading(false);
    }, (error) => {
      console.error("Lỗi tải người dùng:", error);
      setLoading(false);
    });

    const plansRef = collection(db, 'admins', user.uid, 'plans');
    const unsubPlans = onSnapshot(plansRef, (snapshot) => {
      const pList = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setPlans(pList);
      if (pList.length > 0 && !createForm.planId) {
        setCreateForm(prev => ({ ...prev, planId: pList[0].id }));
      }
    });

    const routersRef = collection(db, 'admins', user.uid, 'routers');
    const unsubRouters = onSnapshot(routersRef, (snapshot) => {
      const rList = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setRouters(rList);
      if (rList.length > 0) {
        if (!renewRouterId) setRenewRouterId(rList[0].id);
        if (!createForm.routerId) setCreateForm(prev => ({ ...prev, routerId: rList[0].id }));
      }
    });

    return () => {
      unsubUsers();
      unsubPlans();
      unsubRouters();
    };
  }, [db, user, renewRouterId, createForm.planId, createForm.routerId]);

  const calculateExpiry = (duration: string, monthsStr: string, start: Date) => {
    const val = parseInt(duration) || 30;
    const m = parseFloat(monthsStr) || 1;
    const d = duration.toLowerCase();
    if (d.includes('giờ') || d.includes('hour')) return addHours(start, val * m);
    if (d.includes('ngày') || d.includes('day')) return addDays(start, Math.round(val * m));
    if (d.includes('tháng') || d.includes('month')) return addDays(start, Math.round(val * 30 * m));
    return addMonths(start, Math.round(m));
  };

  const handleCreateUser = async () => {
    if (!db || !user || !createForm.username || !createForm.password || !createForm.planId || !createForm.routerId) {
      toast({ variant: "destructive", title: "Thiếu thông tin", description: "Vui lòng điền đầy đủ các trường." });
      return;
    }

    setIsCreating(true);
    try {
      const plan = plans.find(p => p.id === createForm.planId);
      const routerConfig = routers.find(r => r.id === createForm.routerId);
      if (!plan || !routerConfig) throw new Error("Không tìm thấy cấu hình");

      const userFsId = createForm.username.trim().replace(/[^a-zA-Z0-9]/g, '_');
      const userRef = doc(db, 'admins', user.uid, 'hotspot_users', userFsId);
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        toast({ variant: "destructive", title: "Lỗi", description: "Tên đăng nhập này đã tồn tại." });
        setIsCreating(false);
        return;
      }

      const now = new Date();
      const newExpiryDate = calculateExpiry(plan.duration, createForm.months, now);
      const expiryStr = format(newExpiryDate, 'yyyy-MM-dd');

      const mtAuth = { host: routerConfig.host, port: routerConfig.port, username: routerConfig.username, password: routerConfig.password };
      const mtResult = await createMikroTikUser({ ...mtAuth, hotspotUser: createForm.username.trim(), hotspotPass: createForm.password, profile: plan.mikrotikProfile, comment: expiryStr });

      if (!mtResult.success) {
        toast({ variant: "destructive", title: "Lỗi Router", description: mtResult.message });
        setIsCreating(false);
        return;
      }

      await setDoc(userRef, { username: createForm.username.trim(), password: createForm.password, fullName: createForm.fullName.trim() || 'Khách hàng', status: 'active', planName: plan.name, routerName: routerConfig.name, expiredAt: Timestamp.fromDate(newExpiryDate), updatedAt: serverTimestamp(), createdAt: serverTimestamp() });
      toast({ title: "Thành công", description: `Đã tạo tài khoản ${createForm.username} đến ${expiryStr}.` });
      setIsCreateDialogOpen(false);
    } catch (error: any) {
      toast({ variant: "destructive", title: "Lỗi", description: error.message });
    } finally {
      setIsCreating(false);
    }
  };

  const handleManualRenew = async () => {
    if (!db || !user || !selectedUser || !renewPlanId || !renewRouterId) return;
    setIsRenewing(true);
    try {
      const plan = plans.find(p => p.id === renewPlanId);
      const routerConfig = routers.find(r => r.id === renewRouterId);
      if (!plan || !routerConfig) throw new Error("Không tìm thấy cấu hình");

      const now = new Date();
      let currentExpiry = selectedUser.expiredAt?.toDate ? selectedUser.expiredAt.toDate() : null;
      const baseDate = (currentExpiry && isAfter(currentExpiry, now)) ? currentExpiry : now;
      const newExpiryDate = calculateExpiry(plan.duration, renewMonths, baseDate);
      const expiryStr = format(newExpiryDate, 'yyyy-MM-dd');

      const mtAuth = { host: routerConfig.host, port: routerConfig.port, username: routerConfig.username, password: routerConfig.password };
      const usersRes = await getMikroTikUsers(mtAuth);
      const existingMtUser = usersRes.success && Array.isArray(usersRes.data) ? usersRes.data.find((u: any) => u.name === selectedUser.username) : null;

      let mtResult;
      if (existingMtUser) {
        mtResult = await upsertMikroTikUser(mtAuth, { '.id': existingMtUser['.id'], name: selectedUser.username, password: selectedUser.password, profile: plan.mikrotikProfile, comment: expiryStr, disabled: 'false' }, true);
      } else {
        mtResult = await createMikroTikUser({ ...mtAuth, hotspotUser: selectedUser.username, hotspotPass: selectedUser.password, profile: plan.mikrotikProfile, comment: expiryStr });
      }

      if (!mtResult.success) {
        toast({ variant: "destructive", title: "Lỗi Router", description: mtResult.message });
        setIsRenewing(false);
        return;
      }

      await updateDoc(doc(db, 'admins', user.uid, 'hotspot_users', selectedUser.id), { status: 'active', planName: plan.name, routerName: routerConfig.name, expiredAt: Timestamp.fromDate(newExpiryDate), updatedAt: serverTimestamp() });
      toast({ title: "Gia hạn thành công", description: `Đã cập nhật tài khoản ${selectedUser.username} đến ${expiryStr}.` });
      setIsRenewDialogOpen(false);
    } catch (error: any) {
      toast({ variant: "destructive", title: "Lỗi", description: error.message });
    } finally {
      setIsRenewing(false);
    }
  };

  const filteredUsers = hotspotUsers.filter(u => {
    const matchesSearch = u.username?.toLowerCase().includes(searchTerm.toLowerCase()) || u.fullName?.toLowerCase().includes(searchTerm.toLowerCase()) || u.planName?.toLowerCase().includes(searchTerm.toLowerCase());
    if (!showExpiredOnly) return matchesSearch;
    const isActuallyExpired = u.status === 'expired' || (u.expiredAt?.toDate && isAfter(new Date(), u.expiredAt.toDate()));
    return matchesSearch && isActuallyExpired;
  });

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-20">
      <div className="flex flex-col sm:flex-row justify-between items-center gap-4 text-center sm:text-left">
        <div className="w-full"><h2 className="text-2xl sm:text-3xl font-bold font-headline text-slate-800">Tài khoản trên Web</h2><p className="text-muted-foreground text-sm">Quản lý khách hàng đăng ký qua trang chủ</p></div>
        <div className="flex flex-col sm:flex-row items-center gap-2 w-full sm:w-auto">
          <Input placeholder="Tìm kiếm..." className="bg-white border-slate-200 h-10 shadow-sm rounded-xl" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
          <Button onClick={() => setIsCreateDialogOpen(true)} className="gap-2 h-10 w-full sm:w-auto font-bold shadow-lg shadow-primary/20 rounded-xl"><Plus className="w-4 h-4" /> Thêm Tài Khoản</Button>
        </div>
      </div>
      <Card className="bg-white border-slate-100 shadow-sm overflow-hidden rounded-2xl">
        <CardContent className="p-0">
          <div className="w-full overflow-x-auto custom-scrollbar">
            <div className="min-w-[900px] w-full">
              <Table>
                <TableHeader><TableRow className="bg-slate-50/50"><TableHead>Khách hàng</TableHead><TableHead>Tài khoản</TableHead><TableHead>Gói cước</TableHead><TableHead>Ngày hết hạn</TableHead><TableHead>Trạng thái</TableHead><TableHead className="text-right">Thao tác</TableHead></TableRow></TableHeader>
                <TableBody>
                  {loading ? <TableRow><TableCell colSpan={6} className="h-48 text-center"><Loader2 className="animate-spin mr-2" /> Đang tải...</TableCell></TableRow> : filteredUsers.map((u) => (
                    <TableRow key={u.id} className="hover:bg-slate-50/30 group">
                      <TableCell className="py-4"><div className="flex flex-col"><span className="font-bold text-sm">{u.fullName}</span><span className="text-[10px] text-muted-foreground">Router: {u.routerName}</span></div></TableCell>
                      <TableCell><div className="flex items-center gap-2 text-xs"><User className="w-3.5 h-3.5" />{u.username}</div></TableCell>
                      <TableCell><Badge variant="outline" className="bg-blue-50 border-blue-100 text-blue-600 text-[10px] font-bold">{u.planName}</Badge></TableCell>
                      <TableCell className="text-[11px] font-medium">{u.expiredAt?.toDate ? format(u.expiredAt.toDate(), 'dd/MM/yyyy') : '---'}</TableCell>
                      <TableCell><Badge className={cn("text-[10px] font-bold", isAfter(new Date(), u.expiredAt?.toDate() || 0) ? 'bg-red-50 text-red-600' : 'bg-green-50 text-green-600')}>{isAfter(new Date(), u.expiredAt?.toDate() || 0) ? 'Hết hạn' : 'Hoạt động'}</Badge></TableCell>
                      <TableCell className="text-right"><Button variant="ghost" size="icon" onClick={() => { setSelectedUser(u); setIsRenewing(false); setIsRenewDialogOpen(true); }} className="h-8 w-8 text-primary"><Zap className="w-4 h-4" /></Button></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        </CardContent>
      </Card>
      {/* Dialogs updated to use select values that match calculation logic */}
      <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
        <DialogContent className="w-[95%] sm:max-w-[450px] rounded-2xl">
          <DialogHeader><DialogTitle>Tạo Tài Khoản Mới</DialogTitle></DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2"><Label className="text-xs font-bold uppercase">Tên đăng nhập Wi-Fi</Label><Input value={createForm.username} onChange={(e) => setCreateForm({...createForm, username: e.target.value})} /></div>
            <div className="grid gap-2"><Label className="text-xs font-bold uppercase">Thời gian</Label>
              <Select value={createForm.months} onValueChange={(v) => setCreateForm({...createForm, months: v})}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="0.25">1 Tuần</SelectItem><SelectItem value="1">1 Tháng</SelectItem><SelectItem value="3">3 Tháng</SelectItem></SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter><Button onClick={handleCreateUser} disabled={isCreating} className="w-full">Tạo & Kích hoạt</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
