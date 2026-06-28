
"use client";

import { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { Wifi, Zap, Activity, Loader2, LogIn, Clock, CheckCircle2, Users, Smartphone, Phone, MessageCircle, Facebook, Home, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useFirestore } from '@/firebase';
import { collectionGroup, getDocs, query, limit, where, orderBy, onSnapshot } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';

export default function LandingPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { db } = useFirestore();
  const [plans, setPlans] = useState<any[]>([]);
  const [recentUsers, setRecentUsers] = useState<any[]>([]);
  const [isLoadingPlans, setIsLoadingPlans] = useState(true);
  const [isLoadingRecent, setIsLoadingRecent] = useState(true);
  const [siteName, setSiteName] = useState('Hotspot Manager');
  const [systemConfig, setSystemConfig] = useState<any>(null);
  const [isMounted, setIsMounted] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  // Login for Renewal state
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll);

    async function fetchData() {
      if (!db) return;
      try {
        const plansQuery = collectionGroup(db, 'plans');
        const querySnapshot = await getDocs(plansQuery);
        const plansData = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setPlans(plansData);
        setIsLoadingPlans(false);

        const systemQuery = query(collectionGroup(db, 'settings'), limit(10));
        const systemSnapshot = await getDocs(systemQuery);
        const systemDoc = systemSnapshot.docs.find(d => d.id === 'system');
        if (systemDoc) {
          const data = systemDoc.data();
          setSystemConfig(data);
          setSiteName(data.siteName || 'Hotspot Manager');
        }
      } catch (error) {
        console.error("Error fetching data:", error);
        setIsLoadingPlans(false);
      }
    }
    fetchData();

    if (db) {
      const recentUsersQuery = query(
        collectionGroup(db, 'hotspot_users'),
        where('status', '==', 'active'),
        orderBy('createdAt', 'desc'),
        limit(20)
      );
      
      const unsub = onSnapshot(recentUsersQuery, 
        (snapshot) => {
          setRecentUsers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
          setIsLoadingRecent(false);
        }
      );
      return () => {
        unsub();
        window.removeEventListener('scroll', handleScroll);
      };
    }

    return () => window.removeEventListener('scroll', handleScroll);
  }, [db]);

  const handleRenewalLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db) return;
    
    setIsLoggingIn(true);
    try {
      const usersQuery = query(
        collectionGroup(db, 'hotspot_users'),
        where('username', '==', loginUsername),
        limit(1)
      );
      
      const snapshot = await getDocs(usersQuery);
      
      if (snapshot.empty) {
        toast({ variant: "destructive", title: "Thất bại", description: "Tài khoản không tồn tại." });
        setIsLoggingIn(false);
        return;
      }

      const userDoc = snapshot.docs[0];
      if (userDoc.data().password !== loginPassword) {
        toast({ variant: "destructive", title: "Thất bại", description: "Mật khẩu không chính xác." });
        setIsLoggingIn(false);
        return;
      }

      const adminId = userDoc.ref.path.split('/')[1];
      router.push(`/plans/renew?username=${loginUsername}&adminId=${adminId}&userId=${userDoc.id}`);
      
    } catch (error: any) {
      toast({ variant: "destructive", title: "Lỗi hệ thống", description: "Không thể xác thực." });
    } finally {
      setIsLoggingIn(false);
    }
  };

  const getPlanStyles = (colorName: string) => {
    switch (colorName) {
      case 'emerald': return { border: 'border-emerald-100 hover:border-emerald-300', ring: 'ring-emerald-500', badge: 'bg-emerald-500 text-white', text: 'text-emerald-600', button: 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-500/20', icon: 'text-emerald-500', bg: 'bg-emerald-50/50' };
      case 'orange': return { border: 'border-orange-100 hover:border-orange-300', ring: 'ring-orange-500', badge: 'bg-orange-500 text-white', text: 'text-orange-600', button: 'bg-orange-600 hover:bg-orange-700 shadow-orange-500/20', icon: 'text-orange-500', bg: 'bg-orange-50/50' };
      case 'purple': return { border: 'border-purple-100 hover:border-purple-300', ring: 'ring-purple-500', badge: 'bg-purple-500 text-white', text: 'text-purple-600', button: 'bg-purple-600 hover:bg-purple-700 shadow-purple-500/20', icon: 'text-purple-500', bg: 'bg-purple-50/50' };
      case 'rose': return { border: 'border-rose-100 hover:border-rose-300', ring: 'ring-rose-500', badge: 'bg-rose-500 text-white', text: 'text-rose-600', button: 'bg-rose-600 hover:bg-rose-700 shadow-rose-500/20', icon: 'text-rose-500', bg: 'bg-rose-50/50' };
      case 'slate': return { border: 'border-slate-200 hover:border-slate-400', ring: 'ring-slate-700', badge: 'bg-slate-700 text-white', text: 'text-slate-800', button: 'bg-slate-700 hover:bg-slate-800 shadow-slate-500/20', icon: 'text-slate-700', bg: 'bg-slate-50' };
      default: return { border: 'border-blue-100 hover:border-blue-300', ring: 'ring-primary', badge: 'bg-primary text-white', text: 'text-primary', button: 'bg-primary hover:bg-primary/90 shadow-primary/20', icon: 'text-primary', bg: 'bg-blue-50/50' };
    }
  };

  const cloudPattern = `url("data:image/svg+xml,%3Csvg width='800' height='800' viewBox='0 0 800 800' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' stroke='%23ffffff' stroke-opacity='0.15' stroke-width='1.5'%3E%3Cpath d='M-100 100 Q 100 50 200 150 T 400 100 T 600 200 T 900 150' /%3E%3Cpath d='M-100 200 Q 150 150 250 250 T 450 200 T 650 300 T 950 250' /%3E%3Cpath d='M-100 300 Q 100 250 200 350 T 400 300 T 600 400 T 900 350' /%3E%3Cpath d='M-100 400 Q 150 350 250 450 T 450 400 T 650 500 T 950 450' /%3E%3Cpath d='M-100 500 Q 100 450 200 550 T 400 500 T 600 600 T 900 550' /%3E%3Cpath d='M-100 600 Q 150 550 250 650 T 450 600 T 650 700 T 950 650' /%3E%3Cpath d='M-100 700 Q 100 650 200 750 T 400 700 T 600 800 T 900 750' /%3E%3C/g%3E%3C/svg%3E")`;
  const themeBgColor = "bg-[#3B82F6]"; 

  return (
    <div className="flex flex-col min-h-screen bg-white text-slate-900">
      {/* Header đã tối ưu: Trắng trên mobile, Linh hoạt trên desktop */}
      <header 
        className={cn(
          "fixed top-0 w-full z-50 transition-all duration-500",
          "bg-white shadow-sm py-3 sm:shadow-none sm:py-6 sm:bg-transparent",
          isScrolled && "sm:bg-[#3B82F6] sm:shadow-xl sm:py-3"
        )}
        style={{
          backgroundImage: (isScrolled && isMounted && typeof window !== 'undefined' && window.innerWidth >= 640) ? cloudPattern : 'none',
          backgroundSize: '800px 800px'
        }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={cn(
              "p-2 rounded-xl border shadow-lg backdrop-blur-md transition-colors",
              "bg-primary/10 border-primary/20 sm:bg-white/20 sm:border-white/20"
            )}>
              <Wifi className="w-6 h-6 text-primary sm:text-white" />
            </div>
            <span className="text-xl font-black font-headline uppercase tracking-tight text-slate-900 sm:text-white">
              {siteName}
            </span>
          </div>
          <div className="flex items-center gap-4">
            <Link 
              href="/admin/login" 
              className={cn(
                "text-[10px] font-black uppercase tracking-widest px-6 py-2.5 rounded-full transition-all border",
                "bg-slate-100 text-slate-600 border-slate-200 hover:bg-primary hover:text-white",
                "sm:bg-white/10 sm:text-white sm:border-white/20 sm:hover:bg-white sm:hover:text-primary"
              )}
            >
              Quản trị
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-grow pt-[64px] sm:pt-0">
        {/* Ẩn Hero Section trên Mobile */}
        <section className={cn("hidden sm:flex relative h-[250px] lg:h-[300px] items-center justify-center overflow-hidden", themeBgColor)}>
          <div className="absolute inset-0 opacity-100" style={{ backgroundImage: cloudPattern, backgroundSize: '800px 800px' }} />
          <div className="max-w-7xl mx-auto px-4 text-center relative z-10 animate-in fade-in slide-in-from-bottom-4 duration-1000 mt-12 sm:mt-16">
            <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black text-white leading-tight tracking-tighter mb-3">
              {systemConfig?.heroHeadline || "Kết Nối Tốc Độ Cao"}
            </h1>
            <p className="text-xs sm:text-lg text-white/80 max-w-2xl mx-auto font-medium line-clamp-2">
              {systemConfig?.welcomeMessage || "Dịch vụ Wi-Fi ổn định qua hệ thống MikroTik."}
            </p>
          </div>
        </section>

        <section id="plans" className="py-10 sm:py-24 bg-white">
          <div className="max-w-7xl mx-auto px-4">
            <div className="text-center mb-10 sm:mb-16">
              <Badge className="bg-primary/10 text-primary border-none px-4 py-1.5 mb-4 text-[10px] font-black uppercase tracking-widest">Bảng giá dịch vụ</Badge>
              <h2 className="text-3xl sm:text-5xl font-black text-slate-900 tracking-tight">Lựa Chọn Truy Cập</h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
              {isLoadingPlans ? (
                [1, 2, 3].map(i => <div key={i} className="h-96 bg-slate-50 rounded-[3rem] animate-pulse" />)
              ) : (
                plans.map((plan) => {
                  const styles = getPlanStyles(plan.color || 'blue');
                  return (
                    <Card key={plan.id} className={cn("flex flex-col rounded-[2.5rem] sm:rounded-[3.5rem] overflow-hidden border transition-all duration-500 hover:shadow-2xl hover:scale-[1.02] group", styles.border)}>
                      <CardHeader className={cn("sm:pt-12 sm:pb-8 pt-6 pb-4 text-center", styles.bg)}>
                        {plan.popular && <div className="flex justify-center mb-4"><Badge className={cn("px-4 py-1 text-[10px] font-black shadow-lg", styles.badge)}>PHỔ BIẾN</Badge></div>}
                        <CardTitle className="sm:text-3xl text-xl font-black uppercase tracking-tighter">{plan.name}</CardTitle>
                        <CardDescription className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase mt-1 sm:mt-2">{plan.description || "Internet siêu tốc."}</CardDescription>
                      </CardHeader>
                      <CardContent className="flex-grow sm:p-10 p-5 text-center space-y-4 sm:space-y-8">
                        <div className="flex items-baseline justify-center gap-1">
                          <span className={cn("sm:text-6xl text-4xl font-black tracking-tighter", styles.text)}>{plan.price}</span>
                          <span className="text-slate-400 font-bold text-lg">đ</span>
                        </div>
                        <div className="space-y-2 sm:space-y-4 pt-4 sm:pt-8 border-t border-slate-50">
                          <div className="flex items-center gap-3 sm:gap-4 bg-slate-50 p-3 sm:p-4 rounded-[1.5rem] sm:rounded-3xl">
                            <Zap className={cn("w-5 h-5 sm:w-6 sm:h-6", styles.icon)} />
                            <div className="text-left">
                              <p className="text-[9px] sm:text-[10px] font-black text-slate-400 uppercase">Tốc độ</p>
                              <p className="text-sm sm:text-base font-black text-slate-800">{plan.speed}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-3 sm:gap-4 bg-slate-50 p-3 sm:p-4 rounded-[1.5rem] sm:rounded-3xl">
                            <Clock className={cn("w-5 h-5 sm:w-6 sm:h-6", styles.icon)} />
                            <div className="text-left">
                              <p className="text-[9px] sm:text-[10px] font-black text-slate-400 uppercase">Thời hạn</p>
                              <p className="text-sm sm:text-base font-black text-slate-800">{plan.duration}</p>
                            </div>
                          </div>
                          {/* Trường Số thiết bị được bổ sung */}
                          <div className="flex items-center gap-3 sm:gap-4 bg-slate-50 p-3 sm:p-4 rounded-[1.5rem] sm:rounded-3xl">
                            <Smartphone className={cn("w-5 h-5 sm:w-6 sm:h-6", styles.icon)} />
                            <div className="text-left">
                              <p className="text-[9px] sm:text-[10px] font-black text-slate-400 uppercase">Thiết bị</p>
                              <p className="text-sm sm:text-base font-black text-slate-800">{plan.devices || "1 Thiết bị"}</p>
                            </div>
                          </div>
                        </div>
                      </CardContent>
                      <CardFooter className="sm:p-10 p-5 pt-0">
                        <Button className={cn("w-full sm:h-16 h-12 rounded-2xl sm:rounded-3xl font-black sm:text-xl text-base shadow-xl uppercase tracking-widest", styles.button)} asChild>
                          <Link href={`/plans/signup?planId=${plan.id}`}>Mua Ngay</Link>
                        </Button>
                      </CardFooter>
                    </Card>
                  );
                })
              )}
            </div>
          </div>
        </section>

        <section id="renewal" className="py-20 sm:py-32 bg-slate-50 border-y border-slate-100">
          <div className="max-w-7xl mx-auto px-4 grid grid-cols-1 lg:grid-cols-2 gap-12">
            <div className="flex flex-col justify-center space-y-8 text-center lg:text-left">
              <h2 className="text-4xl sm:text-6xl font-black text-slate-900 leading-none tracking-tighter uppercase">Gia Hạn <span className="text-primary">Tài Khoản</span></h2>
              <p className="text-slate-500 text-lg font-medium max-w-md mx-auto lg:mx-0">Kiểm tra thời gian sử dụng và cộng dồn gói cước chỉ với vài thao tác đơn giản.</p>
            </div>
            <Card className="rounded-[3rem] p-8 sm:p-12 shadow-sm border border-slate-200 transition-all duration-500 hover:shadow-2xl hover:border-primary/30 group bg-white">
               <form onSubmit={handleRenewalLogin} className="space-y-6">
                 <div className="space-y-2">
                   <Label className="text-[10px] font-black uppercase text-slate-900 ml-2 tracking-widest">Tên đăng nhập</Label>
                   <Input placeholder="Nhập username..." className="h-16 rounded-2xl border-slate-100 bg-white font-bold px-8 focus:ring-primary shadow-inner text-lg" value={loginUsername} onChange={(e) => setLoginUsername(e.target.value)} required />
                 </div>
                 <div className="space-y-2">
                   <Label className="text-[10px] font-black uppercase text-slate-900 ml-2 tracking-widest">Mật khẩu</Label>
                   <Input type="password" placeholder="••••••••" className="h-16 rounded-2xl border-slate-100 bg-white font-bold px-8 focus:ring-primary shadow-inner text-lg" value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} required />
                 </div>
                 <Button type="submit" className="w-full h-16 rounded-2xl font-black text-xl bg-primary hover:bg-primary/90 shadow-xl shadow-primary/20 uppercase tracking-widest transition-all active:scale-95" disabled={isLoggingIn}>
                   {isLoggingIn ? <Loader2 className="animate-spin" /> : "Vào Trang Gia Hạn"}
                 </Button>
               </form>
            </Card>
          </div>
        </section>

        <section id="recent" className="py-20 bg-white">
          <div className="max-w-7xl mx-auto px-4">
             <div className="text-center mb-16"><h2 className="text-3xl font-black tracking-tight uppercase">Mới Kích Hoạt</h2></div>
             <div className="grid grid-cols-2 md:grid-cols-5 gap-6">
               {recentUsers.map((u, i) => (
                 <Card key={i} className="text-center p-6 rounded-[2.5rem] border-slate-100 shadow-sm transition-transform hover:scale-105">
                   <div className="w-12 h-12 bg-emerald-50 text-emerald-500 rounded-2xl flex items-center justify-center mx-auto mb-4"><CheckCircle2 className="w-7 h-7" /></div>
                   <p className="font-black text-slate-800 truncate">{u.username}</p>
                   <p className="text-[10px] font-bold text-primary uppercase mt-1">{u.planName}</p>
                 </Card>
               ))}
             </div>
          </div>
        </section>
      </main>

      <footer className={cn("text-white py-20 relative overflow-hidden", themeBgColor)}>
        <div className="absolute inset-0 opacity-100" style={{ backgroundImage: cloudPattern, backgroundSize: '800px 800px' }} />
        <div className="max-w-7xl mx-auto px-4 relative z-10 grid grid-cols-1 md:grid-cols-3 gap-16">
          <div className="flex flex-col items-center text-center space-y-6">
            <div className="p-3 bg-white/20 rounded-2xl shadow-xl backdrop-blur-md"><Wifi className="w-10 h-10 text-white" /></div>
            <h4 className="text-3xl font-black uppercase tracking-tighter">{siteName}</h4>
            <p className="text-white/70 text-sm max-w-xs font-medium">Hệ thống hotspot chuyên nghiệp với quản lý tập trung qua MikroTik.</p>
          </div>
          
          <div className="flex flex-col items-center text-center space-y-6">
            <h5 className="text-[10px] font-black uppercase tracking-[0.4em] text-white/50 border-b border-white/10 pb-2 w-32">Liên Kết</h5>
            <nav className="flex flex-col gap-4 text-sm font-bold text-white/90">
              <Link href="#plans" className="hover:text-white transition-all">Gói Cước</Link>
              <Link href="#renewal" className="hover:text-white transition-all">Gia Hạn</Link>
              <Link href="/admin/login" className="hover:text-white transition-all">Quản Trị</Link>
            </nav>
          </div>
          
          <div className="flex flex-col items-center text-center space-y-6">
            <h5 className="text-[10px] font-black uppercase tracking-[0.4em] text-white/50 border-b border-white/10 pb-2 w-32">Hỗ Trợ</h5>
            <div className="flex gap-4">
              {systemConfig?.contactPhone && (
                <a href={`tel:${systemConfig.contactPhone}`} className="w-14 h-14 bg-white/10 rounded-2xl flex items-center justify-center hover:bg-white hover:text-primary transition-all shadow-lg backdrop-blur-md">
                  <Phone className="w-6 h-6" />
                </a>
              )}
              {systemConfig?.zaloPhone && (
                <a href={`https://zalo.me/${systemConfig.zaloPhone}`} target="_blank" className="w-14 h-14 bg-white/10 rounded-2xl flex items-center justify-center hover:bg-[#0068ff] transition-all shadow-lg backdrop-blur-md">
                  <MessageCircle className="w-6 h-6" />
                </a>
              )}
              {systemConfig?.facebookUrl && (
                <a href={systemConfig.facebookUrl} target="_blank" className="w-14 h-14 bg-white/10 rounded-2xl flex items-center justify-center hover:bg-[#1877f2] transition-all shadow-lg backdrop-blur-md">
                  <Facebook className="w-6 h-6" />
                </a>
              )}
            </div>
            <p className="text-[10px] font-black uppercase tracking-widest text-white/30">© {new Date().getFullYear()} {siteName}</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
