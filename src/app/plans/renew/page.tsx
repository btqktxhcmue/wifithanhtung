
"use client";

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ChevronLeft, Wifi, Calendar, User, Zap, ShieldCheck, Loader2, ArrowRight, Clock, MapPin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useFirestore } from '@/firebase';
import { doc, getDoc, collectionGroup, getDocs } from 'firebase/firestore';
import { format } from 'date-fns';
import { vi } from 'date-fns/locale';

export default function RenewDashboard() {
  const router = useRouter();
  const { db } = useFirestore();
  const searchParams = useSearchParams();
  
  const username = searchParams.get('username');
  const adminId = searchParams.get('adminId');
  const userId = searchParams.get('userId');

  const [user, setUser] = useState<any>(null);
  const [plans, setPlans] = useState<any[]>([]);
  const [routers, setRouters] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [siteName, setSiteName] = useState('Hotspot Manager');

  // Renewal Selection
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [selectedMonths, setSelectedMonths] = useState('1');
  const [selectedRouterId, setSelectedRouterId] = useState('');

  useEffect(() => {
    async function fetchData() {
      if (!db || !adminId || !userId) return;
      
      try {
        const systemRef = doc(db, 'admins', adminId, 'settings', 'system');
        const sysSnap = await getDoc(systemRef);
        if (sysSnap.exists()) setSiteName(sysSnap.data().siteName || 'Hotspot Manager');

        const userRef = doc(db, 'admins', adminId, 'hotspot_users', userId);
        const userSnap = await getDoc(userRef);
        if (userSnap.exists()) {
          const userData = userSnap.data();
          setUser(userData);
        }

        const plansRef = collectionGroup(db, 'plans');
        const planSnapshot = await getDocs(plansRef);
        const planList = planSnapshot.docs
          .filter(d => d.ref.path.includes(`admins/${adminId}`))
          .map(doc => ({ id: doc.id, ...doc.data() }));
        setPlans(planList);
        
        if (userSnap.exists()) {
          const userData = userSnap.data();
          const matchedPlan = planList.find(p => p.name === userData.planName);
          if (matchedPlan) setSelectedPlanId(matchedPlan.id);
          else if (planList.length > 0) setSelectedPlanId(planList[0].id);
        } else if (planList.length > 0) {
          setSelectedPlanId(planList[0].id);
        }

        const routerSnapshot = await getDocs(collectionGroup(db, 'routers'));
        const routerList = routerSnapshot.docs
          .filter(d => d.ref.path.includes(`admins/${adminId}`))
          .map(doc => ({ id: doc.id, ...doc.data() }));
        setRouters(routerList);
        if (routerList.length > 0) setSelectedRouterId(routerList[0].id);

      } catch (error) {
        console.error("Lỗi tải dữ liệu:", error);
      } finally {
        setIsLoading(false);
      }
    }
    fetchData();
  }, [db, adminId, userId]);

  const handleRenew = () => {
    const plan = plans.find(p => p.id === selectedPlanId);
    const router_obj = routers.find(r => r.id === selectedRouterId);
    
    if (!plan || !router_obj || !user) return;

    setIsProcessing(true);
    const basePrice = parseInt(plan.price.toString().replace(/\D/g, '')) || 0;
    const totalPrice = basePrice * parseInt(selectedMonths);

    const queryParams = new URLSearchParams({
      planId: plan.id,
      planName: plan.name || 'Gói cước',
      amount: totalPrice.toString(),
      months: selectedMonths,
      username: user.username,
      fullName: user.fullName || '',
      password: user.password,
      adminId: adminId!,
      routerId: selectedRouterId,
      isRenewal: 'true',
      userId: userId!
    }).toString();

    router.push(`/payment?${queryParams}`);
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="animate-spin text-primary w-12 h-12" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50">
        <Card className="max-w-md w-full text-center">
          <CardHeader>
            <CardTitle>Không tìm thấy tài khoản</CardTitle>
            <CardDescription>Vui lòng đăng nhập lại từ trang chủ.</CardDescription>
          </CardHeader>
          <CardFooter>
            <Button variant="outline" className="w-full" asChild><Link href="/">Quay lại</Link></Button>
          </CardFooter>
        </Card>
      </div>
    );
  }

  const isExpired = user.expiredAt?.toDate ? user.expiredAt.toDate() < new Date() : true;

  return (
    <div className="min-h-screen bg-slate-50 pb-24">
      <header className="h-16 bg-white border-b border-slate-100 flex items-center justify-center px-4 lg:px-8 sticky top-0 z-50">
        <div className="font-bold text-slate-800 tracking-tight flex items-center gap-2">
          <Wifi className="w-5 h-5 text-primary" />
          {siteName}
        </div>
      </header>

      <main className="container mx-auto px-4 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-1 space-y-6">
            <Card className="shadow-sm border-slate-100 overflow-hidden rounded-3xl">
              <div className="bg-gradient-to-r from-primary to-blue-600 h-28 relative">
                <div className="absolute -bottom-12 left-1/2 -translate-x-1/2 lg:left-10 lg:translate-x-0">
                  <div className="w-24 h-24 rounded-3xl bg-white p-1.5 shadow-xl">
                    <div className="w-full h-full bg-slate-100 rounded-2xl flex items-center justify-center text-primary">
                      <User className="w-12 h-12" />
                    </div>
                  </div>
                </div>
              </div>
              <CardHeader className="pt-16 pb-6 text-center lg:text-left">
                <CardTitle className="text-2xl font-black text-slate-800">
                  {user.fullName || user.username}
                </CardTitle>
                <CardDescription className="font-medium text-slate-500">Tài khoản: {user.username}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 px-6">
                <div className="flex items-center justify-between p-4 rounded-2xl bg-slate-50/50 border border-slate-100">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-500">
                    <Clock className="w-4 h-4" /> Trạng thái
                  </div>
                  <Badge className={isExpired ? 'bg-red-500 text-white border-none px-3 py-1' : 'bg-emerald-500 text-white border-none px-3 py-1'}>
                    {isExpired ? 'Đã hết hạn' : 'Đang hoạt động'}
                  </Badge>
                </div>
                <div className="flex items-center justify-between p-4 rounded-2xl bg-slate-50/50 border border-slate-100">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-500">
                    <Calendar className="w-4 h-4" /> Ngày hết hạn
                  </div>
                  <div className="text-sm font-bold text-slate-900 text-right">
                    {user.expiredAt?.toDate ? format(user.expiredAt.toDate(), 'dd/MM/yyyy', { locale: vi }) : 'Chưa xác định'}
                  </div>
                </div>
                <div className="flex items-center justify-between p-4 rounded-2xl bg-slate-50/50 border border-slate-100">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-500">
                    <Zap className="w-4 h-4" /> Gói hiện tại
                  </div>
                  <div className="text-sm font-bold text-primary">{user.planName}</div>
                </div>
              </CardContent>
            </Card>

            <div className="p-5 bg-blue-50 border border-blue-100 rounded-3xl flex gap-4">
              <ShieldCheck className="w-6 h-6 text-primary flex-shrink-0" />
              <p className="text-xs text-blue-700 leading-relaxed font-medium">
                Khi bạn gia hạn sớm, thời gian sử dụng mới sẽ được cộng nối tiếp vào ngày hết hạn hiện tại. Nếu đã hết hạn, ngày mới sẽ tính từ lúc thanh toán thành công.
              </p>
            </div>
          </div>

          <div className="lg:col-span-2">
            <Card className="shadow-2xl border-primary/10 rounded-3xl overflow-hidden">
              <CardHeader className="bg-slate-50/50 border-b border-slate-100 p-8">
                <CardTitle className="text-2xl font-bold flex items-center gap-3">
                  <ArrowRight className="w-6 h-6 text-primary" /> Mua Thêm Thời Gian
                </CardTitle>
                <CardDescription className="text-base">Chọn gói cước và thời gian bạn muốn gia hạn</CardDescription>
              </CardHeader>
              <CardContent className="p-8 space-y-8">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div className="space-y-3">
                    <Label className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-slate-400">
                      <Zap className="w-4 h-4" /> Chọn Gói Cước
                    </Label>
                    <Select value={selectedPlanId} onValueChange={setSelectedPlanId}>
                      <SelectTrigger className="h-14 rounded-2xl border-slate-200 shadow-sm focus:ring-primary">
                        <SelectValue placeholder="Chọn gói cước" />
                      </SelectTrigger>
                      <SelectContent className="rounded-2xl">
                        {plans.map(plan => (
                          <SelectItem key={plan.id} value={plan.id} className="rounded-xl">{plan.name} ({plan.price}đ)</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-3">
                    <Label className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-slate-400">
                      <Calendar className="w-4 h-4" /> Thời Gian Gia Hạn
                    </Label>
                    <Select value={selectedMonths} onValueChange={setSelectedMonths}>
                      <SelectTrigger className="h-14 rounded-2xl border-slate-200 shadow-sm focus:ring-primary">
                        <SelectValue placeholder="Chọn số tháng" />
                      </SelectTrigger>
                      <SelectContent className="rounded-2xl">
                        <SelectItem value="1" className="rounded-xl">1 Tháng</SelectItem>
                        <SelectItem value="3" className="rounded-xl">3 Tháng (Tiết kiệm)</SelectItem>
                        <SelectItem value="6" className="rounded-xl">6 Tháng (Ưu đãi lớn)</SelectItem>
                        <SelectItem value="12" className="rounded-xl">12 Tháng (Vua Hotspot)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-3">
                  <Label className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-slate-400">
                    <MapPin className="w-4 h-4" /> Địa điểm kết nối
                  </Label>
                  <Select value={selectedRouterId} onValueChange={setSelectedRouterId}>
                    <SelectTrigger className="h-14 rounded-2xl border-slate-200 shadow-sm focus:ring-primary">
                      <SelectValue placeholder="Chọn Router" />
                    </SelectTrigger>
                    <SelectContent className="rounded-2xl">
                      {routers.map(r => (
                        <SelectItem key={r.id} value={r.id} className="rounded-xl">{r.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="p-8 bg-slate-900 rounded-[2.5rem] flex flex-col md:flex-row justify-between items-center gap-6 mt-10 shadow-xl shadow-slate-200">
                  <div className="text-center md:text-left">
                    <p className="text-slate-400 text-sm font-bold uppercase tracking-widest">Tổng thanh toán</p>
                    <p className="text-4xl font-black text-white mt-1">
                      {(parseInt(plans.find(p => p.id === selectedPlanId)?.price.toString().replace(/\D/g, '') || '0') * parseInt(selectedMonths)).toLocaleString()}đ
                    </p>
                  </div>
                  <Button 
                    size="lg" 
                    className="h-16 px-12 font-bold text-xl rounded-2xl shadow-2xl shadow-primary/30 w-full md:w-auto hover:scale-105 transition-transform"
                    onClick={handleRenew}
                    disabled={isProcessing || !selectedPlanId}
                  >
                    {isProcessing ? <Loader2 className="animate-spin mr-2" /> : <Zap className="mr-2 w-6 h-6 fill-white" />}
                    Gia Hạn Ngay
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>

        <div className="mt-20 flex flex-col items-center gap-6 border-t border-slate-200 pt-12">
          <Button variant="outline" asChild className="gap-2 h-12 px-8 rounded-2xl border-slate-200 hover:bg-slate-100 transition-colors font-bold text-slate-600">
            <Link href="/">
              <ChevronLeft className="w-5 h-5" /> Quay lại trang chủ
            </Link>
          </Button>
          <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">trang cá nhân của tôi</p>
          <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">© {new Date().getFullYear()} {siteName}</p>
        </div>
      </main>
    </div>
  );
}
