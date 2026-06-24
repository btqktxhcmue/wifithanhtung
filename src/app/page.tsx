
"use client";

import { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Wifi, ShieldCheck, Zap, Globe, ArrowRight, CheckCircle2, Loader2, LogIn, User, Lock, Activity, UserCheck, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PlaceHolderImages } from '@/app/lib/placeholder-images';
import { useFirestore } from '@/firebase';
import { collectionGroup, getDocs, query, limit, where, orderBy } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { useRouter } from 'next/navigation';
import { formatDistanceToNow } from 'date-fns';
import { vi } from 'date-fns/locale';

export default function LandingPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { db } = useFirestore();
  const [plans, setPlans] = useState<any[]>([]);
  const [recentUsers, setRecentUsers] = useState<any[]>([]);
  const [isLoadingPlans, setIsLoadingPlans] = useState(true);
  const [isLoadingRecent, setIsLoadingRecent] = useState(true);
  const [siteName, setSiteName] = useState('Hotspot Manager');

  // Login for Renewal state
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  useEffect(() => {
    async function fetchData() {
      if (!db) return;
      try {
        // Fetch Plans
        const plansQuery = collectionGroup(db, 'plans');
        const querySnapshot = await getDocs(plansQuery);
        const planList = querySnapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));
        setPlans(planList);

        // Fetch Recent Users
        try {
          const recentQuery = query(collectionGroup(db, 'hotspot_users'), orderBy('createdAt', 'desc'), limit(10));
          const recentSnapshot = await getDocs(recentQuery);
          setRecentUsers(recentSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
        } catch (e) {
          const fallbackQuery = query(collectionGroup(db, 'hotspot_users'), limit(50));
          const fallbackSnapshot = await getDocs(fallbackQuery);
          const sorted = fallbackSnapshot.docs
            .map(doc => ({ id: doc.id, ...doc.data() }))
            .sort((a: any, b: any) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0))
            .slice(0, 10);
          setRecentUsers(sorted);
        }

        // Fetch System Settings
        const systemQuery = query(collectionGroup(db, 'settings'), limit(10));
        const systemSnapshot = await getDocs(systemQuery);
        const systemDoc = systemSnapshot.docs.find(d => d.id === 'system');
        if (systemDoc) {
          setSiteName(systemDoc.data().siteName || 'Hotspot Manager');
        }
      } catch (error: any) {
        console.error("Error fetching landing page data:", error);
      } finally {
        setIsLoadingPlans(false);
        setIsLoadingRecent(false);
      }
    }
    fetchData();
  }, [db]);

  const handleRenewalLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db) return;
    
    setIsLoggingIn(true);
    try {
      const usersQuery = query(
        collectionGroup(db, 'hotspot_users'),
        where('username', '==', loginUsername),
        where('password', '==', loginPassword),
        limit(1)
      );
      
      const snapshot = await getDocs(usersQuery);
      if (snapshot.empty) {
        toast({
          variant: "destructive",
          title: "Đăng nhập thất bại",
          description: "Tên tài khoản hoặc mật khẩu không đúng."
        });
      } else {
        const pathParts = snapshot.docs[0].ref.path.split('/');
        const adminId = pathParts[1];
        
        toast({ title: "Thành công", description: "Đang chuyển đến trang cá nhân..." });
        router.push(`/plans/renew?username=${loginUsername}&adminId=${adminId}&userId=${snapshot.docs[0].id}`);
      }
    } catch (error: any) {
      toast({ variant: "destructive", title: "Lỗi", description: "Vui lòng kiểm tra lại thông tin đăng nhập." });
    } finally {
      setIsLoggingIn(false);
    }
  };

  const images = Array.isArray(PlaceHolderImages) ? PlaceHolderImages : [];
  const heroImage = images.find(img => img.id === 'hero-wifi') || {
    imageUrl: 'https://picsum.photos/seed/wifi/1200/800',
    description: 'Hotspot Connection',
    imageHint: 'wifi router'
  };

  return (
    <div className="flex flex-col min-h-screen bg-[#FDFDFF] text-slate-900">
      {/* Header */}
      <header className="fixed top-0 w-full z-50 bg-white/80 backdrop-blur-xl border-b border-slate-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-primary rounded-xl shadow-lg shadow-primary/20">
              <Wifi className="w-6 h-6 text-white" />
            </div>
            <span className="text-xl font-bold font-headline text-slate-800">{siteName}</span>
          </div>
          <nav className="hidden lg:flex items-center gap-8 text-sm font-semibold">
            <Link href="#plans" className="text-slate-500 hover:text-primary transition-all">Gói Cước</Link>
            <Link href="#renewal" className="text-slate-500 hover:text-primary transition-all">Gia Hạn</Link>
            <Link href="#recent" className="text-slate-500 hover:text-primary transition-all">Hoạt Động</Link>
          </nav>
          <div className="flex items-center gap-4">
            <Button variant="ghost" asChild className="font-semibold text-slate-500">
              <Link href="/admin/login">Admin</Link>
            </Button>
            <Button className="rounded-xl font-bold shadow-lg" asChild>
              <Link href="#plans">Bắt Đầu</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-grow pt-20">
        {/* Hero Section */}
        <section className="relative py-20 lg:py-28">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-stretch">
              <div className="relative group flex items-center justify-center">
                <div className="absolute -inset-1 bg-gradient-to-r from-primary/30 to-indigo-400/30 rounded-[2.5rem] blur-2xl opacity-70" />
                <Card className="relative bg-white/90 backdrop-blur p-12 rounded-[2.5rem] border-none shadow-2xl flex flex-col justify-center items-center w-full h-full text-center space-y-8">
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary/10 text-primary font-bold text-xs uppercase tracking-wider">
                    <Activity className="w-3 h-3" /> Wi-Fi Thế Hệ Mới
                  </div>
                  <div className="space-y-6">
                    <h1 className="text-4xl lg:text-5xl font-black text-slate-900 leading-tight font-headline">
                      Kết Nối <span className="text-primary">Tốc Độ Cao</span><br />
                      Chỉ Với Một Lần Quét
                    </h1>
                    <p className="text-lg text-slate-500 leading-relaxed max-w-lg">
                      Dịch vụ Wi-Fi Hotspot tự động, ổn định và bảo mật. Đăng ký nhanh chóng qua VietQR để tận hưởng internet không giới hạn.
                    </p>
                  </div>
                </Card>
              </div>

              <div className="relative rounded-[2.5rem] overflow-hidden shadow-2xl border-4 border-white bg-white min-h-[400px]">
                <Image 
                  src={heroImage.imageUrl} 
                  alt={heroImage.description} 
                  fill
                  className="object-cover"
                  data-ai-hint={heroImage.imageHint}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Plans Section */}
        <section id="plans" className="py-24 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center space-y-4 mb-16">
              <h2 className="text-3xl lg:text-4xl font-bold text-slate-900 font-headline">Gói Cước Truy Cập</h2>
              <p className="text-slate-500 max-w-2xl mx-auto">Lựa chọn gói cước phù hợp. Thanh toán và nhận tài khoản ngay lập tức.</p>
            </div>

            {isLoadingPlans ? (
              <div className="flex justify-center p-20"><Loader2 className="animate-spin text-primary w-8 h-8" /></div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                {plans.map((plan) => (
                  <Card key={plan.id} className={`flex flex-col border-slate-100 bg-white hover:shadow-2xl transition-all duration-500 rounded-[2rem] overflow-hidden ${plan.popular ? 'ring-2 ring-primary ring-offset-4' : 'shadow-sm'}`}>
                    {plan.popular && (
                      <div className="absolute top-4 right-4 z-10">
                        <Badge className="bg-primary text-white font-bold px-3 py-1">PHỔ BIẾN</Badge>
                      </div>
                    )}
                    <CardHeader className="pt-10 pb-6 text-center">
                      <CardTitle className="text-xl font-bold">{plan.name}</CardTitle>
                      <CardDescription>{plan.description || "Internet tốc độ cao."}</CardDescription>
                    </CardHeader>
                    <CardContent className="flex-grow space-y-6 px-8 text-center">
                      <div className="flex items-baseline justify-center gap-1">
                        <span className="text-4xl font-black text-slate-900">{plan.price}</span>
                        <span className="text-slate-400 font-bold text-sm">VNĐ</span>
                      </div>
                      <ul className="space-y-4 text-left">
                        <li className="flex items-center gap-3 text-slate-600 font-medium">
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" /> <span>Tốc độ: <strong>{plan.speed}</strong></span>
                        </li>
                        <li className="flex items-center gap-3 text-slate-600 font-medium">
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" /> <span>Thời hạn: <strong>{plan.duration}</strong></span>
                        </li>
                      </ul>
                    </CardContent>
                    <CardFooter className="p-8">
                      <Button variant={plan.popular ? 'default' : 'outline'} className="w-full h-12 rounded-xl font-bold" asChild>
                        <Link href={`/plans/signup?planId=${plan.id}`}>Mua Ngay</Link>
                      </Button>
                    </CardFooter>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Renewal Section */}
        <section id="renewal" className="py-24 bg-slate-50">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-stretch">
              <div className="relative group flex items-center justify-center">
                <div className="absolute -inset-1 bg-gradient-to-r from-indigo-400/30 to-primary/30 rounded-[2.5rem] blur-2xl opacity-70" />
                <Card className="relative bg-white/90 backdrop-blur p-12 rounded-[2.5rem] border-none shadow-2xl flex flex-col justify-center items-center w-full h-full text-center space-y-8">
                  <h2 className="text-3xl lg:text-5xl font-bold text-slate-900 font-headline">Gia Hạn <span className="text-primary">Tài Khoản</span></h2>
                  <p className="text-lg text-slate-500 leading-relaxed max-w-md">
                    Bạn đã có tài khoản Wi-Fi? Hãy đăng nhập để kiểm tra thời gian sử dụng và mua thêm gói cước gia hạn. Hệ thống tự động cộng dồn thời gian cho bạn.
                  </p>
                  <div className="flex gap-12 justify-center pt-4">
                    <div className="text-center"><p className="text-3xl font-bold">10k+</p><p className="text-xs text-slate-400 font-bold uppercase">Users</p></div>
                    <div className="text-center"><p className="text-3xl font-bold">24/7</p><p className="text-xs text-slate-400 font-bold uppercase">Uptime</p></div>
                  </div>
                </Card>
              </div>

              <Card className="rounded-[2.5rem] bg-white p-8 shadow-2xl flex flex-col justify-center">
                <div className="bg-primary p-8 rounded-[2rem] text-center mb-8">
                  <LogIn className="w-8 h-8 text-white mx-auto mb-3" />
                  <h3 className="text-xl font-bold text-white">Tra Cứu & Gia Hạn</h3>
                </div>
                <form onSubmit={handleRenewalLogin} className="space-y-6">
                  <div className="space-y-2">
                    <Label className="text-xs font-bold uppercase text-slate-400">Tên tài khoản</Label>
                    <Input placeholder="Username" className="h-12 rounded-xl" value={loginUsername} onChange={(e) => setLoginUsername(e.target.value)} required />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs font-bold uppercase text-slate-400">Mật khẩu</Label>
                    <Input type="password" placeholder="Password" className="h-12 rounded-xl" value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} required />
                  </div>
                  <Button type="submit" className="w-full h-12 rounded-xl font-bold" disabled={isLoggingIn}>
                    {isLoggingIn ? <Loader2 className="animate-spin" /> : "Vào Trang Gia Hạn"}
                  </Button>
                </form>
              </Card>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-slate-900 text-white py-12 text-center">
        <p>© {new Date().getFullYear()} {siteName}. Powered by MikroTik.</p>
      </footer>
    </div>
  );
}
