
"use client";

import { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { User, Lock, ChevronLeft, Wifi, MapPin, Loader2, Calendar, UserCircle, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useFirestore } from '@/firebase';
import { collectionGroup, getDocs, query, limit, doc, getDoc, setDoc, collection, serverTimestamp } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { createPayOSPaymentLink } from '@/actions/payos';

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
      const totalPrice = basePrice * parseInt(selectedMonths);
      
      // Dùng khoảng trắng để ngân hàng nào cũng chấp nhận
      const sitePrefix = siteName.toUpperCase().replace(/[^A-Z0-9]/g, '');
      const description = `${sitePrefix} ${username.trim()}`;

      // 1. Gửi yêu cầu tạo Checkout URL từ Server Action
      const payosResult = await createPayOSPaymentLink({
        adminId: selRouter.adminId,
        amount: totalPrice,
        description: description,
        returnUrl: `${window.location.origin}/payment/success?adminId=${selRouter.adminId}&username=${username.trim()}`,
        cancelUrl: `${window.location.origin}/payment/cancel?adminId=${selRouter.adminId}`
      });

      // 2. Tạo giao dịch tạm trong Firestore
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
        orderCode: payosResult.success ? payosResult.orderCode : null,
        createdAt: serverTimestamp(),
      });

      // 3. Chuyển hướng
      if (payosResult.success && payosResult.checkoutUrl) {
        window.location.href = payosResult.checkoutUrl;
      } else {
        // Nếu không có PayOS keys (Manual QR Fallback)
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
      }
    } catch (e: any) { 
      toast({ variant: "destructive", title: "Lỗi hệ thống", description: e.message });
      setIsLoading(false); 
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50">
      <Card className="w-full max-w-md bg-white rounded-[2rem] shadow-xl overflow-hidden">
        <CardHeader className="text-center pt-8"><CardTitle className="text-2xl font-bold">Đăng Ký Truy Cập</CardTitle><CardDescription>Tạo tài khoản tại <span className="text-primary font-bold">{siteName}</span></CardDescription></CardHeader>
        <CardContent>
          {isFetchingData ? <div className="flex justify-center p-10"><Loader2 className="animate-spin text-primary" /></div> : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="p-4 bg-slate-50 rounded-xl flex justify-between"><div><p className="text-[10px] font-bold text-muted-foreground uppercase">Gói cước</p><p className="font-bold">{plans.find(p => p.id === selectedPlanId)?.name}</p></div><Badge>{plans.find(p => p.id === selectedPlanId)?.price}đ</Badge></div>
              <div className="space-y-2"><Label className="text-xs font-bold uppercase">Địa điểm</Label><Select value={selectedRouterId} onValueChange={setSelectedRouterId}><SelectTrigger className="h-11"><SelectValue /></SelectTrigger><SelectContent>{routers.map(r => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}</SelectContent></Select></div>
              <div className="space-y-2"><Label className="text-xs font-bold uppercase">Họ và tên</Label><Input value={fullName} onChange={e => setFullName(e.target.value)} required className="h-11" /></div>
              <div className="space-y-2"><Label className="text-xs font-bold uppercase">Tên đăng nhập Wi-Fi</Label><Input value={username} onChange={e => setUsername(e.target.value)} required className="h-11" /></div>
              <div className="grid grid-cols-2 gap-3"><div className="space-y-1"><Label className="text-[10px]">Mật khẩu</Label><Input type="password" value={password} onChange={e => setPassword(e.target.value)} required /></div><div className="space-y-1"><Label className="text-[10px]">Xác nhận</Label><Input type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} required /></div></div>
              <Button type="submit" className="w-full h-14 font-bold text-lg rounded-xl shadow-lg shadow-primary/20 mt-4" disabled={isLoading}>{isLoading ? <Loader2 className="animate-spin" /> : "Thanh Toán Ngay"}</Button>
            </form>
          )}
        </CardContent>
        <CardFooter className="bg-slate-50 p-4 text-center"><p className="text-[10px] text-muted-foreground">Bằng cách tiếp tục, bạn đồng ý với các điều khoản sử dụng.</p></CardFooter>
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
