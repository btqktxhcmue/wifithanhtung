
"use client";

import { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Wifi, Zap, Loader2, Home, MapPin, Package, Calendar } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useFirestore } from '@/firebase';
import { doc, getDoc, collectionGroup, getDocs, collection, setDoc, serverTimestamp } from 'firebase/firestore';
import { format } from 'date-fns';
import { vi } from 'date-fns/locale';
import { createPayOSPaymentLink } from '@/actions/payos';
import { useToast } from '@/hooks/use-toast';

function RenewContent() {
  const router = useRouter();
  const { db } = useFirestore();
  const { toast } = useToast();
  const searchParams = useSearchParams();
  
  const adminId = searchParams.get('adminId');
  const userId = searchParams.get('userId');

  const [user, setUser] = useState<any>(null);
  const [plans, setPlans] = useState<any[]>([]);
  const [routers, setRouters] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [siteName, setSiteName] = useState('Hotspot Manager');

  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [selectedMonths, setSelectedMonths] = useState('1');
  const [selectedRouterId, setSelectedRouterId] = useState('');

  useEffect(() => {
    async function fetchData() {
      if (!db || !adminId || !userId) return;
      try {
        const sysSnap = await getDoc(doc(db, 'admins', adminId, 'settings', 'system'));
        if (sysSnap.exists()) setSiteName(sysSnap.data().siteName || 'Hotspot Manager');

        const userSnap = await getDoc(doc(db, 'admins', adminId, 'hotspot_users', userId));
        if (userSnap.exists()) setUser(userSnap.data());

        // Fetch Plans and Routers to get IDs
        const planSnapshot = await getDocs(collectionGroup(db, 'plans'));
        const planList = planSnapshot.docs
          .filter(d => d.ref.path.includes(`admins/${adminId}`))
          .map(doc => ({ id: doc.id, ...doc.data() }));
        setPlans(planList);
        
        if (userSnap.exists() && planList.length > 0) {
          const matchedPlan = planList.find(p => p.name === userSnap.data().planName);
          setSelectedPlanId(matchedPlan ? matchedPlan.id : planList[0].id);
        }

        const routerSnapshot = await getDocs(collectionGroup(db, 'routers'));
        const routerList = routerSnapshot.docs
          .filter(d => d.ref.path.includes(`admins/${adminId}`))
          .map(doc => ({ id: doc.id, ...doc.data() }));
        setRouters(routerList);
        
        if (userSnap.exists() && routerList.length > 0) {
          const matchedRouter = routerList.find(r => r.name === userSnap.data()?.routerName);
          setSelectedRouterId(matchedRouter ? matchedRouter.id : routerList[0].id);
        }
      } catch (e) {
        console.error("Error fetching renewal data:", e);
      } finally { 
        setIsLoading(false); 
      }
    }
    fetchData();
  }, [db, adminId, userId]);

  const handleRenew = async () => {
    const plan = plans.find(p => p.id === selectedPlanId);
    const selRouter = routers.find(r => r.id === selectedRouterId);
    if (!plan || !selRouter || !user || !db || !adminId) {
      toast({ variant: "destructive", title: "Lỗi", description: "Dữ liệu cấu hình không hợp lệ." });
      return;
    }
    
    setIsProcessing(true);
    
    try {
      const basePrice = parseInt(plan.price.toString().replace(/\D/g, '')) || 0;
      const totalPrice = Math.round(basePrice * parseFloat(selectedMonths));
      
      const sitePrefix = siteName.toUpperCase().replace(/[^A-Z0-9]/g, '');
      const description = `${sitePrefix} ${user.username}`;

      // 1. Tạo Link PayOS
      const payosResult = await createPayOSPaymentLink({
        adminId: adminId,
        amount: totalPrice,
        description: description,
        returnUrl: `${window.location.origin}/payment/success?adminId=${adminId}&username=${user.username}`,
        cancelUrl: `${window.location.origin}/payment/cancel?adminId=${adminId}&username=${user.username}`
      });

      // 2. Lưu giao dịch
      const newTxRef = doc(collection(db, 'admins', adminId, 'transactions'));
      await setDoc(newTxRef, {
        amount: totalPrice.toString(),
        username: user.username,
        planName: plan.name, 
        planId: plan.id,
        routerId: selRouter.id,
        months: selectedMonths,
        password: user.password,
        fullName: user.fullName || '',
        isRenewal: true,
        userId: userId,
        status: 'pending',
        orderCode: payosResult.success ? payosResult.orderCode : null,
        createdAt: serverTimestamp(),
      });

      if (payosResult.success && payosResult.checkoutUrl) {
        window.location.href = payosResult.checkoutUrl;
      } else {
        // Fallback Manual QR
        const queryParams = new URLSearchParams({
          planId: plan.id, 
          planName: plan.name, 
          amount: totalPrice.toString(), 
          months: selectedMonths,
          username: user.username, 
          fullName: user.fullName || '', 
          password: user.password,
          adminId: adminId, 
          routerId: selRouter.id, 
          isRenewal: 'true', 
          userId: userId!
        }).toString();
        router.push(`/payment?${queryParams}`);
      }
    } catch (e: any) {
      toast({ variant: "destructive", title: "Lỗi", description: e.message });
      setIsProcessing(false);
    }
  };

  if (isLoading) return <div className="min-h-screen flex items-center justify-center"><Loader2 className="animate-spin text-primary w-12 h-12" /></div>;
  if (!user) return <div className="min-h-screen flex items-center justify-center p-4"><Card className="max-w-md w-full text-center"><CardHeader><CardTitle>Không tìm thấy tài khoản</CardTitle></CardHeader><CardFooter><Button variant="outline" className="w-full" asChild><Link href="/">Quay lại</Link></Button></CardFooter></Card></div>;

  const isExpired = user.expiredAt?.toDate ? user.expiredAt.toDate() < new Date() : true;

  return (
    <div className="min-h-screen bg-slate-50 pb-24">
      <header className="h-16 bg-white border-b flex items-center justify-center px-4 sticky top-0 z-50">
        <div className="font-bold flex items-center gap-2">
          <Wifi className="w-5 h-5 text-primary" />{siteName}
        </div>
      </header>
      
      <main className="container mx-auto px-4 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 max-w-6xl mx-auto">
          {/* USER INFO PANEL */}
          <div className="lg:col-span-1 space-y-6">
            <Card className="rounded-[2rem] overflow-hidden shadow-sm border-none bg-white">
              <div className="bg-gradient-to-br from-primary to-blue-600 h-24" />
              <CardHeader className="pt-10 text-center">
                <CardTitle className="text-2xl font-black text-slate-800">{user.fullName || user.username}</CardTitle>
                <CardDescription className="font-mono text-xs uppercase tracking-widest">ID: {user.username}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 px-4 pb-8">
                <div className="flex justify-between items-center p-3.5 bg-slate-50/80 rounded-2xl border border-slate-100/50">
                  <span className="text-xs font-bold text-slate-500 uppercase">Trạng thái</span>
                  <Badge className={isExpired ? 'bg-red-500 hover:bg-red-600 border-none' : 'bg-emerald-500 hover:bg-emerald-600 border-none'}>
                    {isExpired ? 'Hết hạn' : 'Hoạt động'}
                  </Badge>
                </div>
                <div className="flex justify-between items-center p-3.5 bg-slate-50/80 rounded-2xl border border-slate-100/50">
                  <span className="text-xs font-bold text-slate-500 uppercase">Hết hạn</span>
                  <span className="font-bold text-slate-700 flex items-center gap-1.5 text-sm">
                    <Calendar className="w-3.5 h-3.5 text-primary" />
                    {user.expiredAt?.toDate ? format(user.expiredAt.toDate(), 'dd/MM/yyyy', { locale: vi }) : 'N/A'}
                  </span>
                </div>
                <div className="flex justify-between items-center p-3.5 bg-slate-50/80 rounded-2xl border border-slate-100/50">
                  <span className="text-xs font-bold text-slate-500 uppercase">Gói hiện tại</span>
                  <span className="font-bold text-primary flex items-center gap-1.5 text-sm">
                    <Package className="w-3.5 h-3.5" />
                    {user.planName}
                  </span>
                </div>
                <div className="flex justify-between items-center p-3.5 bg-slate-50/80 rounded-2xl border border-slate-100/50">
                  <span className="text-xs font-bold text-slate-500 uppercase">Địa điểm</span>
                  <span className="font-bold text-slate-700 flex items-center gap-1.5 text-sm">
                    <MapPin className="w-3.5 h-3.5 text-orange-500" />
                    {user.routerName}
                  </span>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* RENEWAL PANEL */}
          <div className="lg:col-span-2">
            <Card className="rounded-[2.5rem] shadow-xl border-none p-6 sm:p-10 space-y-10 bg-white text-center">
              <div className="space-y-2">
                <div className="w-16 h-16 bg-primary/10 rounded-3xl flex items-center justify-center mx-auto mb-4">
                  <Zap className="w-8 h-8 text-primary fill-current" />
                </div>
                <h2 className="text-2xl sm:text-4xl font-black text-slate-800">Gia hạn tài khoản</h2>
                <p className="text-slate-400 text-sm max-w-sm mx-auto">Chọn thời gian bạn muốn cộng thêm vào tài khoản hiện tại.</p>
              </div>

              <div className="max-w-md mx-auto space-y-6">
                <div className="space-y-3 text-left">
                  <Label className="text-xs font-black uppercase text-slate-500 ml-1 tracking-widest">Thời gian cộng thêm</Label>
                  <Select value={selectedMonths} onValueChange={setSelectedMonths}>
                    <SelectTrigger className="h-16 rounded-2xl border-slate-100 bg-slate-50/50 text-base font-bold shadow-inner">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-2xl p-2 border-slate-100 shadow-xl">
                      <SelectItem value="0.25" className="rounded-xl h-12 font-medium">1 Tuần (7 Ngày)</SelectItem>
                      <SelectItem value="1" className="rounded-xl h-12 font-medium">1 Tháng (30 Ngày)</SelectItem>
                      <SelectItem value="3" className="rounded-xl h-12 font-medium">3 Tháng</SelectItem>
                      <SelectItem value="6" className="rounded-xl h-12 font-medium">6 Tháng</SelectItem>
                      <SelectItem value="12" className="rounded-xl h-12 font-medium">12 Tháng</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="p-8 bg-slate-900 rounded-[2.5rem] text-white space-y-8 shadow-2xl shadow-primary/20 relative overflow-hidden group">
                  <div className="absolute top-0 right-0 w-32 h-32 bg-primary/20 rounded-full blur-3xl -mr-16 -mt-16 group-hover:bg-primary/30 transition-all" />
                  
                  <div className="space-y-1 relative z-10">
                    <p className="text-[10px] text-slate-400 font-black uppercase tracking-[0.3em]">TỔNG TIỀN THANH TOÁN</p>
                    <p className="text-4xl sm:text-6xl font-black text-primary tabular-nums">
                      {Math.round((parseInt(plans.find(p => p.id === selectedPlanId)?.price.toString().replace(/\D/g, '') || '0') * parseFloat(selectedMonths))).toLocaleString()}đ
                    </p>
                  </div>
                  
                  <Button 
                    size="lg" 
                    className="w-full h-16 font-black text-lg rounded-2xl shadow-xl shadow-primary/20 transition-all active:scale-95 bg-primary hover:bg-primary/90 relative z-10" 
                    onClick={handleRenew} 
                    disabled={isProcessing}
                  >
                    {isProcessing ? <Loader2 className="animate-spin mr-2" /> : "Tiến Hành Thanh Toán"}
                  </Button>
                </div>
              </div>
            </Card>
          </div>
        </div>

        <div className="mt-16 flex justify-center">
          <Button variant="ghost" asChild className="text-slate-400 hover:text-primary gap-2 font-bold transition-all hover:bg-primary/5 rounded-xl px-6">
            <Link href="/">
              <Home className="w-4 h-4" /> Quay về trang chủ
            </Link>
          </Button>
        </div>
      </main>
    </div>
  );
}

export default function RenewDashboard() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><Loader2 className="animate-spin text-primary w-12 h-12" /></div>}>
      <RenewContent />
    </Suspense>
  );
}
