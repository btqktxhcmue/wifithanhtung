
"use client";

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Wifi, Zap, Activity, Loader2, LogIn, Clock, CheckCircle2, Users, Smartphone, Phone, MessageCircle, Facebook } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { useFirestore } from '@/firebase';
import { collectionGroup, getDocs, query, limit, where, orderBy, onSnapshot } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { useRouter } from 'next/navigation';
import { formatDistanceToNow } from 'date-fns';
import { vi } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';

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

  // Login for Renewal state
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    
    // 1. Khôi phục dữ liệu từ Cache để hiển thị tức thì
    const cachedPlans = localStorage.getItem('wifilink_plans_cache');
    const cachedConfig = localStorage.getItem('wifilink_config_cache');
    
    if (cachedPlans) {
      setPlans(JSON.parse(cachedPlans));
      setIsLoadingPlans(false);
    }
    if (cachedConfig) {
      const data = JSON.parse(cachedConfig);
      setSystemConfig(data);
      setSiteName(data.siteName || 'Hotspot Manager');
    }

    async function fetchData() {
      if (!db) return;
      try {
        // Fetch Plans
        const plansQuery = collectionGroup(db, 'plans');
        const querySnapshot = await getDocs(plansQuery);
        const plansData = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setPlans(plansData);
        setIsLoadingPlans(false);
        
        // Cập nhật Cache cho lần sau
        localStorage.setItem('wifilink_plans_cache', JSON.stringify(plansData));

        // Fetch Site Config
        const systemQuery = query(collectionGroup(db, 'settings'), limit(10));
        const systemSnapshot = await getDocs(systemQuery);
        const systemDoc = systemSnapshot.docs.find(d => d.id === 'system');
        if (systemDoc) {
          const data = systemDoc.data();
          setSystemConfig(data);
          setSiteName(data.siteName || 'Hotspot Manager');
          localStorage.setItem('wifilink_config_cache', JSON.stringify(data));
        }
      } catch (error) {
        console.error("Error fetching data:", error);
        setIsLoadingPlans(false);
      }
    }
    fetchData();

    // Listen for recent users (Realtime)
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
        },
        (error) => {
          console.error("Recent Users Error:", error);
          setIsLoadingRecent(false);
        }
      );
      return () => unsub();
    }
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
        toast({
          variant: "destructive",
          title: "Đăng nhập thất bại",
          description: "Tên tài khoản không tồn tại trên hệ thống."
        });
        setIsLoggingIn(false);
        return;
      }

      const userDoc = snapshot.docs[0];
      const userData = userDoc.data();

      if (userData.password !== loginPassword) {
        toast({
          variant: "destructive",
          title: "Đăng nhập thất bại",
          description: "Mật khẩu không chính xác. Vui lòng thử lại."
        });
        setIsLoggingIn(false);
        return;
      }

      const pathParts = userDoc.ref.path.split('/');
      const adminId = pathParts[1];
      
      toast({ title: "Thành công", description: "Đang chuyển đến trang cá nhân của bạn..." });
      router.push(`/plans/renew?username=${loginUsername}&adminId=${adminId}&userId=${userDoc.id}`);
      
    } catch (error: any) {
      console.error("Auth Error:", error);
      toast({ 
        variant: "destructive", 
        title: "Lỗi hệ thống", 
        description: "Không thể xác thực tài khoản."
      });
    } finally {
      setIsLoggingIn(false);
    }
  };

  const getPlanStyles = (colorName: string) => {
    switch (colorName) {
      case 'emerald': return {
        border: 'border-emerald-100 hover:border-emerald-300',
        ring: 'ring-emerald-500',
        badge: 'bg-emerald-500 text-white',
        text: 'text-emerald-600',
        button: 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-500/20',
        icon: 'text-emerald-500',
        bg: 'bg-emerald-50/50'
      };
      case 'orange': return {
        border: 'border-orange-100 hover:border-orange-300',
        ring: 'ring-orange-500',
        badge: 'bg-orange-500 text-white',
        text: 'text-orange-600',
        button: 'bg-orange-600 hover:bg-orange-700 shadow-orange-500/20',
        icon: 'text-orange-500',
        bg: 'bg-orange-50/50'
      };
      case 'purple': return {
        border: 'border-purple-100 hover:border-purple-300',
        ring: 'ring-purple-500',
        badge: 'bg-purple-500 text-white',
        text: 'text-purple-600',
        button: 'bg-purple-600 hover:bg-purple-700 shadow-purple-500/20',
        icon: 'text-purple-500',
        bg: 'bg-purple-50/50'
      };
      case 'rose': return {
        border: 'border-rose-100 hover:border-rose-300',
        ring: 'ring-rose-500',
        badge: 'bg-rose-500 text-white',
        text: 'text-rose-600',
        button: 'bg-rose-600 hover:bg-rose-700 shadow-rose-500/20',
        icon: 'text-rose-500',
        bg: 'bg-rose-50/50'
      };
      case 'slate': return {
        border: 'border-slate-200 hover:border-slate-400',
        ring: 'ring-slate-700',
        badge: 'bg-slate-700 text-white',
        text: 'text-slate-800',
        button: 'bg-slate-700 hover:bg-slate-800 shadow-slate-500/20',
        icon: 'text-slate-700',
        bg: 'bg-slate-50'
      };
      default: return {
        border: 'border-blue-100 hover:border-blue-300',
        ring: 'ring-primary',
        badge: 'bg-primary text-white',
        text: 'text-primary',
        button: 'bg-primary hover:bg-primary/90 shadow-primary/20',
        icon: 'text-primary',
        bg: 'bg-blue-50/50'
      };
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-[#FDFDFF] text-slate-900">
      {/* Header with permanent gradient */}
      <header className="fixed top-0 w-full z-50 bg-gradient-to-r from-blue-400 via-blue-600 to-blue-900 border-b border-white/10 shadow-lg">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-20 flex items-center justify-between">
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="p-1.5 sm:p-2 bg-white/10 backdrop-blur rounded-xl border border-white/20 shadow-lg">
              <Wifi className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
            </div>
            <span className="text-lg sm:text-xl font-bold font-headline text-white truncate max-w-[150px] sm:max-w-none">{siteName}</span>
          </div>
          <nav className="hidden lg:flex items-center gap-8 text-sm font-semibold">
            <Link href="#plans" className="text-white/80 hover:text-white transition-all">Gói Cước</Link>
            <Link href="#renewal" className="text-white/80 hover:text-white transition-all">Gia Hạn</Link>
            <Link href="#recent" className="text-white/80 hover:text-white transition-all">Vừa Kích Hoạt</Link>
          </nav>
          <div className="flex items-center gap-2 sm:gap-4">
            <Link href="/admin/login" className="text-xs sm:text-sm font-semibold text-white/60 hover:text-white transition-colors px-2 py-1">Admin</Link>
          </div>
        </div>
      </header>

      <main className="flex-grow">
        {/* HERO SECTION - Matching Header Gradient */}
        <section className="relative py-32 lg:py-48 overflow-hidden bg-gradient-to-br from-blue-400 via-blue-600 to-blue-900 border-b border-white/5">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center relative z-10">
            <h1 className="text-3xl sm:text-5xl lg:text-7xl font-black text-white leading-tight font-headline mb-6 sm:mb-10 max-w-5xl mx-auto drop-shadow-sm">
              {systemConfig?.heroHeadline || "Kết Nối Tốc Độ Cao Với Hệ Thống MikroTik"}
            </h1>
            <p className="text-sm sm:text-lg lg:text-xl text-blue-50 leading-relaxed max-w-3xl mx-auto opacity-90">
              {systemConfig?.welcomeMessage || "Chào mừng bạn đến với mạng Wi-Fi tốc độ cao của chúng tôi! Dịch vụ tự động, ổn định và bảo mật qua VietQR."}
            </p>
          </div>
          {/* Decorative background element */}
          <div className="absolute top-0 left-0 w-full h-full bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-10 pointer-events-none" />
        </section>

        <section id="plans" className="py-12 sm:py-24 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center space-y-2 sm:space-y-4 mb-8 sm:mb-16">
              <h2 className="text-xl sm:text-4xl font-bold text-slate-900 font-headline">Gói Cước Truy Cập</h2>
              <p className="text-xs sm:text-base text-slate-500 max-w-2xl mx-auto">Thanh toán tự động qua VietQR - Nhận tài khoản sau 30 giây.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
              {isLoadingPlans && plans.length === 0 ? (
                [1, 2, 3].map(i => (
                  <Card key={i} className="flex flex-col rounded-[2rem] overflow-hidden border border-slate-100 shadow-sm animate-pulse h-[450px]">
                    <div className="h-40 bg-slate-100" />
                    <div className="p-6 space-y-4">
                      <div className="h-8 bg-slate-100 rounded-full w-3/4 mx-auto" />
                      <div className="h-4 bg-slate-50 rounded-full w-full" />
                      <div className="h-12 bg-slate-100 rounded-2xl w-1/2 mx-auto" />
                      <div className="space-y-2 pt-4">
                        <div className="h-10 bg-slate-50 rounded-xl" />
                        <div className="h-10 bg-slate-50 rounded-xl" />
                      </div>
                    </div>
                  </Card>
                ))
              ) : plans.length === 0 ? (
                <div className="col-span-full text-center py-20 text-muted-foreground bg-slate-50 rounded-[2rem] border-2 border-dashed">
                   Hiện chưa có gói cước nào được cấu hình.
                </div>
              ) : (
                plans.map((plan) => {
                  const styles = getPlanStyles(plan.color || 'blue');
                  return (
                    <Card 
                      key={plan.id} 
                      className={cn(
                        "flex flex-col bg-white hover:shadow-2xl transition-all duration-500 rounded-[2rem] overflow-hidden border",
                        styles.border,
                        plan.popular ? `ring-1 sm:ring-2 ${styles.ring} ring-offset-2 sm:ring-offset-4` : 'shadow-sm'
                      )}
                    >
                      <CardHeader className={cn("pt-4 sm:pt-6 pb-2 sm:pb-3 text-center", styles.bg)}>
                        <div className="flex justify-center mb-1 sm:mb-2">
                          {plan.popular && <Badge className={cn("font-black px-3 py-0.5 text-[9px] sm:text-xs", styles.badge)}>BÁN CHẠY</Badge>}
                        </div>
                        <CardTitle className="text-lg sm:text-2xl font-black text-slate-800">{plan.name}</CardTitle>
                        <CardDescription className="line-clamp-1 px-4 mt-0.5 sm:mt-1 font-medium text-[10px] sm:text-sm">{plan.description || "Internet ổn định."}</CardDescription>
                      </CardHeader>
                      <CardContent className="flex-grow space-y-3 sm:space-y-4 px-4 sm:px-6 text-center pt-3 sm:pt-4">
                        <div className="flex items-baseline justify-center gap-1">
                          <span className={cn("text-2xl sm:text-5xl font-black", styles.text)}>
                            {isMounted ? plan.price : "..."}
                          </span>
                          <span className="text-slate-400 font-bold text-[8px] sm:text-sm uppercase">VNĐ</span>
                        </div>
                        <div className="grid grid-cols-1 gap-1.5 sm:gap-2 pt-3 sm:pt-4 border-t border-slate-50">
                          <div className="flex items-center gap-3 bg-slate-50/50 p-1.5 sm:p-2 rounded-xl sm:rounded-2xl">
                             <div className={cn("p-1 sm:p-1.5 rounded-lg sm:rounded-xl bg-white shadow-sm", styles.icon)}><Zap className="w-3 h-3 sm:w-4 sm:h-4 fill-current" /></div>
                             <div className="text-left"><p className="text-[7px] sm:text-[9px] uppercase font-bold text-slate-400">Tốc độ</p><p className="font-bold text-[10px] sm:text-sm text-slate-700">{plan.speed}</p></div>
                          </div>
                          <div className="flex items-center gap-3 bg-slate-50/50 p-1.5 sm:p-2 rounded-xl sm:rounded-2xl">
                             <div className={cn("p-1 sm:p-1.5 rounded-lg sm:rounded-xl bg-white shadow-sm", styles.icon)}><Clock className="w-3 h-3 sm:w-4 sm:h-4" /></div>
                             <div className="text-left"><p className="text-[7px] sm:text-[9px] uppercase font-bold text-slate-400">Thời hạn</p><p className="font-bold text-[10px] sm:text-sm text-slate-700">{plan.duration}</p></div>
                          </div>
                          <div className="flex items-center gap-3 bg-slate-50/50 p-1.5 sm:p-2 rounded-xl sm:rounded-2xl">
                             <div className={cn("p-1 sm:p-1.5 rounded-lg sm:rounded-xl bg-white shadow-sm", styles.icon)}><Smartphone className="w-3 h-3 sm:w-4 sm:h-4" /></div>
                             <div className="text-left"><p className="text-[7px] sm:text-[9px] uppercase font-bold text-slate-400">Thiết bị</p><p className="font-bold text-[10px] sm:text-sm text-slate-700">{plan.devices || '1 Thiết bị'}</p></div>
                          </div>
                        </div>
                      </CardContent>
                      <CardFooter className="p-4 sm:p-6 pt-1 sm:pt-2">
                        <Button className={cn("w-full h-10 sm:h-12 rounded-xl sm:rounded-2xl font-black text-sm sm:text-lg shadow-xl transition-transform hover:scale-[1.02] active:scale-95", styles.button)} asChild>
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

        <section id="renewal" className="py-12 sm:py-24 bg-slate-50 overflow-hidden border-t border-slate-100">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-center">
              <div className="relative group flex flex-col items-center h-full">
                <div className="absolute -inset-2 bg-gradient-to-r from-indigo-500/30 to-primary/30 rounded-[2.5rem] blur-2xl opacity-60" />
                <Card className="relative bg-white/95 backdrop-blur p-6 sm:p-12 rounded-[2rem] sm:rounded-[2.5rem] border border-slate-200 shadow-sm hover:shadow-2xl hover:border-primary/30 transition-all duration-500 flex flex-col justify-center items-center text-center w-full flex-grow group/card">
                  <h2 className="text-xl sm:text-4xl lg:text-5xl font-bold text-slate-900 font-headline mb-4 sm:mb-6">Gia Hạn <span className="text-primary">Tài Khoản</span></h2>
                  <p className="text-xs sm:text-base lg:text-lg text-slate-500 leading-relaxed max-w-md mb-4 sm:mb-8">
                    Kiểm tra thời gian sử dụng và gia hạn tài khoản chỉ với vài thao tác. Hệ thống tự động cộng dồn thời gian cho bạn.
                  </p>
                  <div className="grid grid-cols-2 gap-4 sm:gap-12 pt-2 sm:pt-4">
                    <div className="text-center"><p className="text-xl sm:text-3xl font-bold text-primary">10k+</p><p className="text-[8px] sm:text-[10px] text-slate-400 font-bold uppercase">Users</p></div>
                    <div className="text-center"><p className="text-xl sm:text-3xl font-bold text-primary">24/7</p><p className="text-[8px] sm:text-[10px] text-slate-400 font-bold uppercase">Uptime</p></div>
                  </div>
                </Card>
              </div>

              <Card className="relative rounded-[2rem] bg-white p-5 sm:p-8 border border-slate-200 shadow-sm hover:shadow-2xl hover:border-primary/30 transition-all duration-500 h-full flex flex-col justify-center group/card">
                <div className="bg-primary/5 p-4 sm:p-8 rounded-[1.5rem] sm:rounded-[2rem] text-center mb-4 sm:mb-8 border border-primary/10">
                  <LogIn className="w-5 h-5 sm:w-8 sm:h-8 text-primary mx-auto mb-2 sm:mb-3" />
                  <h3 className="text-base sm:text-xl font-bold">Tra Cứu & Gia Hạn</h3>
                </div>
                <form onSubmit={handleRenewalLogin} className="space-y-3 sm:space-y-6">
                  <div className="space-y-1 sm:space-y-2">
                    <Input placeholder="Tên đăng nhập" className="h-10 sm:h-12 rounded-xl" value={loginUsername} onChange={(e) => setLoginUsername(e.target.value)} required />
                  </div>
                  <div className="space-y-1 sm:space-y-2">
                    <Input type="password" placeholder="Mật khẩu" className="h-10 sm:h-12 rounded-xl" value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} required />
                  </div>
                  <Button type="submit" className="w-full h-10 sm:h-12 rounded-xl font-bold shadow-lg shadow-primary/20 transition-all active:scale-95" disabled={isLoggingIn}>
                    {isLoggingIn ? <Loader2 className="animate-spin" /> : "Vào Trang Gia Hạn"}
                  </Button>
                </form>
              </Card>
            </div>
          </div>
        </section>

        <section id="recent" className="py-12 sm:py-20 bg-white border-t border-slate-100">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center space-y-1 sm:space-y-3 mb-6 sm:mb-12">
              <div className="flex items-center justify-center gap-2 text-primary font-bold text-[8px] sm:text-sm uppercase tracking-widest">
                <Users className="w-3 h-3 sm:w-4 sm:h-4" /> Hoạt động gần đây
              </div>
              <h2 className="text-lg sm:text-3xl font-bold font-headline">Vừa kích hoạt thành công</h2>
              <p className="text-[10px] sm:text-sm text-muted-foreground">Tài khoản được hệ thống tự động mở sau khi nhận được thanh toán</p>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-2 sm:gap-4">
              {isLoadingRecent && recentUsers.length === 0 ? (
                [1, 2, 3, 4, 5].map(i => (
                  <Card key={i} className="bg-white border-slate-100 shadow-sm animate-pulse h-32 rounded-2xl">
                    <CardContent className="p-4 flex flex-col items-center gap-2">
                      <div className="w-10 h-10 rounded-full bg-slate-100" />
                      <div className="h-3 bg-slate-100 rounded-full w-20" />
                      <div className="h-2 bg-slate-50 rounded-full w-12" />
                    </CardContent>
                  </Card>
                ))
              ) : recentUsers.length === 0 ? (
                <div className="col-span-full text-center py-10 text-muted-foreground">Chưa có hoạt động mới nào.</div>
              ) : (
                recentUsers.map((u, idx) => (
                  <Card key={idx} className="bg-white border-slate-100 shadow-sm hover:shadow-md transition-all overflow-hidden group rounded-2xl">
                    <CardContent className="p-2 sm:p-4 flex flex-col items-center text-center">
                      <div className="w-6 h-6 sm:w-10 sm:h-10 rounded-full bg-emerald-50 text-emerald-500 flex items-center justify-center mb-1 sm:mb-3 group-hover:scale-110 transition-transform">
                        <CheckCircle2 className="w-3 h-3 sm:w-5 sm:h-5" />
                      </div>
                      <p className="text-[10px] sm:text-sm font-bold text-slate-800 truncate w-full">{u.username}</p>
                      <p className="text-[7px] sm:text-[10px] text-primary font-bold uppercase mt-0.5 sm:mt-1">{u.planName}</p>
                      <div className="mt-1.5 sm:mt-3 flex items-center gap-1 text-muted-foreground text-[7px] sm:text-[10px] font-medium">
                        <Clock className="w-2 h-2 sm:w-3 sm:h-3" />
                        {isMounted && u.createdAt?.toDate ? formatDistanceToNow(u.createdAt.toDate(), { addSuffix: true, locale: vi }) : 'vừa xong'}
                      </div>
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-slate-900 text-white py-12 sm:py-16 px-4">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-8 text-center md:text-left">
          <div className="space-y-4">
            <div className="flex items-center justify-center md:justify-start gap-3">
              <div className="p-1.5 bg-primary rounded-lg shadow-lg">
                <Wifi className="w-5 h-5 text-white" />
              </div>
              <span className="text-xl font-bold font-headline tracking-wider text-white uppercase">{siteName}</span>
            </div>
            <p className="text-slate-400 text-xs sm:text-sm max-w-xs leading-relaxed mx-auto md:mx-0">
              Hệ thống quản lý và truy cập hotspot chuyên nghiệp, an toàn và ổn định qua cổng thanh toán VietQR.
            </p>
          </div>

          <div className="flex flex-col items-center md:items-end gap-6">
            <div className="flex items-center gap-4">
              {systemConfig?.contactPhone && (
                <a href={`tel:${systemConfig.contactPhone}`} className="w-10 h-10 bg-white/5 rounded-2xl flex items-center justify-center hover:bg-primary transition-all group shadow-inner" title="Gọi hỗ trợ">
                  <Phone className="w-5 h-5 text-slate-400 group-hover:text-white" />
                </a>
              )}
              {systemConfig?.zaloPhone && (
                <a href={`https://zalo.me/${systemConfig.zaloPhone}`} target="_blank" rel="noreferrer" className="w-10 h-10 bg-white/5 rounded-2xl flex items-center justify-center hover:bg-blue-500 transition-all group shadow-inner" title="Chat Zalo">
                  <MessageCircle className="w-5 h-5 text-slate-400 group-hover:text-white" />
                </a>
              )}
              {systemConfig?.facebookUrl && (
                <a href={systemConfig.facebookUrl} target="_blank" rel="noreferrer" className="w-10 h-10 bg-white/5 rounded-2xl flex items-center justify-center hover:bg-blue-600 transition-all group shadow-inner" title="Facebook">
                  <Facebook className="w-5 h-5 text-slate-400 group-hover:text-white" />
                </a>
              )}
            </div>
            <div className="space-y-1 text-center md:text-right">
              <p className="text-[10px] sm:text-xs text-slate-500 font-bold uppercase tracking-widest">© {isMounted ? new Date().getFullYear() : "..."} {siteName}</p>
              <p className="text-[8px] text-slate-600 uppercase font-black">All rights reserved.</p>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
