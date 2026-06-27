
"use client";

import { useState, useEffect } from 'react';
import { Search, Trash2, Loader2, Calendar, User, Zap, Plus, Lock, UserCircle, UserX, UserMinus, AlertTriangle, Ticket, MapPin } from 'lucide-react';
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
import { getMikroTikUsers, upsertMikroTikUser, createMikroTikUser, kickMikroTikHotspotUser, deleteMikroTikUser } from '@/actions/mikrotik';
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
  const [isProcessingId, setIsProcessingId] = useState<string | null>(null);
  const [siteName, setSiteName] = useState('HOTSPOT MANAGER');
  const [paymentConfig, setPaymentConfig] = useState<any>(null);
  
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

    // Load Site Name
    const systemRef = doc(db, 'admins', user.uid, 'settings', 'system');
    getDoc(systemRef).then(snap => {
      if (snap.exists()) setSiteName(snap.data().siteName || 'HOTSPOT MANAGER');
    });

    // Load Payment Config for Hotline
    const paymentRef = doc(db, 'admins', user.uid, 'settings', 'payment');
    getDoc(paymentRef).then(snap => {
      if (snap.exists()) setPaymentConfig(snap.data());
    });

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
  }, [db, user]);

  const calculateExpiry = (duration: string, monthsStr: string, start: Date) => {
    const val = parseInt(duration) || 30;
    const m = parseFloat(monthsStr) || 1;
    const d = duration.toLowerCase();
    if (d.includes('giờ') || d.includes('hour')) return addHours(start, val * m);
    if (d.includes('ngày') || d.includes('day')) return addDays(start, Math.round(val * m));
    if (d.includes('tháng') || d.includes('month')) return addDays(start, Math.round(val * 30 * m));
    return addMonths(start, Math.round(m));
  };

  const handleDownloadCard = (u: any) => {
    const canvas = document.createElement('canvas');
    canvas.width = 600;
    canvas.height = 400;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const brand = siteName.toUpperCase();

    // Background
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Border
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, canvas.width - 10, canvas.height - 10);

    // Header
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 28px Arial';
    ctx.textAlign = 'center';
    ctx.fillText(`${brand} - THÔNG TIN TRUY CẬP`, canvas.width / 2, 65);

    // Hotline right under header
    if (paymentConfig?.phone) {
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 18px Arial';
      ctx.textAlign = 'center';
      ctx.fillText(`HOTLINE HỖ TRỢ: ${paymentConfig.phone}`, canvas.width / 2, 100);
    }

    // Divider
    ctx.strokeStyle = '#ffffff22';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(100, 120);
    ctx.lineTo(500, 120);
    ctx.stroke();

    // Data labels
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '22px Arial';
    ctx.textAlign = 'left';
    ctx.fillText('Họ và tên:', 100, 170);
    ctx.fillText('Tên tài khoản:', 100, 215);
    ctx.fillText('Mật khẩu:', 100, 260);
    ctx.fillText('Gói cước:', 100, 305);
    ctx.fillText('Hết hạn:', 100, 350);

    // Data values
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px Arial';
    ctx.fillText(u.fullName || 'Khách hàng', 300, 170);
    ctx.fillText(u.username || 'N/A', 300, 215);
    ctx.fillText(u.password || '---', 300, 260);
    ctx.fillText(u.planName || 'Gói cước', 300, 305);
    
    ctx.fillStyle = '#38bdf8';
    let expiryStr = '---';
    if (u.expiredAt?.toDate) {
      expiryStr = format(u.expiredAt.toDate(), 'dd/MM/yyyy');
    }
    ctx.fillText(expiryStr, 300, 350);

    // Bottom note
    ctx.fillStyle = '#ffffff44';
    ctx.font = '12px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('Vui lòng lưu lại thẻ này để đăng nhập Wi-Fi.', canvas.width / 2, 385);

    // Download
    const link = document.createElement('a');
    link.download = `${brand}_${u.username}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    
    toast({
      title: "Đã tạo thẻ",
      description: `Đã tải xuống ảnh thẻ cho tài khoản ${u.username}`,
    });
  };

  const handleCreateUser = async () => {
    if (!createForm.username || !createForm.password || !createForm.planId || !createForm.routerId) {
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
    if (!db || !user || !selectedUser || !renewPlanId || !renewRouterId) {
      toast({ variant: "destructive", title: "Lỗi", description: "Không đủ thông tin để gia hạn." });
      return;
    }
    setIsRenewing(true);
    try {
      const plan = plans.find(p => p.id === renewPlanId);
      const routerConfig = routers.find(r => r.id === renewRouterId);
      if (!plan || !routerConfig) throw new Error("Không tìm thấy cấu hình Gói cước hoặc Router");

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

  const handleKickUser = async (u: any) => {
    if (!db || !user) return;
    if (!confirm(`Ngắt kết nối và xóa Cookie của người dùng ${u.username}?\n\nThao tác này sẽ xóa Active Session, Cookies và Host List trên MikroTik.`)) return;

    setIsProcessingId(u.id);
    try {
      const routerConfig = routers.find(r => r.name === u.routerName);
      if (!routerConfig) throw new Error("Không tìm thấy cấu hình Router cho người dùng này.");

      const mtAuth = { host: routerConfig.host, port: routerConfig.port, username: routerConfig.username, password: routerConfig.password };
      const kickRes = await kickMikroTikHotspotUser(mtAuth, u.username);

      if (kickRes.success) {
        toast({ title: "Đã ngắt kết nối", description: `Đã xóa Active, Cookies và Hosts cho ${u.username}.` });
      } else {
        throw new Error(kickRes.message);
      }
    } catch (e: any) {
      toast({ variant: "destructive", title: "Lỗi ngắt kết nối", description: e.message });
    } finally {
      setIsProcessingId(null);
    }
  };

  const handleDeleteUser = async (u: any) => {
    if (!db || !user || !confirm(`Xóa tài khoản ${u.username} khỏi hệ thống và ngắt kết nối ngay lập tức?\n\nTài khoản sẽ bị gỡ trên cả Cloud và thiết bị MikroTik.`)) return;
    
    setIsProcessingId(u.id);
    try {
      const routerConfig = routers.find(r => r.name === u.routerName);
      if (routerConfig) {
        const mtAuth = { host: routerConfig.host, port: routerConfig.port, username: routerConfig.username, password: routerConfig.password };
        await kickMikroTikHotspotUser(mtAuth, u.username);
        const mtUsersRes = await getMikroTikUsers(mtAuth);
        const mtUser = mtUsersRes.success && Array.isArray(mtUsersRes.data) 
          ? mtUsersRes.data.find((item: any) => item.name === u.username)
          : null;
        if (mtUser) {
          await deleteMikroTikUser(mtAuth, mtUser['.id']);
        }
      }

      await deleteDoc(doc(db, 'admins', user.uid, 'hotspot_users', u.id));
      toast({ title: "Đã xóa", description: "Tài khoản đã được gỡ bỏ hoàn toàn." });
    } catch (e: any) {
      toast({ variant: "destructive", title: "Lỗi khi xóa", description: e.message });
    } finally {
      setIsProcessingId(null);
    }
  };

  const filteredUsers = hotspotUsers.filter(u => {
    const matchesSearch = u.username?.toLowerCase().includes(searchTerm.toLowerCase()) || u.fullName?.toLowerCase().includes(searchTerm.toLowerCase()) || u.planName?.toLowerCase().includes(searchTerm.toLowerCase());
    const isActuallyExpired = u.status === 'expired' || (u.expiredAt?.toDate && isAfter(new Date(), u.expiredAt.toDate()));
    
    if (showExpiredOnly) {
      return matchesSearch && isActuallyExpired;
    }
    return matchesSearch;
  });

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-20">
      <div className="flex flex-col sm:flex-row justify-between items-center gap-4 text-center sm:text-left">
        <div className="w-full">
          <h2 className="text-2xl sm:text-3xl font-bold font-headline text-slate-800">Tài khoản trên Web</h2>
          <p className="text-muted-foreground text-sm">Quản lý khách hàng đăng ký qua trang chủ</p>
        </div>
        <div className="flex flex-col sm:flex-row items-center gap-2 w-full sm:w-auto">
          <Button 
            variant={showExpiredOnly ? "destructive" : "outline"} 
            className="h-10 rounded-xl font-bold gap-2 transition-all"
            onClick={() => setShowExpiredOnly(!showExpiredOnly)}
          >
            <AlertTriangle className="w-4 h-4" />
            {showExpiredOnly ? "Đang xem: Hết hạn" : "Tài khoản hết hạn"}
          </Button>
          <Input 
            placeholder="Tìm kiếm..." 
            className="bg-white border-slate-200 h-10 shadow-sm rounded-xl w-full sm:w-48" 
            value={searchTerm} 
            onChange={(e) => setSearchTerm(e.target.value)} 
          />
          <Button onClick={() => setIsCreateDialogOpen(true)} className="gap-2 h-10 w-full sm:w-auto font-bold shadow-lg shadow-primary/20 rounded-xl">
            <Plus className="w-4 h-4" /> Thêm Tài Khoản
          </Button>
        </div>
      </div>

      <Card className="bg-white border-slate-100 shadow-sm overflow-hidden rounded-2xl">
        <CardContent className="p-0">
          <div className="w-full overflow-x-auto custom-scrollbar">
            <div className="min-w-[1000px] w-full">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/50">
                    <TableHead className="font-bold">Khách hàng</TableHead>
                    <TableHead className="font-bold">Tài khoản</TableHead>
                    <TableHead className="font-bold">Gói cước</TableHead>
                    <TableHead className="font-bold">Ngày hết hạn</TableHead>
                    <TableHead className="font-bold">Trạng thái</TableHead>
                    <TableHead className="text-right font-bold">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={6} className="h-48 text-center"><Loader2 className="animate-spin mr-2 inline-block" /> Đang tải...</TableCell>
                    </TableRow>
                  ) : filteredUsers.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="h-48 text-center text-muted-foreground text-sm">Không tìm thấy người dùng phù hợp.</TableCell>
                    </TableRow>
                  ) : (
                    filteredUsers.map((u) => {
                      const isActuallyExpired = u.status === 'expired' || (u.expiredAt?.toDate && isAfter(new Date(), u.expiredAt.toDate()));
                      return (
                        <TableRow key={u.id} className="hover:bg-slate-50/30 group">
                          <TableCell className="py-4">
                            <div className="flex flex-col">
                              <span className="font-bold text-sm text-slate-800">{u.fullName}</span>
                              <span className="text-[10px] text-muted-foreground font-medium uppercase">Router: {u.routerName}</span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2 text-xs font-mono text-slate-600">
                              <User className="w-3.5 h-3.5 text-slate-400" />{u.username}
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="bg-blue-50 border-blue-100 text-blue-600 text-[10px] font-bold px-2">
                              {u.planName}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-[11px] font-bold text-slate-700">
                            {u.expiredAt?.toDate ? format(u.expiredAt.toDate(), 'dd/MM/yyyy') : '---'}
                          </TableCell>
                          <TableCell>
                            <Badge className={cn(
                              "text-[10px] font-bold shadow-none", 
                              isActuallyExpired ? 'bg-red-50 text-red-600 border-red-100' : 'bg-green-50 text-green-600 border-green-100'
                            )}>
                              {isActuallyExpired ? 'Hết hạn' : 'Hoạt động'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1">
                              <Button 
                                variant="ghost" 
                                size="icon" 
                                onClick={() => handleDownloadCard(u)} 
                                className="h-8 w-8 text-emerald-500 hover:bg-emerald-50"
                                title="Tải ảnh thẻ Wi-Fi"
                              >
                                <Ticket className="w-4 h-4" />
                              </Button>
                              <Button 
                                variant="ghost" 
                                size="icon" 
                                onClick={() => { 
                                  setSelectedUser(u); 
                                  setIsRenewing(false); 
                                  // Tìm ID của Gói và Router khớp với tên
                                  const pMatch = plans.find(p => p.name === u.planName);
                                  const rMatch = routers.find(r => r.name === u.routerName);
                                  setRenewPlanId(pMatch?.id || '');
                                  setRenewRouterId(rMatch?.id || '');
                                  setIsRenewDialogOpen(true); 
                                }} 
                                className="h-8 w-8 text-primary hover:bg-primary/5"
                                title="Gia hạn thủ công"
                              >
                                <Zap className="w-4 h-4" />
                              </Button>
                              <Button 
                                variant="ghost" 
                                size="icon" 
                                onClick={() => handleKickUser(u)} 
                                disabled={isProcessingId === u.id}
                                className="h-8 w-8 text-orange-500 hover:bg-orange-50"
                                title="Kích ra khỏi mạng (Xóa Active/Cookie/Host)"
                              >
                                {isProcessingId === u.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserX className="w-4 h-4" />}
                              </Button>
                              <Button 
                                variant="ghost" 
                                size="icon" 
                                onClick={() => handleDeleteUser(u)} 
                                disabled={isProcessingId === u.id}
                                className="h-8 w-8 text-red-500 hover:bg-red-50"
                                title="Xóa tài khoản vĩnh viễn"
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

      {/* Renew Dialog */}
      <Dialog open={isRenewDialogOpen} onOpenChange={setIsRenewDialogOpen}>
        <DialogContent className="w-[95%] sm:max-w-[425px] rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold">Gia hạn cho {selectedUser?.username}</DialogTitle>
            <DialogDescription className="text-xs">
              Hệ thống sẽ giữ nguyên Gói cước và Router hiện tại của người dùng.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 space-y-2">
              <div className="flex justify-between text-xs font-bold text-slate-500">
                <span>Gói cước:</span>
                <span className="text-primary">{selectedUser?.planName}</span>
              </div>
              <div className="flex justify-between text-xs font-bold text-slate-500">
                <span>Router:</span>
                <span className="text-slate-700">{selectedUser?.routerName}</span>
              </div>
            </div>

            <div className="grid gap-2">
              <Label className="text-xs font-bold uppercase text-slate-500">Thời gian cộng thêm</Label>
              <Select value={renewMonths} onValueChange={setRenewMonths}>
                <SelectTrigger className="h-12 rounded-xl border-slate-200">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="0.25">1 Tuần (7 Ngày)</SelectItem>
                  <SelectItem value="1">1 Tháng (30 Ngày)</SelectItem>
                  <SelectItem value="3">3 Tháng</SelectItem>
                  <SelectItem value="6">6 Tháng</SelectItem>
                  <SelectItem value="12">1 Năm</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button onClick={handleManualRenew} disabled={isRenewing} className="w-full h-12 rounded-xl font-bold shadow-lg shadow-primary/20">
              {isRenewing ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Zap className="w-4 h-4 mr-2" />}
              Xác Nhận Gia Hạn
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create User Dialog */}
      <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
        <DialogContent className="w-[95%] sm:max-w-[450px] rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold">Tạo Tài Khoản Mới</DialogTitle>
            <DialogDescription className="text-xs">Tài khoản này sẽ được ghi đồng thời lên MikroTik.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label className="text-xs font-bold uppercase text-slate-500">Họ và tên khách</Label>
              <Input value={createForm.fullName} onChange={(e) => setCreateForm({...createForm, fullName: e.target.value})} className="h-11 rounded-xl" placeholder="Nguyễn Văn A" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
                <Label className="text-xs font-bold uppercase text-slate-500">Tên đăng nhập</Label>
                <Input value={createForm.username} onChange={(e) => setCreateForm({...createForm, username: e.target.value})} className="h-11 rounded-xl" placeholder="user123" />
              </div>
              <div className="grid gap-2">
                <Label className="text-xs font-bold uppercase text-slate-500">Mật khẩu</Label>
                <Input value={createForm.password} onChange={(e) => setCreateForm({...createForm, password: e.target.value})} className="h-11 rounded-xl" placeholder="6 số/ký tự" />
              </div>
            </div>
            <div className="grid gap-2">
              <Label className="text-xs font-bold uppercase text-slate-500">Gói cước & Thời gian</Label>
              <div className="grid grid-cols-2 gap-3">
                <Select value={createForm.planId} onValueChange={(v) => setCreateForm({...createForm, planId: v})}>
                  <SelectTrigger className="h-11 rounded-xl"><SelectValue /></SelectTrigger>
                  <SelectContent className="rounded-xl">
                    {plans.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Select value={createForm.months} onValueChange={(v) => setCreateForm({...createForm, months: v})}>
                  <SelectTrigger className="h-11 rounded-xl"><SelectValue /></SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="0.25">1 Tuần</SelectItem>
                    <SelectItem value="1">1 Tháng</SelectItem>
                    <SelectItem value="3">3 Tháng</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-2">
              <Label className="text-xs font-bold uppercase text-slate-500">Địa điểm (Router)</Label>
              <Select value={createForm.routerId} onValueChange={(v) => setCreateForm({...createForm, routerId: v})}>
                <SelectTrigger className="h-11 rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent className="rounded-xl">
                  {routers.map(r => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button onClick={handleCreateUser} disabled={isCreating} className="w-full h-12 rounded-xl font-bold shadow-xl shadow-primary/20">
              {isCreating ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : "Tạo & Kích hoạt Ngay"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
