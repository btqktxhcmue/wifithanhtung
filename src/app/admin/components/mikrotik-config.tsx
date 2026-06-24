"use client";

import { useState, useEffect } from 'react';
import { Cpu, Server, Landmark, Save, RefreshCw, Loader2, Plus, Trash2, Edit3 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { testMikroTikConnection } from '@/actions/mikrotik';
import { useFirestore, useUser, errorEmitter, FirestorePermissionError } from '@/firebase';
import { collection, doc, setDoc, deleteDoc, onSnapshot, query, orderBy, serverTimestamp, getDoc } from 'firebase/firestore';

export default function MikroTikConfig() {
  const { toast } = useToast();
  const { db } = useFirestore();
  const { user } = useUser();
  
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [routers, setRouters] = useState<any[]>([]);
  const [isLoadingRouters, setIsLoadingRouters] = useState(true);

  // Router Form State
  const [routerForm, setRouterForm] = useState({
    id: '',
    name: 'Router Mới',
    host: '192.168.88.1',
    port: '80',
    username: 'admin',
    password: '',
  });

  // VietQR Form State
  const [paymentForm, setPaymentForm] = useState({
    bankName: 'Vietcombank (VCB)',
    accountNo: '123456789',
    accountName: 'WIFILINK MANAGER',
  });

  // Load Routers from Firestore
  useEffect(() => {
    if (!db || !user) return;

    const routersRef = collection(db, 'admins', user.uid, 'routers');
    const q = query(routersRef, orderBy('createdAt', 'desc'));

    const unsubscribe = onSnapshot(
      q, 
      (snapshot) => {
        const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setRouters(docs);
        setIsLoadingRouters(false);
      },
      async (serverError) => {
        // Chỉ emit lỗi nếu không phải là lỗi rỗng ban đầu
        const permissionError = new FirestorePermissionError({
          path: routersRef.path,
          operation: 'list',
        });
        errorEmitter.emit('permission-error', permissionError);
      }
    );

    return () => unsubscribe();
  }, [db, user]);

  // Load Payment Config from Firestore
  useEffect(() => {
    if (!db || !user) return;

    const paymentRef = doc(db, 'admins', user.uid, 'settings', 'payment');
    getDoc(paymentRef)
      .then(docSnap => {
        if (docSnap.exists()) {
          setPaymentForm(docSnap.data() as any);
        }
      })
      .catch(async (serverError) => {
        // Nếu là lỗi phân quyền, mới thông báo cho hệ thống debug
        if (serverError.code === 'permission-denied') {
          const permissionError = new FirestorePermissionError({
            path: paymentRef.path,
            operation: 'get',
          });
          errorEmitter.emit('permission-error', permissionError);
        }
      });
  }, [db, user]);

  const handleRouterInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { id, value } = e.target;
    setRouterForm(prev => ({ ...prev, [id]: value }));
  };

  const handlePaymentInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { id, value } = e.target;
    setPaymentForm(prev => ({ ...prev, [id]: value }));
  };

  const handleSaveRouter = async () => {
    if (!db || !user) return;
    setIsSaving(true);
    
    const routerId = routerForm.id || doc(collection(db, 'unused')).id;
    const routerRef = doc(db, 'admins', user.uid, 'routers', routerId);
    
    const { id, ...formData } = routerForm;
    const data = {
      ...formData,
      createdAt: routerForm.id ? undefined : serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    
    setDoc(routerRef, data, { merge: true })
      .then(() => {
        toast({ title: "Thành công", description: `Đã lưu cấu hình router ${routerForm.name}.` });
        if (!routerForm.id) {
          setRouterForm({ id: '', name: 'Router Mới', host: '192.168.88.1', port: '80', username: 'admin', password: '' });
        }
      })
      .catch(async (serverError) => {
        const permissionError = new FirestorePermissionError({
          path: routerRef.path,
          operation: 'write',
          requestResourceData: data,
        });
        errorEmitter.emit('permission-error', permissionError);
      })
      .finally(() => setIsSaving(false));
  };

  const handleDeleteRouter = async (id: string) => {
    if (!db || !user || !confirm('Bạn có chắc chắn muốn xóa router này?')) return;
    const routerRef = doc(db, 'admins', user.uid, 'routers', id);
    deleteDoc(routerRef)
      .then(() => {
        toast({ title: "Đã xóa", description: "Router đã được gỡ khỏi danh sách." });
      })
      .catch(async (serverError) => {
        const permissionError = new FirestorePermissionError({
          path: routerRef.path,
          operation: 'delete',
        });
        errorEmitter.emit('permission-error', permissionError);
      });
  };

  const handleSavePayment = async () => {
    if (!db || !user) return;
    setIsSaving(true);
    const paymentRef = doc(db, 'admins', user.uid, 'settings', 'payment');
    const data = { ...paymentForm, updatedAt: serverTimestamp() };
    
    setDoc(paymentRef, data, { merge: true })
      .then(() => {
        toast({ title: "Thành công", description: "Đã cập nhật cấu hình VietQR." });
      })
      .catch(async (serverError) => {
        const permissionError = new FirestorePermissionError({
          path: paymentRef.path,
          operation: 'write',
          requestResourceData: data,
        });
        errorEmitter.emit('permission-error', permissionError);
      })
      .finally(() => setIsSaving(false));
  };

  const handleTestConnection = async (routerData = routerForm) => {
    setIsTesting(true);
    try {
      const result = await testMikroTikConnection({
        host: routerData.host,
        port: routerData.port,
        username: routerData.username,
        password: routerData.password,
        connectionType: 'rest'
      });

      if (result.success) {
        toast({ title: "Kết nối thành công!", description: result.message });
      } else {
        toast({ variant: "destructive", title: "Kết nối thất bại", description: result.message });
      }
    } catch (error) {
      toast({ variant: "destructive", title: "Lỗi hệ thống", description: "Không thể thực hiện kết nối." });
    } finally {
      setIsTesting(false);
    }
  };

  const editRouter = (router: any) => {
    setRouterForm({ ...router });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500 pb-20">
      <div className="flex flex-col sm:flex-row justify-between items-center sm:items-start text-center sm:text-left gap-4">
        <div className="w-full">
          <h2 className="text-3xl font-bold font-headline">Quản Lý MikroTik v7</h2>
          <p className="text-muted-foreground">Quản lý nhiều Router và cấu hình thanh toán tập trung</p>
        </div>
        <Button onClick={() => setRouterForm({ id: '', name: 'Router Mới', host: '192.168.88.1', port: '80', username: 'admin', password: '' })} variant="outline" className="gap-2 w-full sm:w-auto">
          <Plus className="w-4 h-4" /> Thêm Router Mới
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Router Form */}
        <Card className="bg-card/40 border-white/5 h-fit">
          <CardHeader>
            <CardTitle className="flex items-center justify-center sm:justify-start gap-2">
              <Cpu className="w-5 h-5 text-primary" /> {routerForm.id ? 'Chỉnh Sửa Router' : 'Thêm Router MikroTik'}
            </CardTitle>
            <CardDescription className="text-center sm:text-left">Cấu hình REST API cho RouterOS v7</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Tên Router (Gợi nhớ)</Label>
              <Input id="name" value={routerForm.name} onChange={handleRouterInputChange} className="bg-white/5 border-white/10" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="host">IP / Domain</Label>
                <div className="relative">
                  <Server className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                  <Input id="host" value={routerForm.host} onChange={handleRouterInputChange} className="pl-10 bg-white/5 border-white/10" />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="port">Cổng (REST)</Label>
                <Input id="port" value={routerForm.port} onChange={handleRouterInputChange} className="bg-white/5 border-white/10" />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="username">Tài khoản</Label>
              <Input id="username" value={routerForm.username} onChange={handleRouterInputChange} className="bg-white/5 border-white/10" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Mật khẩu</Label>
              <Input id="password" type="password" value={routerForm.password} onChange={handleRouterInputChange} className="bg-white/5 border-white/10" />
            </div>
          </CardContent>
          <CardFooter className="flex flex-col sm:flex-row gap-2">
            <Button className="flex-1 gap-2 w-full" onClick={handleSaveRouter} disabled={isSaving}>
              <Save className="w-4 h-4" /> {isSaving ? "Đang lưu..." : "Lưu Router"}
            </Button>
            <Button variant="outline" className="gap-2 w-full" onClick={() => handleTestConnection()} disabled={isTesting}>
              {isTesting ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />} Thử Kết Nối
            </Button>
          </CardFooter>
        </Card>

        {/* Payment Config */}
        <Card className="bg-card/40 border-white/5 h-fit">
          <CardHeader>
            <CardTitle className="flex items-center justify-center sm:justify-start gap-2">
              <Landmark className="w-5 h-5 text-accent" /> Cấu Hình VietQR Chung
            </CardTitle>
            <CardDescription className="text-center sm:text-left">Thông tin thụ hưởng khi khách hàng thanh toán</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="bankName">Ngân hàng</Label>
              <Input id="bankName" value={paymentForm.bankName} onChange={handlePaymentInputChange} className="bg-white/5 border-white/10" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="accountNo">Số tài khoản</Label>
              <Input id="accountNo" value={paymentForm.accountNo} onChange={handlePaymentInputChange} className="bg-white/5 border-white/10" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="accountName">Tên chủ tài khoản</Label>
              <Input id="accountName" value={paymentForm.accountName} onChange={handlePaymentInputChange} className="bg-white/5 border-white/10" />
            </div>
          </CardContent>
          <CardFooter>
            <Button className="w-full gap-2 bg-accent text-accent-foreground hover:bg-accent/90" onClick={handleSavePayment} disabled={isSaving}>
              <Save className="w-4 h-4" /> Lưu Cấu Hình VietQR
            </Button>
          </CardFooter>
        </Card>
      </div>

      {/* Router List */}
      <Card className="bg-card/40 border-white/5">
        <CardHeader>
          <CardTitle className="text-center sm:text-left">Danh Sách Router Đang Quản Lý</CardTitle>
          <CardDescription className="text-center sm:text-left">Các thiết bị đã được lưu vào hệ thống đám mây</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoadingRouters ? (
            <div className="flex justify-center p-8"><Loader2 className="animate-spin text-primary" /></div>
          ) : routers.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground border border-dashed rounded-lg">
              Chưa có router nào được thêm. Hãy thêm thiết bị đầu tiên của bạn.
            </div>
          ) : (
            <div className="space-y-4">
              {routers.map((r) => (
                <div key={r.id} className="flex flex-col sm:flex-row items-center justify-between p-4 rounded-xl bg-white/5 border border-white/5 hover:border-primary/20 transition-all gap-4">
                  <div className="flex items-center gap-4 w-full">
                    <div className="p-2 bg-primary/10 rounded-lg text-primary">
                      <Cpu className="w-5 h-5" />
                    </div>
                    <div className="flex-1">
                      <h4 className="font-bold">{r.name}</h4>
                      <p className="text-xs text-muted-foreground">{r.host}:{r.port} • User: {r.username}</p>
                    </div>
                  </div>
                  <div className="flex gap-2 w-full sm:w-auto justify-end">
                    <Button variant="ghost" size="icon" onClick={() => editRouter(r)} className="hover:text-primary">
                      <Edit3 className="w-4 h-4" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => handleDeleteRouter(r.id)} className="hover:text-red-400">
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
