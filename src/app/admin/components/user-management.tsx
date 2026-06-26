
"use client";

import { useState, useEffect } from 'react';
import { Globe, Search, Trash2, Loader2, Calendar, User, Shield, Activity, Zap, RefreshCw, Save, MapPin, Clock, AlertCircle, Filter } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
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
      setPlans(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });

    const routersRef = collection(db, 'admins', user.uid, 'routers');
    const unsubRouters = onSnapshot(routersRef, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setRouters(docs);
      if (docs.length > 0 && !renewRouterId) setRenewRouterId(docs[0].id);
    });

    return () => {
      unsubUsers();
      unsubPlans();
      unsubRouters();
    };
  }, [db, user, renewRouterId]);

  const handleDeleteUser = async (id: string) => {
    if (!db || !user || !confirm('Xóa tài khoản này khỏi hệ thống Cloud?')) return;
    const docRef = doc(db, 'admins', user.uid, 'hotspot_users', id);
    deleteDoc(docRef)
      .then(() => toast({ title: "Đã xóa", description: "Dữ liệu người dùng đã được gỡ bỏ." }))
      .catch(e => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: docRef.path,
          operation: 'delete',
        }));
      });
  };

  const openRenewDialog = (targetUser: any) => {
    setSelectedUser(targetUser);
    const matchedPlan = plans.find(p => p.name === targetUser.planName);
    if (matchedPlan) setRenewPlanId(matchedPlan.id);
    setIsRenewDialogOpen(true);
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

      const calculateExpiry = (duration: string, monthsStr: string, start: Date) => {
        const val = parseInt(duration) || 30;
        const m = parseInt(monthsStr) || 1;
        const d = duration.toLowerCase();
        if (d.includes('giờ') || d.includes('hour')) return addHours(start, val * m);
        if (d.includes('ngày') || d.includes('day')) return addDays(start, val * m);
        return addMonths(start, m);
      };

      const newExpiryDate = calculateExpiry(plan.duration, renewMonths, baseDate);
      const expiryStr = format(newExpiryDate, 'yyyy-MM-dd');

      const mtAuth = {
        host: routerConfig.host, port: routerConfig.port,
        username: routerConfig.username, password: routerConfig.password
      };

      const usersRes = await getMikroTikUsers(mtAuth);
      const existingMtUser = usersRes.success && Array.isArray(usersRes.data) 
        ? usersRes.data.find((u: any) => u.name === selectedUser.username)
        : null;

      let mtResult;
      if (existingMtUser) {
        mtResult = await upsertMikroTikUser(mtAuth, {
          '.id': existingMtUser['.id'],
          name: selectedUser.username,
          password: selectedUser.password,
          profile: plan.mikrotikProfile,
          comment: expiryStr,
          disabled: 'false'
        }, true);
      } else {
        mtResult = await createMikroTikUser({
          ...mtAuth,
          hotspotUser: selectedUser.username,
          hotspotPass: selectedUser.password,
          profile: plan.mikrotikProfile,
          comment: expiryStr
        });
      }

      if (!mtResult.success) {
        toast({ variant: "destructive", title: "Lỗi Router", description: mtResult.message });
        setIsRenewing(false);
        return;
      }

      const userRef = doc(db, 'admins', user.uid, 'hotspot_users', selectedUser.id);
      await updateDoc(userRef, {
        status: 'active',
        planName: plan.name,
        routerName: routerConfig.name,
        expiredAt: Timestamp.fromDate(newExpiryDate),
        updatedAt: serverTimestamp()
      });

      toast({ title: "Gia hạn thành công", description: `Đã cập nhật tài khoản ${selectedUser.username} đến ngày ${expiryStr}.` });
      setIsRenewDialogOpen(false);
    } catch (error: any) {
      toast({ variant: "destructive", title: "Lỗi", description: error.message });
    } finally {
      setIsRenewing(false);
    }
  };

  const filteredUsers = hotspotUsers.filter(u => {
    const matchesSearch = u.username?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      u.fullName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      u.planName?.toLowerCase().includes(searchTerm.toLowerCase());
    
    if (!showExpiredOnly) return matchesSearch;
    
    const isActuallyExpired = u.status === 'expired' || (u.expiredAt?.toDate && isAfter(new Date(), u.expiredAt.toDate()));
    return matchesSearch && isActuallyExpired;
  });

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-20 px-1 sm:px-0">
      <div className="flex flex-col sm:flex-row justify-between items-center gap-4 text-center sm:text-left">
        <div className="w-full">
          <h2 className="text-2xl sm:text-3xl font-bold font-headline text-slate-800">Tài khoản trên Web</h2>
          <p className="text-muted-foreground text-sm">Quản lý khách hàng đăng ký qua trang chủ</p>
        </div>
        <div className="flex flex-col sm:flex-row items-center gap-2 w-full sm:w-auto">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-2.5 w-4 h-4 text-muted-foreground" />
            <Input 
              placeholder="Tìm kiếm..." 
              className="pl-10 bg-white border-slate-200 h-10 shadow-sm rounded-xl" 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <Button 
            variant={showExpiredOnly ? "destructive" : "outline"}
            size="sm"
            onClick={() => setShowExpiredOnly(!showExpiredOnly)}
            className={cn(
              "gap-2 h-10 w-full sm:w-auto font-bold transition-all shrink-0 rounded-xl",
              showExpiredOnly && "shadow-lg shadow-red-500/20"
            )}
          >
            <Filter className="w-4 h-4" />
            {showExpiredOnly ? "Xem: Hết hạn" : "Lọc Hết Hạn"}
          </Button>
        </div>
      </div>

      <Card className="bg-white border-slate-100 shadow-sm overflow-hidden rounded-2xl">
        <CardContent className="p-0">
          <div className="overflow-x-auto custom-scrollbar">
            <div className="min-w-[900px]">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/50 hover:bg-transparent">
                    <TableHead className="px-4 whitespace-nowrap font-bold text-slate-700">Khách hàng</TableHead>
                    <TableHead className="px-4 whitespace-nowrap font-bold text-slate-700">Tên tài khoản</TableHead>
                    <TableHead className="px-4 whitespace-nowrap font-bold text-slate-700">Gói cước</TableHead>
                    <TableHead className="px-4 whitespace-nowrap font-bold text-slate-700">Ngày hết hạn</TableHead>
                    <TableHead className="px-4 whitespace-nowrap font-bold text-slate-700">Trạng thái</TableHead>
                    <TableHead className="text-right px-4 whitespace-nowrap font-bold text-slate-700">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={6} className="h-48 text-center">
                        <Loader2 className="animate-spin inline-block mr-2" /> 
                        <span className="text-xs">Đang tải...</span>
                      </TableCell>
                    </TableRow>
                  ) : filteredUsers.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="h-48 text-center text-muted-foreground">
                        <span className="text-xs">
                          {searchTerm || showExpiredOnly ? "Không tìm thấy kết quả." : "Chưa có tài khoản nào."}
                        </span>
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredUsers.map((u) => {
                      const isActuallyExpired = u.status === 'expired' || (u.expiredAt?.toDate && isAfter(new Date(), u.expiredAt.toDate()));
                      return (
                        <TableRow key={u.id} className="hover:bg-slate-50/30 transition-colors group">
                          <TableCell className="px-4 py-4">
                            <div className="flex flex-col">
                              <span className="font-bold text-slate-900 text-sm whitespace-nowrap">{u.fullName || 'Chưa cập nhật'}</span>
                              <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider whitespace-nowrap">Router: {u.routerName || 'Mặc định'}</span>
                            </div>
                          </TableCell>
                          <TableCell className="px-4">
                            <div className="flex items-center gap-2 text-xs text-slate-600 whitespace-nowrap">
                              <User className="w-3.5 h-3.5 shrink-0 text-primary/70" />
                              <span className="font-medium">{u.username}</span>
                            </div>
                          </TableCell>
                          <TableCell className="px-4">
                            <Badge variant="outline" className="bg-blue-50 border-blue-100 text-blue-600 text-[10px] whitespace-nowrap font-bold">
                              {u.planName}
                            </Badge>
                          </TableCell>
                          <TableCell className="px-4">
                            <div className="flex items-center gap-2 text-[11px] text-slate-600 whitespace-nowrap font-medium">
                              <Calendar className="w-3.5 h-3.5 shrink-0 text-primary/70" />
                              {u.expiredAt?.toDate ? format(u.expiredAt.toDate(), 'dd/MM/yyyy', { locale: vi }) : '---'}
                            </div>
                          </TableCell>
                          <TableCell className="px-4">
                            <Badge className={cn(
                              "text-[10px] whitespace-nowrap px-2 py-0.5 shadow-none font-bold",
                              !isActuallyExpired ? 'bg-green-50 text-green-600 border-green-200' : 'bg-red-50 text-red-600 border-red-200'
                            )}>
                              {!isActuallyExpired ? 'Hoạt động' : 'Hết hạn'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right px-4">
                            <div className="flex justify-end gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                              <Button 
                                variant="ghost" 
                                size="icon" 
                                className="h-8 w-8 text-primary hover:bg-primary/5 shrink-0" 
                                onClick={() => openRenewDialog(u)}
                                title="Gia hạn thủ công"
                              >
                                <Zap className="w-4 h-4" />
                              </Button>
                              <Button 
                                variant="ghost" 
                                size="icon" 
                                className="h-8 w-8 text-slate-400 hover:text-red-500 hover:bg-red-50 shrink-0" 
                                onClick={() => handleDeleteUser(u.id)}
                                title="Xóa tài khoản"
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Manual Renewal Dialog */}
      <Dialog open={isRenewDialogOpen} onOpenChange={setIsRenewDialogOpen}>
        <DialogContent className="w-[95%] sm:max-w-[425px] rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold">Gia hạn cho: {selectedUser?.fullName || selectedUser?.username}</DialogTitle>
            <DialogDescription className="text-xs">
              Cộng dồn thời gian và đồng bộ trực tiếp lên Router MikroTik.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="renew-router" className="text-xs font-bold uppercase text-slate-500">Chọn Router đồng bộ</Label>
              <Select value={renewRouterId} onValueChange={setRenewRouterId}>
                <SelectTrigger id="renew-router" className="h-11 rounded-xl border-slate-200">
                  <SelectValue placeholder="Chọn Router" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  {routers.map(r => (
                    <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="renew-plan" className="text-xs font-bold uppercase text-slate-500">Gói cước mới</Label>
              <Select value={renewPlanId} onValueChange={setRenewPlanId}>
                <SelectTrigger id="renew-plan" className="h-11 rounded-xl border-slate-200">
                  <SelectValue placeholder="Chọn gói cước" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  {plans.map(p => (
                    <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="renew-months" className="text-xs font-bold uppercase text-slate-500">Thời gian cộng thêm</Label>
              <Select value={renewMonths} onValueChange={setRenewMonths}>
                <SelectTrigger id="renew-months" className="h-11 rounded-xl border-slate-200">
                  <SelectValue placeholder="Chọn thời gian" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="1">1 Tháng</SelectItem>
                  <SelectItem value="3">3 Tháng</SelectItem>
                  <SelectItem value="6">6 Tháng</SelectItem>
                  <SelectItem value="12">12 Tháng</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-0 mt-2">
            <Button variant="outline" onClick={() => setIsRenewDialogOpen(false)} className="rounded-xl h-11 font-bold flex-1">Hủy</Button>
            <Button onClick={handleManualRenew} disabled={isRenewing} className="rounded-xl h-11 font-bold flex-1 shadow-lg shadow-primary/20">
              {isRenewing ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
              Kích hoạt & Gia hạn
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

