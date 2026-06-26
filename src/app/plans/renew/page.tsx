
"use client";

import { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ChevronLeft, Wifi, Calendar, User, Zap, ShieldCheck, Loader2, ArrowRight, Clock, MapPin, Home } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useFirestore } from '@/firebase';
import { doc, getDoc, collectionGroup, getDocs } from 'firebase/firestore';
import { format } from 'date-fns';
import { vi } from 'date-fns/locale';

function RenewContent() {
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

        const planSnapshot = await getDocs(collectionGroup(db, 'plans'));
        const planList = planSnapshot.docs.filter(d => d.ref.path.includes(`admins/${adminId}`)).map(doc => ({ id: doc.id, ...doc.data() }));
        setPlans(planList);
        
        if (userSnap.exists() && planList.length > 0) {
          const matchedPlan = planList.find(p => p.name === userSnap.data().planName);
          setSelectedPlanId(matchedPlan ? matchedPlan.id : planList[0].id);
        }

        const routerSnapshot = await getDocs(collectionGroup(db, 'routers'));
        const routerList = routerSnapshot.docs.filter(d => d.ref.path.includes(`admins/${adminId}`)).map(doc => ({ id: doc.id, ...doc.data() }));
        setRouters(routerList);
        if (routerList.length > 0) setSelectedRouterId(routerList[0].id);
      } catch (e) {} finally { setIsLoading(false); }
    }
    fetchData();
  }, [db, adminId, userId]);

  const handleRenew = () => {
    const plan = plans.find(p => p.id === selectedPlanId);
    if (!plan || !selectedRouterId || !user) return;
    setIsProcessing(true);
    const totalPrice = (parseInt(plan.price.toString().replace(/\D/g, '')) || 0) * parseInt(selectedMonths);
    const queryParams = new URLSearchParams({
      planId: plan.id, planName: plan.name, amount: totalPrice.toString(), months: selectedMonths,
      username: user.username, fullName: user.fullName || '', password: user.password,
      adminId: adminId!, routerId: selectedRouterId, isRenewal: 'true', userId: userId!
    }).toString();
    router.push(`/payment?${queryParams}`);
  };

  if (isLoading) return <div className="min-h-screen flex items-center justify-center"><Loader2 className="animate-spin text-primary w-12 h-12" /></div>;
  if (!user) return <div className="min-h-screen flex items-center justify-center p-4"><Card className="max-w-md w-full text-center"><CardHeader><CardTitle>Không tìm thấy tài khoản</CardTitle></CardHeader><CardFooter><Button variant="outline" className="w-full" asChild><Link href="/">Quay lại</Link></Button></CardFooter></Card></div>;

  const isExpired = user.expiredAt?.toDate ? user.expiredAt.toDate() < new Date() : true;

  return (
    <div className="min-h-screen bg-slate-50 pb-24">
      <header className="h-16 bg-white border-b flex items-center justify-center px-4 sticky top-0 z-50"><div className="font-bold flex items-center gap-2"><Wifi className="w-5 h-5 text-primary" />{siteName}</div></header>
      <main className="container mx-auto px-4 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-1 space-y-6">
            <Card className="rounded-3xl overflow-hidden shadow-sm">
              <div className="bg-gradient-to-r from-primary to-blue-600 h-24" />
              <CardHeader className="pt-10 text-center lg:text-left"><CardTitle className="text-xl font-black">{user.fullName || user.username}</CardTitle><CardDescription>ID: {user.username}</CardDescription></CardHeader>
              <CardContent className="space-y-3">
                <div className="flex justify-between p-3 bg-slate-50 rounded-xl"><span>Trạng thái</span><Badge className={isExpired ? 'bg-red-500' : 'bg-emerald-500'}>{isExpired ? 'Hết hạn' : 'Hoạt động'}</Badge></div>
                <div className="flex justify-between p-3 bg-slate-50 rounded-xl"><span>Hết hạn</span><span className="font-bold">{user.expiredAt?.toDate ? format(user.expiredAt.toDate(), 'dd/MM/yyyy', { locale: vi }) : 'N/A'}</span></div>
              </CardContent>
            </Card>
          </div>
          <div className="lg:col-span-2">
            <Card className="rounded-3xl shadow-xl p-6 space-y-6">
              <h2 className="text-xl font-bold flex items-center gap-2"><Zap className="text-primary" /> Mua thêm thời gian</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2"><Label>Chọn gói cước</Label><Select value={selectedPlanId} onValueChange={setSelectedPlanId}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{plans.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent></Select></div>
                <div className="space-y-2"><Label>Thời gian</Label><Select value={selectedMonths} onValueChange={setSelectedMonths}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="1">1 Tháng</SelectItem><SelectItem value="3">3 Tháng</SelectItem><SelectItem value="6">6 Tháng</SelectItem><SelectItem value="12">12 Tháng</SelectItem></SelectContent></Select></div>
              </div>
              <div className="p-6 bg-slate-900 rounded-3xl text-white flex flex-col md:flex-row justify-between items-center gap-4">
                <div><p className="text-xs text-slate-400 font-bold">TỔNG THANH TOÁN</p><p className="text-3xl font-black">{(parseInt(plans.find(p => p.id === selectedPlanId)?.price.toString().replace(/\D/g, '') || '0') * parseInt(selectedMonths)).toLocaleString()}đ</p></div>
                <Button size="lg" className="h-14 px-10 font-bold rounded-xl" onClick={handleRenew} disabled={isProcessing}>{isProcessing ? <Loader2 className="animate-spin" /> : "Gia Hạn Ngay"}</Button>
              </div>
            </Card>
          </div>
        </div>

        <div className="mt-12 flex justify-center">
          <Button variant="ghost" asChild className="text-slate-500 hover:text-primary gap-2">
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
