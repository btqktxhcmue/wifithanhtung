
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

        // Fetch Recent Users with Indexing - Optimized for performance
        try {
          const recentQuery = query(collectionGroup(db, 'hotspot_users'), orderBy('createdAt', 'desc'), limit(10));
          const recentSnapshot = await getDocs(recentQuery);
          setRecentUsers(recentSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
        } catch (e) {
          // Fallback if index is building or missing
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
    <div className="flex flex-col min-h-screen bg-[#FDFDFF] text-slate-900 selection:bg-primary/20 selection:text-primary">
      {/* Header */}
      <header className="fixed top-0 w-full z-50 bg-white/80 backdrop-blur-xl border-b border-slate-100 transition-all">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-primary rounded-xl shadow-lg shadow-primary/20">
              <Wifi className="w-6 h-6 text-white" />
            </div>
            <span className="text-xl font-bold tracking-tight font-headline text-slate-800">{siteName}</span>
          </div>
          <nav className="hidden lg:flex items-center gap-8 text-sm font-semibold">
            <Link href="#plans" className="text-slate-500 hover:text-primary transition-all">Gói Cước</Link>
            <Link href="#renewal" className="text-slate-500 hover:text-primary transition-all">Gia Hạn</Link>
            <Link href="#recent" className="text-slate-500 hover:text-primary transition-all">Hoạt Động</Link>
          </nav>
          <div className="flex items-center gap-4">
            <Button variant="ghost" asChild className="font-semibold text-slate-500 hover:bg-slate-50">
              <Link href="/admin/login">Admin</Link>
            </Button>
            <Button className="rounded-xl font-bold shadow-lg shadow-primary/20" asChild>
              <Link href="#plans">Bắt Đầu</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-grow pt-20">
        {/* Hero Section */}
        <section className="relative overflow-hidden pt-12 pb-20 lg:pt-28 lg:pb-36">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-stretch">
              <div className="relative group">
                <div className="absolute -inset-1 bg-gradient-to-r from-primary/20 to-blue-400/20 rounded-[2.5rem] blur-xl group-hover:blur-2xl transition-all duration-500" />
                <div className="relative bg-white p-10 lg:p-16 rounded-[2.5rem] shadow-xl border border-slate-100 flex flex-col justify-center h-full space-y-8 animate-in fade-in slide-in-from-left duration-700 text-center">
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary/10 text-primary font-bold text-xs uppercase tracking-wider w-fit mx-auto">
                    <Activity className="w-3 h-3" /> Wi-Fi Thế Hệ Mới
                  </div>
                  <div className="space-y-6">
                    <h1 className="text-4xl lg:text-5xl font-extrabold text-slate-900 leading-[1.2] font-headline">
                      Kết Nối <span className="text-primary">Tốc Độ Cao</span><br />
                      Chỉ Với Một Lần Quét
                    </h1>
                    <p className="text-lg text-slate-500 leading-relaxed max-w-xl mx-auto">
                      Dịch vụ Wi-Fi Hotspot tự động, ổn định và bảo mật. Đăng ký nhanh chóng qua VietQR để tận hưởng internet không giới hạn.
                    </p>
                  </div>
                </div>
              </div>

              <div className="relative animate-in fade-in zoom-in duration-1000 flex flex-col h-full">
                <div className="relative z-10 rounded-[2.5rem] overflow-hidden shadow-2xl border-4 border-white bg-white h-full min-h-[400px]">
                  <Image 
                    src={heroImage.imageUrl} 
                    alt={heroImage.description} 
                    fill
                    className="object-cover"
                    data-ai-hint={heroImage.imageHint}
                  />
                  <div className="absolute bottom-6 left-6 right-6 z-20 bg-white/70 backdrop-blur-xl p-4 rounded-3xl border border-white/50 shadow-lg">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-emerald-500 rounded-xl">
                          <Zap className="w-4 h-4 text-white" />
                        </div>
                        <div>
                          <p className="text-[10px] font-bold text-slate-500 uppercase">Live Speed</p>
                          <p className="text-base font-black text-slate-800">100 Mbps+</p>
                        </div>
                      </div>
                      <div className="h-8 w-px bg-slate-200" />
                      <div className="text-right">
                        <p className="text-[10px] font-bold text-slate-500 uppercase">Uptime</p>
                        <p className="text-base font-black text-emerald-600">99.9%</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Plans Section */}
        <section id="plans" className="py-24 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center space-y-4 mb-16">
              <h2 className="text-3xl lg:text-4xl font-bold text-slate-900 font-headline">Gói Cước Truy Cập</h2>
              <p className="text-slate-500 max-w-2xl mx-auto text-base">
                Lựa chọn gói cước phù hợp với nhu cầu của bạn. Thanh toán và nhận tài khoản ngay lập tức.
              </p>
            </div>

            {isLoadingPlans ? (
              <div className="flex justify-center p-20"><Loader2 className="animate-spin text-primary w-8 h-8" /></div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                {plans.map((plan) => (
                  <Card key={plan.id} className={`group relative flex flex-col border-slate-100 bg-white transition-all duration-500 hover:shadow-2xl hover:border-primary/20 rounded-[2rem] overflow-hidden ${plan.popular ? 'ring-2 ring-primary ring-offset-4' : 'shadow-sm'}`}>
                    {plan.popular && (
                      <div className="absolute top-4 right-4 z-10">
                        <Badge className="bg-primary hover:bg-primary text-white font-bold py-1 px-3 rounded-full">PHỔ BIẾN</Badge>
                      </div>
                    )}
                    <CardHeader className="pt-10 pb-6 text-center">
                      <CardTitle className="text-xl font-bold text-slate-800">{plan.name}</CardTitle>
                      <CardDescription className="text-slate-400 text-sm">{plan.description || "Internet tốc độ cao."}</CardDescription>
                    </CardHeader>
                    <CardContent className="flex-grow space-y-6 px-8">
                      <div className="flex items-baseline justify-center gap-1">
                        <span className="text-4xl font-black text-slate-900">{plan.price}</span>
                        <span className="text-slate-400 font-bold text-sm">VNĐ</span>
                      </div>
                      <div className="h-px bg-slate-50 w-full" />
                      <ul className="space-y-4">
                        <li className="flex items-center gap-3 text-slate-600 font-medium">
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                          <span className="text-sm">Tốc độ: <strong>{plan.speed}</strong></span>
                        </li>
                        <li className="flex items-center gap-3 text-slate-600 font-medium">
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                          <span className="text-sm">Thời hạn: <strong>{plan.duration}</strong></span>
                        </li>
                        <li className="flex items-center gap-3 text-slate-600 font-medium">
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                          <span className="text-sm">Số thiết bị: <strong>{plan.devices || '1'}</strong></span>
                        </li>
                      </ul>
                    </CardContent>
                    <CardFooter className="p-8">
                      <Button variant={plan.popular ? 'default' : 'outline'} className="w-full h-12 rounded-xl font-bold shadow-sm" asChild>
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
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-16 items-stretch">
              {/* Info Card with Glow Effect */}
              <div className="relative group order-2 lg:order-1">
                <div className="absolute -inset-1 bg-gradient-to-r from-blue-400/20 to-primary/20 rounded-[2.5rem] blur-xl group-hover:blur-2xl transition-all duration-500" />
                <div className="relative bg-white p-10 lg:p-16 rounded-[2.5rem] shadow-xl border border-slate-100 flex flex-col justify-center h-full space-y-8 text-center">
                  <div className="space-y-6">
                    <h2 className="text-3xl lg:text-5xl font-bold text-slate-900 font-headline leading-tight">
                      Gia Hạn<br /><span className="text-primary">Tài Khoản Wi-Fi</span>
                    </h2>
                    <p className="text-base lg:text-lg text-slate-500 leading-relaxed max-w-lg mx-auto">
                      Bạn đã có tài khoản Wi-Fi? Hãy đăng nhập để kiểm tra thời gian sử dụng và mua thêm gói cước gia hạn. Hệ thống tự động cộng dồn thời gian cho bạn.
                    </p>
                  </div>
                  <div className="flex items-center gap-12 justify-center">
                    <div className="text-center">
                      <p className="text-3xl font-bold text-slate-900">10k+</p>
                      <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">Users</p>
                    </div>
                    <div className="w-px h-12 bg-slate-100" />
                    <div className="text-center">
                      <p className="text-3xl font-bold text-slate-900">24/7</p>
                      <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">Uptime</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Login Form Container */}
              <div className="order-1 lg:order-2 flex flex-col h-full">
                <Card className="border-none shadow-2xl rounded-[2.5rem] bg-white p-2 h-full">
                  <div className="bg-primary p-8 rounded-[2rem] text-center mb-6">
                    <LogIn className="w-8 h-8 text-white mx-auto mb-3" />
                    <h3 className="text-xl font-bold text-white">Tra Cứu & Gia Hạn</h3>
                    <p className="text-white/70 text-sm">Nhập thông tin tài khoản Wi-Fi</p>
                  </div>
                  <CardContent className="px-6 pb-8">
                    <form onSubmit={handleRenewalLogin} className="space-y-4">
                      <div className="space-y-2">
                        <Label htmlFor="login-user" className="text-xs font-bold text-slate-500 ml-1 uppercase">Tên tài khoản</Label>
                        <div className="relative">
                          <User className="absolute left-4 top-3.5 w-4 h-4 text-slate-400" />
                          <Input 
                            id="login-user" 
                            placeholder="Ví dụ: khach_01" 
                            className="pl-12 h-12 rounded-xl bg-slate-50 border-transparent focus:bg-white focus:border-primary/20 transition-all" 
                            value={loginUsername}
                            onChange={(e) => setLoginUsername(e.target.value)}
                            required
                          />
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="login-pass" className="text-xs font-bold text-slate-500 ml-1 uppercase">Mật khẩu</Label>
                        <div className="relative">
                          <Lock className="absolute left-4 top-3.5 w-4 h-4 text-slate-400" />
                          <Input 
                            id="login-pass" 
                            type="password" 
                            placeholder="••••••" 
                            className="pl-12 h-12 rounded-xl bg-slate-50 border-transparent focus:bg-white focus:border-primary/20 transition-all" 
                            value={loginPassword}
                            onChange={(e) => setLoginPassword(e.target.value)}
                            required
                          />
                        </div>
                      </div>
                      <Button type="submit" className="w-full h-12 rounded-xl font-bold shadow-lg shadow-primary/20 mt-4" disabled={isLoggingIn}>
                        {isLoggingIn ? <Loader2 className="animate-spin mr-2 h-5 w-5" /> : "Vào Trang Gia Hạn"}
                      </Button>
                    </form>
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        </section>

        {/* Recent Activity Section */}
        <section id="recent" className="py-24 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center space-y-4 mb-16">
              <h2 className="text-3xl font-bold text-slate-900 font-headline">Hoạt Động Kích Hoạt</h2>
              <p className="text-slate-500 max-w-xl mx-auto text-sm">
                Danh sách các tài khoản vừa được hệ thống kích hoạt thành công.
              </p>
            </div>

            <div className="max-w-5xl mx-auto">
              {isLoadingRecent ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="h-20 bg-slate-50 animate-pulse rounded-2xl" />
                  ))}
                </div>
              ) : recentUsers.length === 0 ? (
                <div className="text-center py-20 text-slate-400 border border-dashed border-slate-200 rounded-[2rem]">
                  Chưa có hoạt động gần đây.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {recentUsers.map((u, idx) => (
                    <div key={idx} className="flex items-center justify-between p-5 rounded-2xl bg-white border border-slate-100 shadow-sm hover:shadow-md transition-all">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-emerald-50 rounded-xl flex items-center justify-center text-emerald-600">
                          <UserCheck className="w-6 h-6" />
                        </div>
                        <div>
                          <p className="font-bold text-slate-800">{(u.username || '').substring(0, 4)}***</p>
                          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter">{u.planName}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <Badge variant="outline" className="bg-emerald-50 text-emerald-600 border-none text-[9px] font-bold">
                          KÍCH HOẠT
                        </Badge>
                        <p className="text-[9px] font-bold text-slate-400 mt-1 flex items-center justify-end gap-1 uppercase">
                          <Clock className="w-3 h-3" /> 
                          {u.createdAt?.toDate ? formatDistanceToNow(u.createdAt.toDate(), { addSuffix: true, locale: vi }) : 'Vừa xong'}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-slate-900 text-white py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row justify-between items-center gap-8 border-b border-white/5 pb-12 mb-12">
            <div className="flex items-center gap-3">
              <Wifi className="w-8 h-8 text-primary" />
              <span className="text-2xl font-bold tracking-tight font-headline">{siteName}</span>
            </div>
            <div className="flex gap-8 text-xs font-bold uppercase tracking-widest text-slate-400">
              <Link href="#" className="hover:text-white transition-colors">Điều khoản</Link>
              <Link href="#" className="hover:text-white transition-colors">Bảo mật</Link>
              <Link href="#" className="hover:text-white transition-colors">Hỗ trợ</Link>
            </div>
          </div>
          <div className="flex flex-col md:flex-row justify-between items-center gap-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest text-center">
            <p>© {new Date().getFullYear()} {siteName}. Power by MikroTik RouterOS v7.</p>
            <p>Designed for professional connectivity.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
