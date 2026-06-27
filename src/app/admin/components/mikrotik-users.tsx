
"use client";

import { useState, useEffect } from 'react';
import { Users, Loader2, RefreshCw, Server, User, Calendar, Shield, Trash2, Plus, Edit3, Save, Lock, Ticket, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { getMikroTikUsers, getMikroTikProfiles, upsertMikroTikUser, deleteMikroTikUser, kickMikroTikHotspotUser } from '@/actions/mikrotik';
import { useFirestore, useUser, errorEmitter, FirestorePermissionError } from '@/firebase';
import { collection, onSnapshot, query, doc, setDoc, deleteDoc, serverTimestamp, Timestamp, getDoc } from 'firebase/firestore';

export default function MikroTikUsers() {
  const { toast } = useToast();
  const { db } = useFirestore();
  const { user } = useUser();
  
  const [routers, setRouters] = useState<any[]>([]);
  const [selectedRouterId, setSelectedRouterId] = useState<string>('');
  const [mtUsers, setMtUsers] = useState<any[]>([]);
  const [profiles, setProfiles] = useState<any[]>([]);
  const [isLoadingRouters, setIsLoadingRouters] = useState(true);
  const [isFetchingUsers, setIsFetchingUsers] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [siteName, setSiteName] = useState('HOTSPOT MANAGER');
  const [paymentConfig, setPaymentConfig] = useState<any>(null);

  // Dialog State
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<any>(null);
  const [form, setForm] = useState({
    name: '',
    password: '',
    profile: 'default',
    comment: '',
    disabled: 'false',
  });

  // Load Routers, Site Name and Payment Config from Firestore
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

    const routersRef = collection(db, 'admins', user.uid, 'routers');
    const unsubscribe = onSnapshot(query(routersRef), (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setRouters(docs);
      if (docs.length > 0 && !selectedRouterId) {
        setSelectedRouterId(docs[0].id);
      }
      setIsLoadingRouters(false);
    });
    return () => unsubscribe();
  }, [db, user, selectedRouterId]);

  const fetchUsers = async () => {
    const router = routers.find(r => r.id === selectedRouterId);
    if (!router) return;

    setIsFetchingUsers(true);
    try {
      const result = await getMikroTikUsers({
        host: router.host,
        port: router.port,
        username: router.username,
        password: router.password
      });

      if (result.success) {
        setMtUsers(result.data);
      } else {
        toast({ variant: "destructive", title: "Lỗi kết nối", description: result.message });
        setMtUsers([]);
      }

      const profResult = await getMikroTikProfiles({
        host: router.host,
        port: router.port,
        username: router.username,
        password: router.password
      });
      if (profResult.success) setProfiles(profResult.data);

    } catch (error) {
      toast({ variant: "destructive", title: "Lỗi", description: "Không thể kết nối tới Router." });
    } finally {
      setIsFetchingUsers(false);
    }
  };

  useEffect(() => {
    if (selectedRouterId && routers.length > 0) {
      fetchUsers();
    }
  }, [selectedRouterId, routers]);

  const handleOpenDialog = (mtUser: any = null) => {
    if (mtUser) {
      setEditingUser(mtUser);
      setForm({
        name: mtUser.name || '',
        password: mtUser.password || '',
        profile: mtUser.profile || 'default',
        comment: mtUser.comment || '',
        disabled: mtUser.disabled || 'false',
      });
    } else {
      setEditingUser(null);
      setForm({
        name: '',
        password: '',
        profile: 'default',
        comment: '',
        disabled: 'false',
      });
    }
    setIsDialogOpen(true);
  };

  const handleDownloadCard = (mtUser: any) => {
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
    ctx.fillText('Khách hàng', 300, 170);
    ctx.fillText(mtUser.name || 'N/A', 300, 215);
    ctx.fillText(mtUser.password || '---', 300, 260);
    ctx.fillText(mtUser.profile || 'default', 300, 305);
    
    ctx.fillStyle = '#38bdf8';
    ctx.fillText(mtUser.comment || 'Không giới hạn', 300, 350);

    // Bottom note
    ctx.fillStyle = '#ffffff44';
    ctx.font = '12px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('Vui lòng lưu lại thẻ này để đăng nhập Wi-Fi.', canvas.width / 2, 385);

    // Download
    const link = document.createElement('a');
    link.download = `${brand}_${mtUser.name}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    
    toast({
      title: "Đã tạo thẻ",
      description: `Đã tải xuống ảnh thẻ cho tài khoản ${mtUser.name}`,
    });
  };

  const syncUserToFirebase = async (userData: any) => {
    if (!db || !user) return;
    const router = routers.find(r => r.id === selectedRouterId);
    const fsUserId = userData.name.replace(/[^a-zA-Z0-9]/g, '_');
    const userRef = doc(db, 'admins', user.uid, 'hotspot_users', fsUserId);
    
    let expiredAt = null;
    try {
      if (userData.comment && userData.comment.length >= 10) {
        expiredAt = Timestamp.fromDate(new Date(userData.comment.substring(0, 10)));
      }
    } catch (e) {}

    const data = {
      username: userData.name,
      password: userData.password,
      planName: userData.profile,
      routerName: router?.name || 'Unknown',
      status: userData.disabled === 'true' ? 'expired' : 'active',
      createdAt: serverTimestamp(),
      expiredAt: expiredAt,
      updatedAt: serverTimestamp(),
    };

    setDoc(userRef, data, { merge: true })
      .catch(async (e) => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: userRef.path,
          operation: 'write',
          requestResourceData: data
        }));
      });
  };

  const handleSave = async () => {
    const router = routers.find(r => r.id === selectedRouterId);
    if (!router || !form.name) return;

    setIsProcessing(true);
    try {
      const payload = editingUser ? { ...form, '.id': editingUser['.id'] } : form;
      const result = await upsertMikroTikUser({
        host: router.host,
        port: router.port,
        username: router.username,
        password: router.password
      }, payload, !!editingUser);

      if (result.success) {
        await syncUserToFirebase(form);
        toast({ title: "Thành công", description: `Đã cập nhật trên Router và Cloud.` });
        setIsDialogOpen(false);
        fetchUsers();
      } else {
        toast({ variant: "destructive", title: "Lỗi Router", description: result.message });
      }
    } catch (error: any) {
      toast({ variant: "destructive", title: "Lỗi hệ thống", description: error.message });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDelete = async (mtUser: any) => {
    if (!confirm(`Xóa tài khoản ${mtUser.name}?\n\nHệ thống sẽ xóa Active Session, Cookies và Host List để khách bị ngắt kết nối hoàn toàn.`)) return;
    const router = routers.find(r => r.id === selectedRouterId);
    if (!router || !db || !user) return;

    setIsProcessing(true);
    try {
      const mtAuth = {
        host: router.host,
        port: router.port,
        username: router.username,
        password: router.password
      };

      // 1. Ngắt kết nối hoàn toàn (Xóa Active, Cookies, Host)
      await kickMikroTikHotspotUser(mtAuth, mtUser.name);

      // 2. Xóa tài khoản trên Router
      const result = await deleteMikroTikUser(mtAuth, mtUser['.id']);

      if (result.success) {
        // 3. Xóa trên Firebase
        const fsUserId = mtUser.name.replace(/[^a-zA-Z0-9]/g, '_');
        const userRef = doc(db, 'admins', user.uid, 'hotspot_users', fsUserId);
        deleteDoc(userRef).catch(e => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
            path: userRef.path,
            operation: 'delete'
          }));
        });

        toast({ title: "Đã xóa triệt để", description: "Tài khoản đã bị gỡ và ngắt kết nối hoàn toàn." });
        fetchUsers();
      } else {
        toast({ variant: "destructive", title: "Lỗi Router", description: result.message });
      }
    } catch (error: any) {
      toast({ variant: "destructive", title: "Lỗi hệ thống", description: error.message });
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-20">
      <div className="flex flex-col sm:flex-row justify-between items-center sm:items-center gap-4 text-center sm:text-left">
        <div className="w-full sm:w-auto">
          <h2 className="text-2xl sm:text-3xl font-bold font-headline text-slate-800">Tài khoản trên MikroTik</h2>
          <p className="text-muted-foreground text-sm">Quản lý tài khoản trực tiếp trên thiết bị</p>
        </div>
        <div className="flex flex-col sm:flex-row items-center gap-2 w-full sm:w-auto">
          <Select value={selectedRouterId} onValueChange={setSelectedRouterId}>
            <SelectTrigger className="w-full sm:w-[200px] bg-white h-11 rounded-xl shadow-sm border-slate-200">
              <Server className="w-4 h-4 mr-2 text-primary" />
              <SelectValue placeholder="Chọn Router" />
            </SelectTrigger>
            <SelectContent className="rounded-xl">
              {routers.map(r => (
                <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <Button variant="outline" size="icon" onClick={fetchUsers} disabled={isFetchingUsers || !selectedRouterId} className="flex-shrink-0 h-11 w-11 rounded-xl border-slate-200">
              <RefreshCw className={`w-4 h-4 ${isFetchingUsers ? 'animate-spin' : ''}`} />
            </Button>
            <Button onClick={() => handleOpenDialog()} disabled={!selectedRouterId} className="gap-2 flex-grow sm:flex-grow-0 h-11 rounded-xl font-bold shadow-lg shadow-primary/20 transition-all active:scale-95">
              <Plus className="w-4 h-4" /> Thêm Tài Khoản
            </Button>
          </div>
        </div>
      </div>

      <Card className="bg-white border-slate-100 shadow-sm rounded-2xl overflow-hidden">
        <CardHeader className="bg-slate-50/50 border-b border-slate-100 p-4 shrink-0">
          <CardTitle className="text-lg flex items-center justify-center sm:justify-start gap-2">
            <Users className="w-5 h-5 text-primary" /> Danh sách Tài khoản Router
          </CardTitle>
          <CardDescription className="text-center sm:text-left text-[11px]">Dữ liệu được truy vấn thời gian thực từ thiết bị</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="w-full overflow-x-auto custom-scrollbar">
            <div className="min-w-[850px] w-full">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/50 hover:bg-transparent">
                    <TableHead className="px-4 whitespace-nowrap font-bold text-slate-700">Tài khoản</TableHead>
                    <TableHead className="px-4 whitespace-nowrap font-bold text-slate-700">Profile</TableHead>
                    <TableHead className="px-4 whitespace-nowrap font-bold text-slate-700">Hết hạn (Comment)</TableHead>
                    <TableHead className="px-4 whitespace-nowrap font-bold text-slate-700">Trạng thái</TableHead>
                    <TableHead className="text-right px-4 whitespace-nowrap font-bold text-slate-700">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isFetchingUsers ? (
                    <TableRow>
                      <TableCell colSpan={5} className="h-48 text-center"><Loader2 className="animate-spin inline-block mr-2" /> <span className="text-xs">Đang truy vấn MikroTik...</span></TableCell>
                    </TableRow>
                  ) : mtUsers.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="h-48 text-center text-muted-foreground">
                        <span className="text-xs">{!selectedRouterId ? "Vui lòng chọn Router để xem tài khoản." : "Không tìm thấy tài khoản nào hoặc lỗi kết nối."}</span>
                      </TableCell>
                    </TableRow>
                  ) : (
                    mtUsers.map((u, idx) => (
                      <TableRow key={idx} className="hover:bg-slate-50/30 transition-colors group">
                        <TableCell className="px-4 font-bold text-slate-800 whitespace-nowrap">
                          <div className="flex items-center gap-2 text-xs sm:text-sm">
                            <User className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                            <span>{u.name}</span>
                          </div>
                        </TableCell>
                        <TableCell className="px-4 whitespace-nowrap">
                          <Badge variant="outline" className="bg-blue-50 text-blue-600 border-blue-100 text-[10px] font-bold px-2">
                            {u.profile}
                          </Badge>
                        </TableCell>
                        <TableCell className="px-4 whitespace-nowrap">
                          <div className="flex items-center gap-2 text-[11px] text-slate-600 font-medium">
                            <Calendar className="w-3.5 h-3.5 text-primary/70" />
                            {u.comment || 'Không giới hạn'}
                          </div>
                        </TableCell>
                        <TableCell className="px-4 whitespace-nowrap">
                          <Badge className={u.disabled === "true" ? "bg-red-50 text-red-600 border-red-200 text-[10px] shadow-none font-bold" : "bg-green-50 text-green-600 border-green-200 text-[10px] shadow-none font-bold"}>
                            {u.disabled === "true" ? "Đã khóa" : "Hoạt động"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right px-4 whitespace-nowrap">
                          <div className="flex justify-end gap-1">
                            <Button 
                              variant="ghost" 
                              size="icon" 
                              onClick={() => handleDownloadCard(u)} 
                              title="Tải ảnh thẻ Wi-Fi"
                              className="h-8 w-8 text-slate-400 hover:text-accent shrink-0 hover:bg-accent/5"
                            >
                              <Ticket className="w-4 h-4" />
                            </Button>
                            <Button 
                              variant="ghost" 
                              size="icon" 
                              onClick={() => handleOpenDialog(u)} 
                              className="h-8 w-8 text-slate-400 hover:text-primary shrink-0 hover:bg-primary/5"
                            >
                              <Edit3 className="w-4 h-4" />
                            </Button>
                            <Button 
                              variant="ghost" 
                              size="icon" 
                              onClick={() => handleDelete(u)} 
                              disabled={isProcessing}
                              className="h-8 w-8 text-slate-400 hover:text-red-500 shrink-0 hover:bg-red-50"
                            >
                              {isProcessing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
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

      {/* User Editor Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="w-[95%] sm:max-w-[425px] rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold">{editingUser ? 'Chỉnh sửa Tài khoản' : 'Tạo Tài khoản mới'}</DialogTitle>
            <DialogDescription className="text-xs">
              Thông tin sẽ được ghi trực tiếp vào RouterOS MikroTik.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="u-name" className="text-xs font-bold uppercase text-slate-500">Tên đăng nhập</Label>
              <Input id="u-name" className="h-11 rounded-xl border-slate-200" value={form.name} onChange={(e) => setForm({...form, name: e.target.value})} placeholder="Username" />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="u-pass" className="text-xs font-bold uppercase text-slate-500">Mật khẩu</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-3.5 w-4 h-4 text-muted-foreground" />
                <Input id="u-pass" type="text" className="pl-10 h-11 rounded-xl border-slate-200" value={form.password} onChange={(e) => setForm({...form, password: e.target.value})} placeholder="Password" />
              </div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="u-profile" className="text-xs font-bold uppercase text-slate-500">User Profile</Label>
              <Select value={form.profile} onValueChange={(val) => setForm({...form, profile: val})}>
                <SelectTrigger id="u-profile" className="h-11 rounded-xl border-slate-200">
                  <SelectValue placeholder="Chọn Profile" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  {profiles.map(p => (
                    <SelectItem key={p['.id']} value={p.name}>{p.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="u-comment" className="text-xs font-bold uppercase text-slate-500">Ngày hết hạn (Comment)</Label>
              <Input id="u-comment" className="h-11 rounded-xl border-slate-200" value={form.comment} onChange={(e) => setForm({...form, comment: e.target.value})} placeholder="YYYY-MM-DD" />
              <p className="text-[10px] text-muted-foreground italic px-1">Dùng định dạng YYYY-MM-DD để script tự động quét được.</p>
            </div>
            <div className="flex items-center gap-2 pt-2 bg-slate-50 p-4 rounded-xl border border-slate-100 mt-2">
              <input 
                type="checkbox" 
                id="u-disabled" 
                checked={form.disabled === 'true'} 
                onChange={(e) => setForm({...form, disabled: e.target.checked ? 'true' : 'false'})}
                className="w-4 h-4 rounded border-slate-300 text-primary focus:ring-primary cursor-pointer"
              />
              <Label htmlFor="u-disabled" className="cursor-pointer text-sm font-bold text-slate-700">Khóa tài khoản (Disabled)</Label>
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-0 mt-2">
            <Button variant="outline" onClick={() => setIsDialogOpen(false)} className="h-11 rounded-xl font-bold flex-1">Hủy</Button>
            <Button onClick={handleSave} disabled={isProcessing} className="h-11 rounded-xl font-bold shadow-lg flex-1">
              {isProcessing ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
              Lưu & Đồng bộ
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
