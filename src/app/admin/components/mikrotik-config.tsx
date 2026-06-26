
"use client";

import { useState, useEffect } from 'react';
import { Cpu, Server, Landmark, Save, RefreshCw, Loader2, Plus, Trash2, Edit3, X, Phone, Info, ShieldAlert, Key, QrCode, Eye } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { testMikroTikConnection } from '@/actions/mikrotik';
import { useFirestore, useUser, errorEmitter, FirestorePermissionError } from '@/firebase';
import { collection, doc, setDoc, deleteDoc, onSnapshot, query, orderBy, serverTimestamp, getDoc } from 'firebase/firestore';
import { Alert, AlertDescription } from '@/components/ui/alert';
import Image from 'next/image';

export default function MikroTikConfig() {
  const { toast } = useToast();
  const { db } = useFirestore();
  const { user } = useUser();
  
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [routers, setRouters] = useState<any[]>([]);
  const [isLoadingRouters, setIsLoadingRouters] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [siteName, setSiteName] = useState('Hotspot');

  const [routerForm, setRouterForm] = useState({
    id: '',
    name: 'Router Mới',
    host: '192.168.88.1',
    port: '80',
    username: 'admin',
    password: '',
  });

  const [paymentForm, setPaymentForm] = useState<any>({
    bankName: 'Vietcombank (VCB)',
    accountNo: '123456789',
    accountName: 'ADMIN MANAGER',
    phone: '',
    checksumKey: '',
    webhookKey: '16021986',
    payosClientId: '',
    payosApiKey: '',
  });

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
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: routersRef.path,
          operation: 'list',
        }));
      }
    );

    return () => unsubscribe();
  }, [db, user]);

  useEffect(() => {
    if (!db || !user) return;

    // Load Site Name
    const systemRef = doc(db, 'admins', user.uid, 'settings', 'system');
    getDoc(systemRef).then(snap => {
      if (snap.exists()) setSiteName(snap.data().siteName || 'Hotspot');
    });

    const paymentRef = doc(db, 'admins', user.uid, 'settings', 'payment');
    getDoc(paymentRef)
      .then(docSnap => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          setPaymentForm({
            bankName: data.bankName || 'Vietcombank (VCB)',
            accountNo: data.accountNo || '',
            accountName: data.accountName || '',
            phone: data.phone || '',
            checksumKey: data.checksumKey || '',
            webhookKey: data.webhookKey || '16021986',
            payosClientId: data.payosClientId || '',
            payosApiKey: data.payosApiKey || '',
          });
        }
      })
      .catch(async (serverError) => {
        if (serverError.code === 'permission-denied') {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
            path: paymentRef.path,
            operation: 'get',
          }));
        }
      });
  }, [db, user]);

  const handleRouterInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { id, value } = e.target;
    setRouterForm(prev => ({ ...prev, [id]: value }));
  };

  const handlePaymentInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { id, value } = e.target;
    setPaymentForm((prev: any) => ({ ...prev, [id]: value }));
  };

  const handleAddNew = () => {
    setRouterForm({ id: '', name: 'Router Mới', host: '192.168.88.1', port: '80', username: 'admin', password: '' });
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCancel = () => {
    setShowForm(false);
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
        setShowForm(false);
      })
      .catch(async (serverError) => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: routerRef.path,
          operation: 'write',
          requestResourceData: data,
        }));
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
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: routerRef.path,
          operation: 'delete',
        }));
      });
  };

  const handleSavePayment = async () => {
    if (!db || !user) return;
    setIsSaving(true);
    const paymentRef = doc(db, 'admins', user.uid, 'settings', 'payment');
    const data = { ...paymentForm, updatedAt: serverTimestamp() };
    
    setDoc(paymentRef, data, { merge: true })
      .then(() => {
        toast({ title: "Thành công", description: "Đã cập nhật cấu hình thanh toán và bảo mật." });
      })
      .catch(async (serverError) => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: paymentRef.path,
          operation: 'write',
          requestResourceData: data,
        }));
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
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const getBankId = (bankName: string) => {
    if (!bankName) return 'vcb';
    const match = bankName.match(/\(([^)]+)\)/);
    if (match && match[1]) {
      return match[1].toLowerCase().trim();
    }
    return bankName.toLowerCase().trim().split(' ')[0];
  };

  const bankId = getBankId(paymentForm.bankName);
  const qrPreviewUrl = `https://img.vietqr.io/image/${bankId}-${paymentForm.accountNo}-print.png?amount=10000&addInfo=${encodeURIComponent(siteName + '_TEST')}&accountName=${encodeURIComponent(paymentForm.accountName)}`;

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500 pb-20">
      <div className="flex flex-col sm:flex-row justify-between items-center text-center sm:text-left gap-4">
        <div className="w-full">
          <h2 className="text-3xl font-bold font-headline text-slate-800">Cấu Hình Thiết Bị</h2>
          <p className="text-muted-foreground">Quản lý các trạm phát MikroTik và thông tin thanh toán</p>
        </div>
        {!showForm && (
          <Button onClick={handleAddNew} className="gap-2 w-full sm:w-auto shadow-md">
            <Plus className="w-4 h-4" /> Thêm Router Mới
          </Button>
        )}
      </div>

      {showForm && (
        <Card className="bg-white border-slate-100 shadow-lg animate-in slide-in-from-top duration-300 max-w-2xl mx-auto">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <div className="space-y-1 w-full">
              <CardTitle className="text-lg flex items-center justify-center sm:justify-start gap-2 text-primary">
                <Cpu className="w-5 h-5" /> {routerForm.id ? 'Chỉnh Sửa Router' : 'Thông Tin Kết Nối'}
              </CardTitle>
              <CardDescription className="text-center sm:text-left">Cấu hình REST API (RouterOS v7)</CardDescription>
            </div>
            <Button variant="ghost" size="icon" onClick={handleCancel}>
              <X className="w-4 h-4 text-muted-foreground" />
            </Button>
          </CardHeader>
          <CardContent className="space-y-4 pt-4">
            <div className="space-y-2">
              <Label htmlFor="name">Tên Router (Gợi nhớ)</Label>
              <Input id="name" value={routerForm.name} onChange={handleRouterInputChange} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="host">IP / Tên miền</Label>
                <div className="relative">
                  <Server className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                  <Input id="host" value={routerForm.host} onChange={handleRouterInputChange} className="pl-10" />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="port">Cổng REST</Label>
                <Input id="port" value={routerForm.port} onChange={handleRouterInputChange} />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="username">Tài khoản quản trị</Label>
              <Input id="username" value={routerForm.username} onChange={handleRouterInputChange} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Mật khẩu</Label>
              <Input id="password" type="password" value={routerForm.password} onChange={handleRouterInputChange} />
            </div>
          </CardContent>
          <CardFooter className="flex flex-col sm:flex-row gap-2 pt-2">
            <Button className="flex-1 gap-2 w-full" onClick={handleSaveRouter} disabled={isSaving}>
              <Save className="w-4 h-4" /> {isSaving ? "Đang lưu..." : "Lưu Cấu Hình"}
            </Button>
            <Button variant="outline" className="gap-2 w-full sm:w-auto" onClick={() => handleTestConnection()} disabled={isTesting}>
              {isTesting ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />} Thử Kết Nối
            </Button>
          </CardFooter>
        </Card>
      )}

      <Card className="bg-white border-slate-100 shadow-sm">
        <CardHeader>
          <CardTitle className="text-lg text-slate-800 text-center sm:text-left">Thiết Bị Đang Kết Nối</CardTitle>
          <CardDescription className="text-center sm:text-left">Danh sách các trạm phát đang được hệ thống giám sát</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoadingRouters ? (
            <div className="flex justify-center p-8"><Loader2 className="animate-spin text-primary" /></div>
          ) : routers.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground border border-dashed rounded-xl">
              Chưa có router nào được thêm. Hãy thêm thiết bị đầu tiên của bạn.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {routers.map((r) => (
                <div key={r.id} className="flex flex-col sm:flex-row items-center justify-between p-4 rounded-xl border border-slate-100 bg-slate-50/50 hover:border-primary/20 transition-all gap-4 group">
                  <div className="flex items-center gap-4 w-full">
                    <div className="p-2.5 bg-white rounded-lg text-primary shadow-sm border border-slate-100">
                      <Cpu className="w-5 h-5" />
                    </div>
                    <div className="flex-1 text-center sm:text-left">
                      <h4 className="font-bold text-slate-800">{r.name}</h4>
                      <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">{r.host}:{r.port}</p>
                    </div>
                  </div>
                  <div className="flex gap-2 w-full sm:w-auto justify-end sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                    <Button variant="ghost" size="icon" onClick={() => editRouter(r)} className="hover:text-primary h-8 w-8">
                      <Edit3 className="w-4 h-4" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => handleDeleteRouter(r.id)} className="hover:text-red-500 h-8 w-8">
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="bg-white border-slate-100 shadow-sm max-w-4xl mx-auto">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <div className="space-y-1 w-full">
            <CardTitle className="text-lg flex items-center justify-center sm:justify-start gap-2 text-emerald-600">
              <Landmark className="w-5 h-5" /> Cấu Hình VietQR & PayOS
            </CardTitle>
            <CardDescription className="text-center sm:text-left">Thông tin nhận tiền và xác thực thanh toán</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="pt-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="space-y-4">
              <Alert className="bg-blue-50 border-blue-100">
                <Info className="h-4 w-4 text-blue-600" />
                <AlertDescription className="text-xs text-blue-700">
                  Nhập mã ngân hàng chuẩn Napas. Ví dụ: <strong>BIDV</strong>, <strong>VCB</strong>, <strong>TCB</strong>.
                </AlertDescription>
              </Alert>
              <div className="space-y-2">
                <Label htmlFor="bankName">Tên ngân hàng (Mã viết tắt)</Label>
                <Input id="bankName" value={paymentForm.bankName} onChange={handlePaymentInputChange} placeholder="Ví dụ: BIDV" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="accountNo">Số tài khoản</Label>
                <Input id="accountNo" value={paymentForm.accountNo} onChange={handlePaymentInputChange} placeholder="Số tài khoản thụ hưởng" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="accountName">Tên chủ tài khoản (Không dấu)</Label>
                <Input id="accountName" value={paymentForm.accountName} onChange={handlePaymentInputChange} placeholder="NGUYEN VAN A" />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="phone">Số điện thoại hỗ trợ khách hàng</Label>
                <div className="relative">
                  <Phone className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                  <Input id="phone" value={paymentForm.phone} onChange={handlePaymentInputChange} className="pl-10" placeholder="Số điện thoại liên hệ khi gặp lỗi" />
                </div>
              </div>
            </div>

            <div className="flex flex-col items-center justify-center p-6 bg-slate-50 rounded-[2rem] border border-dashed border-slate-200">
              <div className="text-center space-y-2 mb-6">
                <div className="inline-flex items-center gap-2 px-3 py-1 bg-white rounded-full text-[10px] font-bold text-slate-500 shadow-sm border">
                  <Eye className="w-3 h-3" /> XEM TRƯỚC MÃ QR
                </div>
                <p className="text-[10px] text-muted-foreground italic">Mã này dùng để kiểm tra thông tin ngân hàng của bạn.</p>
              </div>
              
              <div className="bg-white p-4 rounded-2xl shadow-xl border-4 border-white ring-1 ring-slate-100 relative group">
                <Image 
                  src={qrPreviewUrl} 
                  alt="QR Preview" 
                  width={240} 
                  height={240} 
                  className="rounded-lg transition-all"
                  unoptimized
                />
                <div className="absolute -bottom-2 -right-2 bg-emerald-500 text-white p-2 rounded-full shadow-lg">
                  <QrCode className="w-4 h-4" />
                </div>
              </div>

              <div className="mt-6 w-full space-y-2">
                <div className="flex justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400 px-2">
                  <span>Số tiền mẫu</span>
                  <span className="text-emerald-600">10,000 VNĐ</span>
                </div>
                <div className="flex justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400 px-2">
                  <span>Nội dung</span>
                  <span className="text-primary">{siteName}_TEST</span>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-8 mt-8 border-t border-slate-100 space-y-6">
            <div className="flex items-center gap-2 text-primary font-bold">
              <ShieldAlert className="w-4 h-4" /> Bảo mật Webhook & API Keys (PayOS / MacroDroid)
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label htmlFor="payosClientId" className="text-[10px] font-black uppercase text-slate-400 tracking-widest">PayOS Client ID</Label>
                <Input 
                  id="payosClientId" 
                  value={paymentForm.payosClientId || ''} 
                  onChange={handlePaymentInputChange} 
                  placeholder="ID từ PayOS Dashboard"
                  className="bg-white"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="payosApiKey" className="text-[10px] font-black uppercase text-slate-400 tracking-widest">PayOS API Key</Label>
                <Input 
                  id="payosApiKey" 
                  value={paymentForm.payosApiKey || ''} 
                  onChange={handlePaymentInputChange} 
                  placeholder="API Key từ PayOS Dashboard"
                  type="password"
                  className="bg-white"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="checksumKey" className="text-[10px] font-black uppercase text-slate-400 tracking-widest">PayOS Checksum Key</Label>
                <div className="relative">
                  <Key className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                  <Input 
                    id="checksumKey" 
                    value={paymentForm.checksumKey} 
                    onChange={handlePaymentInputChange} 
                    placeholder="Checksum Key để xác thực Webhook"
                    type="password"
                    className="pl-10 bg-white"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="webhookKey" className="text-[10px] font-black uppercase text-slate-400 tracking-widest">MacroDroid Webhook Key</Label>
                <div className="relative">
                  <Key className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                  <Input 
                    id="webhookKey" 
                    value={paymentForm.webhookKey} 
                    onChange={handlePaymentInputChange} 
                    placeholder="Mã bí mật khớp với MacroDroid"
                    type="password"
                    className="pl-10 bg-white"
                  />
                </div>
              </div>
            </div>
          </div>
        </CardContent>
        <CardFooter className="pt-2">
          <Button className="w-full gap-2 bg-emerald-600 hover:bg-emerald-700 text-white h-12 rounded-xl font-bold shadow-lg shadow-emerald-500/20" onClick={handleSavePayment} disabled={isSaving}>
            <Save className="w-4 h-4" /> {isSaving ? "Đang lưu..." : "Lưu Toàn Bộ Thông Tin Cấu Hình"}
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
