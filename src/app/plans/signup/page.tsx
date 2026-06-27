
"use client";

import { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { User, Lock, ChevronLeft, Wifi, MapPin, Loader2, Calendar, UserCircle, ShieldCheck, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useFirestore } from '@/firebase';
import { collectionGroup, getDocs, query, limit, doc, getDoc, setDoc, collection, serverTimestamp } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';

function SignupContent() {
  const router = useRouter();
  const { db } = useFirestore();
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const initialPlanId = searchParams.get('planId');
  
  const [isLoading, setIsLoading] = useState(false);
  const [isFetchingData, setIsFetchingData] = useState(true);
  const [routers, setRouters] = useState<any[]>([]);
  const [plans, setPlans] = useState<any[]>([]);
  const [selectedRouterId, setSelectedRouterId] = useState<string>('');
  const [selectedPlanId, setSelectedPlanId] = useState<string>(initialPlanId || '');
  const [selectedMonths, setSelectedMonths] = useState<string>('1');
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [siteName, setSiteName] = useState('Hotspot Manager');

  useEffect(() => {
    async function fetchData() {
      if (!db) return;
      try {
        const routerSnapshot = await getDocs(collectionGroup(db, 'routers'));
        const routerList = routerSnapshot.docs.map(doc => ({ id: doc.id, adminId: doc.ref.path.split('/')[1], ...doc.data() }));
        setRouters(routerList);
        if (routerList.length > 0) setSelectedRouterId(routerList[0].id);

        const planSnapshot = await getDocs(collectionGroup(db, 'plans'));
        const planList = planSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setPlans(planList);
        if (!selectedPlanId && planList.length > 0) setSelectedPlanId(planList[0].id);

        const systemQuery = query(collectionGroup(db, 'settings'), limit(10));
        const systemSnapshot = await getDocs(systemQuery);
        const systemDoc = systemSnapshot.docs.find(d => d.id === 'system');
        if (systemDoc) setSiteName(systemDoc.data().siteName || 'Hotspot Manager');
      } catch (e) {} finally { setIsFetchingData(false); }
    }
    fetchData();
  }, [db]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirmPassword) { toast({ variant: "destructive", title: "Lỗi", description: "Mật khẩu không khớp." }); return; }
    if (username.includes(' ')) { toast({ variant: "destructive", title: "Lỗi", description: "Tên đăng nhập không được có dấu cách." }); return; }

    setIsLoading(true);
    const selRouter = routers.find(r => r.id === selectedRouterId);
    const selPlan = plans.find(p => p.id === selectedPlanId);
    if (!selRouter || !selPlan || !db) { setIsLoading(false); return; }

    try {
      const userFsId = username.trim().replace(/[^a-zA-Z0-9]/g, '_');
      const userSnap = await getDoc(doc(db, 'admins', selRouter.adminId, 'hotspot_users', userFsId));
      if (userSnap.exists()) { 
        toast({ variant: "destructive", title: "Lỗi", description: "Tài khoản đã tồn tại." }); 
        setIsLoading(false); 
        return; 
      }

      const basePrice = parseInt(selPlan.price.toString().replace(/\D/g, '')) || 0;
      const totalPrice = Math.round(basePrice * parseFloat(selectedMonths));
      
      // Tạo giao dịch tạm trong Firestore cho SePay đối soát
      const newTxRef = doc(collection(db, 'admins', selRouter.adminId, 'transactions'));
      await setDoc(newTxRef, {
        amount: totalPrice.toString(),
        username: username.trim(),
        fullName: fullName.trim(),
        password: password,
        planName: selPlan.name,
        planId: selectedPlanId,
        routerId: selectedRouterId,
        months: selectedMonths,
        status: 'pending',
        createdAt: serverTimestamp(),
      });

      // Chuyển hướng đến trang thanh toán VietQR
      const q = new URLSearchParams({ 
        planId: selectedPlanId, 
        planName: selPlan.name, 
        amount: totalPrice.toString(), 
        months: selectedMonths, 
        username: username.trim(), 
        fullName: fullName.trim(), 
        adminId: selRouter.adminId, 
        routerId: selectedRouterId, 
        password 
      }).toString();
      
      router.push(`/payment?${q}`);
      
    } catch (e: any) { 
      toast({ variant: "destructive", title: "Lỗi hệ thống", description: e.message });
      setIsLoading(false); 
    }
  };

  const currentPlan = plans.find(p => p.id === selectedPlanId);
  const basePrice = currentPlan ? parseInt(currentPlan.price.toString().replace(/\D/g, '')) || 0 : 0;
  const totalPrice = Math.round(basePrice * parseFloat(selectedMonths));

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50">
      <Card className="w-full max-w-lg bg-white rounded-[2rem] shadow-2xl overflow-hidden border-none">
        <CardHeader className="text-center pt-10 pb-6 bg-slate-50/50 border-b border-slate-100">
          <div className="w-16 h-16 bg-primary/10 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <Wifi className="w-8 h-8 text-primary" />
          </div>
          <CardTitle className="text-3xl font-black text-slate-800">Đăng Ký Truy Cập</CardTitle>
          <CardDescription className="text-sm">Tạo tài khoản tại <span className="text-primary font-bold">{siteName}</span></CardDescription>
        </CardHeader>
        <CardContent className="p-6 sm:p-10">
          {isFetchingData ? (
            <div className="flex flex-col items-center justify-center p-10 gap-4">
              <Loader2 className="animate-spin text-primary w-10 h-10" />
              <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">Đang tải dữ liệu...</p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Plan & Duration Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase text-slate-400 ml-1 tracking-widest">Chọn Gói Cước</Label>
                  <Select value={selectedPlanId} onValueChange={setSelectedPlanId}>
                    <SelectTrigger className="h-14 rounded-2xl border-slate-100 bg-slate-50/50 font-bold shadow-inner">
                      <SelectValue placeholder="Chọn gói" />
                    </SelectTrigger>
                    <SelectContent className="rounded-2xl border-slate-100">
                      {plans.map(p => (
                        <SelectItem key={p.id} value={p.id} className="rounded-xl h-12">
                          {p.name} ({p.price}đ)
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase text-slate-400 ml-1 tracking-widest">Thời Gian</Label>
                  <Select value={selectedMonths} onValueChange={setSelectedMonths}>
                    <SelectTrigger className="h-14 rounded-2xl border-slate-100 bg-slate-50/50 font-bold shadow-inner">
                      <SelectValue placeholder="Thời hạn" />
                    </SelectTrigger>
                    <SelectContent className="rounded-2xl border-slate-100">
                      <SelectItem value="0.25" className="rounded-xl h-12">1 Tuần</SelectItem>
                      <SelectItem value="1" className="rounded-xl h-12">1 Tháng (30 Ngày)</SelectItem>
                      <SelectItem value="3" className="rounded-xl h-12">3 Tháng</SelectItem>
                      <SelectItem value="6" className="rounded-xl h-12">6 Tháng</SelectItem>
                      <SelectItem value="12" className="rounded-xl h-12">1 Năm</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase text-slate-400 ml-1 tracking-widest">Địa điểm kết nối</Label>
                <Select value={selectedRouterId} onValueChange={setSelectedRouterId}>
                  <SelectTrigger className="h-14 rounded-2xl border-slate-100 bg-slate-50/50 font-bold shadow-inner">
                    <div className="flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-orange-500" />
                      <SelectValue placeholder="Chọn địa điểm" />
                    </div>
                  </SelectTrigger>
                  <SelectContent className="rounded-2xl border-slate-100">
                    {routers.map(r => <SelectItem key={r.id} value={r.id} className="rounded-xl h-12">{r.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase text-slate-400 ml-1 tracking-widest">Họ và tên của bạn</Label>
                <Input value={fullName} onChange={e => setFullName(e.target.value)} required className="h-14 rounded-2xl border-slate-100 bg-slate-50/50 shadow-inner px-5 font-medium" placeholder="Nguyễn Văn A" />
              </div>

              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase text-slate-400 ml-1 tracking-widest">Tên đăng nhập Wi-Fi</Label>
                <div className="relative">
                  <User className="absolute left-4 top-4.5 w-5 h-5 text-slate-400" />
                  <Input value={username} onChange={e => setUsername(e.target.value)} required className="h-14 pl-12 rounded-2xl border-slate-100 bg-slate-50/50 shadow-inner font-mono font-bold" placeholder="user123" />
                </div>
                <p className="text-[9px] text-muted-foreground px-1 italic">Tên này dùng để đăng nhập vào trang chào Wi-Fi.</p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase text-slate-400 ml-1 tracking-widest">Mật khẩu</Label>
                  <Input type="password" value={password} onChange={e => setPassword(e.target.value)} required className="h-14 rounded-2xl border-slate-100 bg-slate-50/50 shadow-inner px-5" placeholder="••••••" />
                </div>
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase text-slate-400 ml-1 tracking-widest">Xác nhận</Label>
                  <Input type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} required className="h-14 rounded-2xl border-slate-100 bg-slate-50/50 shadow-inner px-5" placeholder="••••••" />
                </div>
              </div>

              {/* Total Summary */}
              <div className="p-6 bg-slate-900 rounded-[2rem] text-white flex justify-between items-center shadow-xl shadow-primary/20 border-4 border-slate-800 animate-in zoom-in-95 duration-500">
                <div className="space-y-0.5">
                  <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Tổng tiền thanh toán</p>
                  <p className="text-2xl font-black text-primary tabular-nums">{totalPrice.toLocaleString()}đ</p>
                </div>
                <div className="text-right">
                  <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Thời hạn mua</p>
                  <Badge variant="outline" className="text-white border-white/20 bg-white/5 font-bold">{selectedMonths === '0.25' ? '1 Tuần' : selectedMonths + ' Tháng'}</Badge>
                </div>
              </div>

              <Button type="submit" className="w-full h-16 font-black text-xl rounded-2xl shadow-2xl shadow-primary/30 mt-4 transition-transform hover:scale-[1.02] active:scale-95 bg-primary hover:bg-primary/90" disabled={isLoading}>
                {isLoading ? <Loader2 className="animate-spin mr-2" /> : <Zap className="w-6 h-6 mr-2 fill-current" />} 
                Thanh Toán Ngay
              </Button>
            </form>
          )}
        </CardContent>
        <CardFooter className="bg-slate-50/50 p-6 flex flex-col gap-4 border-t border-slate-100">
          <p className="text-[10px] text-muted-foreground text-center">Bằng cách nhấn Thanh Toán, bạn đồng ý với các Điều khoản sử dụng của hệ thống Wi-Fi chúng tôi.</p>
          <Button variant="ghost" asChild className="text-slate-400 font-bold hover:bg-transparent hover:text-primary">
            <Link href="/"><ChevronLeft className="w-4 h-4 mr-1" /> Quay lại trang chủ</Link>
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><Loader2 className="animate-spin text-primary w-12 h-12" /></div>}>
      <SignupContent />
    </Suspense>
  );
}
