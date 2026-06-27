
"use client";

import { useState, useEffect } from 'react';
import { Layers, Loader2, RefreshCw, Server, Zap, Clock, Shield, Plus, Edit3, Trash2, Save, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { getMikroTikProfiles, upsertMikroTikProfile, deleteMikroTikProfile } from '@/actions/mikrotik';
import { useFirestore, useUser, errorEmitter, FirestorePermissionError } from '@/firebase';
import { collection, onSnapshot, query, doc, setDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';

export default function HotspotProfiles() {
  const { toast } = useToast();
  const { db } = useFirestore();
  const { user } = useUser();
  
  const [routers, setRouters] = useState<any[]>([]);
  const [selectedRouterId, setSelectedRouterId] = useState<string>('');
  const [profiles, setProfiles] = useState<any[]>([]);
  const [isLoadingRouters, setIsLoadingRouters] = useState(true);
  const [isFetchingProfiles, setIsFetchingProfiles] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  // Dialog State
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingProfile, setEditingProfile] = useState<any>(null);
  const [form, setForm] = useState({
    name: '',
    'rate-limit': '',
    'shared-users': '1',
    'keepalive-timeout': '00:02:00',
  });

  // Load Routers from Firestore
  useEffect(() => {
    if (!db || !user) return;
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

  const fetchProfiles = async () => {
    const router = routers.find(r => r.id === selectedRouterId);
    if (!router) return;

    setIsFetchingProfiles(true);
    try {
      const result = await getMikroTikProfiles({
        host: router.host,
        port: router.port,
        username: router.username,
        password: router.password
      });

      if (result.success) {
        setProfiles(result.data);
      } else {
        toast({ variant: "destructive", title: "Lỗi kết nối", description: result.message });
        setProfiles([]);
      }
    } catch (error) {
      toast({ variant: "destructive", title: "Lỗi", description: "Không thể kết nối tới Router." });
    } finally {
      setIsFetchingProfiles(false);
    }
  };

  useEffect(() => {
    if (selectedRouterId && routers.length > 0) {
      fetchProfiles();
    }
  }, [selectedRouterId, routers]);

  const handleOpenDialog = (profile: any = null) => {
    if (profile) {
      setEditingProfile(profile);
      setForm({
        name: profile.name || '',
        'rate-limit': profile['rate-limit'] || '',
        'shared-users': profile['shared-users'] || '1',
        'keepalive-timeout': profile['keepalive-timeout'] || '00:02:00',
      });
    } else {
      setEditingProfile(null);
      setForm({
        name: '',
        'rate-limit': '',
        'shared-users': '1',
        'keepalive-timeout': '00:02:00',
      });
    }
    setIsDialogOpen(true);
  };

  const syncProfileToFirebase = async (profileData: any) => {
    if (!db || !user) return;
    // Đồng bộ vào collection 'plans' để hiển thị ở trang chủ
    const planId = profileData.name.replace(/[^a-zA-Z0-9]/g, '_');
    const planRef = doc(db, 'admins', user.uid, 'plans', planId);
    
    const data = {
      name: profileData.name,
      price: "10.000", // Giá mặc định, admin có thể sửa lại ở tab Gói Cước
      duration: "30 Ngày",
      speed: profileData['rate-limit'] || "Tốc độ cao",
      mikrotikProfile: profileData.name,
      description: `Đồng bộ từ Router ${profileData.name}`,
      updatedAt: serverTimestamp(),
    };

    setDoc(planRef, data, { merge: true })
      .catch(async (e) => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: planRef.path,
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
      const payload = editingProfile ? { ...form, '.id': editingProfile['.id'] } : form;
      const result = await upsertMikroTikProfile({
        host: router.host,
        port: router.port,
        username: router.username,
        password: router.password
      }, payload, !!editingProfile);

      if (result.success) {
        // Đồng bộ sang Firebase
        await syncProfileToFirebase(form);
        
        toast({ title: "Thành công", description: `Đã cập nhật trên Router và Cloud.` });
        setIsDialogOpen(false);
        fetchProfiles();
      } else {
        toast({ variant: "destructive", title: "Lỗi Router", description: result.message });
      }
    } catch (error: any) {
      toast({ variant: "destructive", title: "Lỗi hệ thống", description: error.message });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDelete = async (profile: any) => {
    if (!confirm(`Xóa profile ${profile.name} trên cả Router và Cloud?`)) return;
    const router = routers.find(r => r.id === selectedRouterId);
    if (!router || !db || !user) return;

    setIsProcessing(true);
    try {
      // 1. Xóa trên Router
      const result = await deleteMikroTikProfile({
        host: router.host,
        port: router.port,
        username: router.username,
        password: router.password
      }, profile['.id']);

      if (result.success) {
        // 2. Xóa trên Firebase
        const planId = profile.name.replace(/[^a-zA-Z0-9]/g, '_');
        const planRef = doc(db, 'admins', user.uid, 'plans', planId);
        deleteDoc(planRef).catch(e => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
            path: planRef.path,
            operation: 'delete'
          }));
        });

        toast({ title: "Đã xóa", description: "Dữ liệu đã được gỡ khỏi Router và Cloud." });
        fetchProfiles();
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
    <div className="space-y-6 animate-in fade-in duration-500 pb-20 px-1 sm:px-0">
      <div className="flex flex-col sm:flex-row justify-between items-center sm:items-center gap-4 text-center sm:text-left">
        <div className="w-full sm:w-auto">
          <h2 className="text-2xl sm:text-3xl font-bold font-headline text-slate-800">Dịch vụ MikroTik</h2>
          <p className="text-muted-foreground text-sm">Đồng bộ trực tiếp User Profiles giữa Router và Cloud</p>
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
            <Button variant="outline" size="icon" onClick={fetchProfiles} disabled={isFetchingProfiles || !selectedRouterId} className="flex-shrink-0 h-11 w-11 rounded-xl border-slate-200">
              <RefreshCw className={`w-4 h-4 ${isFetchingProfiles ? 'animate-spin' : ''}`} />
            </Button>
            <Button onClick={() => handleOpenDialog()} disabled={!selectedRouterId} className="gap-2 flex-grow sm:flex-grow-0 h-11 rounded-xl font-bold shadow-lg shadow-primary/20 transition-all active:scale-95">
              <Plus className="w-4 h-4" /> Thêm Profile
            </Button>
          </div>
        </div>
      </div>

      <Card className="bg-white border-slate-100 shadow-sm rounded-2xl overflow-hidden">
        <CardHeader className="bg-slate-50/50 border-b border-slate-100 p-4">
          <CardTitle className="text-lg flex items-center justify-center sm:justify-start gap-2">
            <Layers className="w-5 h-5 text-primary" /> Danh sách Profile đang hoạt động
          </CardTitle>
          <CardDescription className="text-center sm:text-left text-[11px]">Các thay đổi tại đây sẽ được cập nhật lên Cloud để hiển thị tại trang chủ</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto custom-scrollbar">
            <div className="min-w-[900px]">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/50 hover:bg-transparent">
                    <TableHead className="px-4 whitespace-nowrap font-bold text-slate-700">Tên Profile</TableHead>
                    <TableHead className="px-4 whitespace-nowrap font-bold text-slate-700">Giới hạn Tốc độ</TableHead>
                    <TableHead className="px-4 whitespace-nowrap font-bold text-slate-700">Thiết bị dùng chung</TableHead>
                    <TableHead className="px-4 whitespace-nowrap font-bold text-slate-700">Giữ kết nối</TableHead>
                    <TableHead className="text-right px-4 whitespace-nowrap font-bold text-slate-700">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isFetchingProfiles ? (
                    <TableRow>
                      <TableCell colSpan={5} className="h-48 text-center"><Loader2 className="animate-spin inline-block mr-2" /> Đang truy vấn MikroTik...</TableCell>
                    </TableRow>
                  ) : profiles.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="h-48 text-center text-muted-foreground text-xs">
                        {!selectedRouterId ? "Vui lòng chọn Router để xem dịch vụ." : "Không tìm thấy profile nào hoặc lỗi kết nối."}
                      </TableCell>
                    </TableRow>
                  ) : (
                    profiles.map((p, idx) => (
                      <TableRow key={idx} className="hover:bg-slate-50/30 transition-colors group">
                        <TableCell className="px-4 font-bold text-primary whitespace-nowrap text-sm">{p.name}</TableCell>
                        <TableCell className="px-4 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <Zap className="w-3 h-3 text-orange-400" />
                            <span className="text-xs">{p['rate-limit'] || 'Không giới hạn'}</span>
                          </div>
                        </TableCell>
                        <TableCell className="px-4 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <Shield className="w-3 h-3 text-blue-400" />
                            <span className="text-xs">{p['shared-users'] || '1'} thiết bị</span>
                          </div>
                        </TableCell>
                        <TableCell className="px-4 whitespace-nowrap">
                          <div className="flex items-center gap-2 text-muted-foreground">
                            <Clock className="w-3 h-3" />
                            <span className="text-xs">{p['keepalive-timeout'] || 'Mặc định'}</span>
                          </div>
                        </TableCell>
                        <TableCell className="text-right px-4">
                          <div className="flex justify-end gap-1">
                            <Button variant="ghost" size="icon" onClick={() => handleOpenDialog(p)} className="h-8 w-8 text-slate-400 hover:text-primary">
                              <Edit3 className="w-4 h-4" />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={() => handleDelete(p)} className="h-8 w-8 text-slate-400 hover:text-red-500">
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

      {/* Profile Editor Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="w-[95%] sm:max-w-[425px] rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold">{editingProfile ? 'Chỉnh sửa Profile' : 'Tạo Profile mới'}</DialogTitle>
            <DialogDescription className="text-xs">
              Nhập các thông số kỹ thuật. Dữ liệu sẽ được đồng bộ lên Cloud.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="p-name" className="text-xs font-bold uppercase text-slate-500">Tên Profile</Label>
              <Input id="p-name" value={form.name} onChange={(e) => setForm({...form, name: e.target.value})} placeholder="7day_20Mbps" className="h-11 rounded-xl" />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="p-rate" className="text-xs font-bold uppercase text-slate-500">Giới hạn Tốc độ (Rx/Tx)</Label>
              <Input id="p-rate" value={form['rate-limit']} onChange={(e) => setForm({...form, 'rate-limit': e.target.value})} placeholder="10M/10M" className="h-11 rounded-xl" />
              <p className="text-[10px] text-muted-foreground px-1 italic">Ví dụ: 10M/10M (Upload/Download)</p>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label htmlFor="p-shared" className="text-xs font-bold uppercase text-slate-500">Số thiết bị dùng chung</Label>
                <Input id="p-shared" type="number" value={form['shared-users']} onChange={(e) => setForm({...form, 'shared-users': e.target.value})} className="h-11 rounded-xl" />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="p-keepalive" className="text-xs font-bold uppercase text-slate-500">Thời gian giữ kết nối</Label>
                <Input id="p-keepalive" value={form['keepalive-timeout']} onChange={(e) => setForm({...form, 'keepalive-timeout': e.target.value})} className="h-11 rounded-xl" />
              </div>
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
