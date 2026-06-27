
"use client";

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Wifi, Zap, Activity, Loader2, LogIn, Clock, CheckCircle2, Users, Smartphone, Phone, MessageCircle, Facebook } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
  const [isScrolled, setIsScrolled] = useState(false);

  // Login for Renewal state
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    
    // Theo dõi cuộn trang để thay đổi AppBar
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 50);
    };
    window.addEventListener('scroll', handleScroll);

    // Khôi phục dữ liệu từ Cache để hiển thị tức thì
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
      {/* AppBar với hiệu ứng thay đổi khi cuộn và họa tiết kẻ ô */}
      <header 
        className={cn(
          "fixed top-0 w-full z-50 transition-all duration-500",
          isScrolled 
            ? "bg-[#0A1128]/95 backdrop-blur-md border-b border-white/10 shadow-2xl py-3" 
            : "bg-transparent border-transparent py-5"
        )}
        style={isScrolled ? {
          backgroundImage: 'linear-gradient(to right, rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.03) 1px, transparent 1px)',
          backgroundSize: '32px 32px'
        } : {}}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between">
          <div className="flex items-center gap-2 sm:gap-3 group">
            <div className={cn(
              "p-1.5 sm:p-2 rounded-xl border transition-all duration-500 shadow-lg group-hover:scale-110",
              isScrolled ? "bg-primary border-white/10" : "bg-white/5 border-white/10"
            )}>
              <Wifi className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
            </div>
            <span className="text-lg sm:text-xl font-bold font-headline text-white tracking-tight truncate max-w-[150px] sm:max-w-none">{siteName}</span>
          </div>
          
          <nav className="hidden lg:flex items-center gap-10 text-[11px] font-black uppercase tracking-[0.2em]">
            <Link href="#plans" className="text-slate-300 hover:text-primary transition-all">Sản phẩm</Link>
            <Link href="#renewal" className="text-slate-300 hover:text-primary transition-all">Gia hạn</Link>
            <Link href="#recent" className="text-slate-300 hover:text-primary transition-all">Hoạt động</Link>
          </nav>

          <div className="flex items-center gap-3">
            <Link 
              href="/admin/login" 
              className={cn(
                "text-[10px] font-black uppercase tracking-widest px-6 py-2.5 rounded-full transition-all border",
                isScrolled 
                  ? "bg-white text-slate-900 border-white hover:bg-slate-100" 
                  : "bg-white/5 text-white border-white/10 hover:bg-white/20"
              )}
            >
              Quản trị
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-grow">
        {/* HERO SECTION - Deep Navy with topographic pattern */}
        <section className="relative py-36 lg:py-56 overflow-hidden bg-[#0A1128] border-b border-white/5">
          {/* Subtle topographic pattern */}
          <div className="absolute inset-0 opacity-[0.04] pointer-events-none" style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg width='800' height='800' viewBox='0 0 800 800' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M800 800H0V0h800v800zM400 405.5c-45.6 0-82.5-36.9-82.5-82.5s36.9-82.5 82.5-82.5 82.5 36.9 82.5 82.5-36.9 82.5-82.5 82.5zm0-10C366.9 395.5 340 368.6 340 333s26.9-62.5 60-62.5 60 26.9 60 62.5-26.9 62.5-60 62.5z' fill='%23ffffff' fill-rule='evenodd'/%3E%3C/svg%3E")`, backgroundSize: '600px' }} />
          
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center relative z-10 animate-in fade-in slide-in-from-bottom-4 duration-1000">
            {/* Small badge above title */}
            <div className="inline-block px-4 py-1.5 bg-[#F59E0B]/10 border border-[#F59E0B]/20 rounded-full mb-8">
              <span className="text-[10px] font-black uppercase text-[#F59E0B] tracking-[0.3em]">Dịch vụ ổn định 24/7</span>
            </div>
            
            <h1 className="text-4xl sm:text-6xl lg:text-8xl font-black text-white leading-[1.1] font-headline mb-10 max-w-5xl mx-auto tracking-tighter">
              {systemConfig?.heroHeadline || "Kết Nối Tốc Độ Cao Với Hệ Thống MikroTik"}
            </h1>
            <p className="text-sm sm:text-xl lg:text-2xl text-slate-400 leading-relaxed max-w-3xl mx-auto font-medium">
              {systemConfig?.welcomeMessage || "Chào mừng bạn đến với mạng Wi-Fi tốc độ cao của chúng tôi! Dịch vụ tự động, ổn định và bảo mật qua VietQR."}
            </p>
          </div>
        </section>

        <section id="plans" className="py-16 sm:py-32 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center space-y-4 mb-16 sm:mb-24">
              <div className="inline-block px-4 py-1.5 bg-primary/5 rounded-full mb-2">
                <span className="text-[10px] font-black uppercase text-primary tracking-[0.3em]">Bảng giá gói cước</span>
              </div>
              <h2 className="text-3xl sm:text-6xl font-black text-slate-900 font-headline tracking-tight">Lựa Chọn Truy Cập</h2>
              <p className="text-sm sm:text-lg text-slate-500 max-w-2xl mx-auto">Thanh toán tự động qua VietQR - Tài khoản kích hoạt ngay lập tức.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 sm:gap-10">
              {isLoadingPlans && plans.length === 0 ? (
                [1, 2, 3].map(i => (
                  <Card key={i} className="flex flex-col rounded-[3rem] overflow-hidden border border-slate-100 shadow-sm animate-pulse h-[500px]">
                    <div className="h-48 bg-slate-50" />
                    <div className="p-8 space-y-6">
                      <div className="h-10 bg-slate-100 rounded-full w-3/4 mx-auto" />
                      <div className="h-4 bg-slate-50 rounded-full w-full" />
                      <div className="h-16 bg-slate-100 rounded-3xl w-1/2 mx-auto" />
                    </div>
                  </Card>
                ))
              ) : plans.length === 0 ? (
                <div className="col-span-full text-center py-32 text-muted-foreground bg-slate-50 rounded-[3rem] border-2 border-dashed">
                   Hiện chưa có gói cước nào được cấu hình.
                </div>
              ) : (
                plans.map((plan) => {
                  const styles = getPlanStyles(plan.color || 'blue');
                  return (
                    <Card 
                      key={plan.id} 
                      className={cn(
                        "flex flex-col bg-white hover:shadow-[0_40px_80px_-15px_rgba(0,0,0,0.12)] transition-all duration-700 rounded-[3rem] overflow-hidden border group",
                        styles.border,
                        plan.popular ? `ring-2 ${styles.ring} ring-offset-8` : 'shadow-sm'
                      )}
                    >
                      <CardHeader className={cn("pt-10 sm:pt-14 pb-6 sm:pb-8 text-center transition-colors duration-500", styles.bg)}>
                        <div className="flex justify-center mb-4">
                          {plan.popular && <Badge className={cn("font-black px-5 py-1.5 text-[10px] sm:text-xs tracking-[0.2em] shadow-lg", styles.badge)}>PHỔ BIẾN NHẤT</Badge>}
                        </div>
                        <CardTitle className="text-2xl sm:text-4xl font-black text-slate-900 uppercase tracking-tighter">{plan.name}</CardTitle>
                        <CardDescription className="line-clamp-1 px-8 mt-3 font-bold text-[10px] sm:text-sm text-slate-500 uppercase tracking-widest opacity-80">{plan.description || "Internet ổn định."}</CardDescription>
                      </CardHeader>
                      <CardContent className="flex-grow space-y-6 sm:space-y-8 px-8 sm:px-12 text-center pt-10 sm:pt-12">
                        <div className="flex items-baseline justify-center gap-2">
                          <span className={cn("text-4xl sm:text-7xl font-black tabular-nums tracking-tighter", styles.text)}>
                            {isMounted ? plan.price : "..." }
                          </span>
                          <span className="text-slate-400 font-black text-xs sm:text-xl uppercase tracking-tighter">VNĐ</span>
                        </div>
                        <div className="grid grid-cols-1 gap-3 sm:gap-4 pt-10 sm:pt-12 border-t border-slate-50">
                          <div className="flex items-center gap-5 bg-slate-50/50 p-3 sm:p-4 rounded-3xl border border-slate-100/50 group-hover:bg-white transition-colors duration-500">
                             <div className={cn("p-2 sm:p-3 rounded-2xl bg-white shadow-md transition-transform duration-500 group-hover:scale-110", styles.icon)}><Zap className="w-5 h-5 sm:w-6 sm:h-6 fill-current" /></div>
                             <div className="text-left"><p className="text-[9px] sm:text-[11px] uppercase font-black text-slate-400 tracking-wider">Tốc độ cực đại</p><p className="font-black text-sm sm:text-xl text-slate-800 tracking-tight">{plan.speed}</p></div>
                          </div>
                          <div className="flex items-center gap-5 bg-slate-50/50 p-3 sm:p-4 rounded-3xl border border-slate-100/50 group-hover:bg-white transition-colors duration-500">
                             <div className={cn("p-2 sm:p-3 rounded-2xl bg-white shadow-md transition-transform duration-500 group-hover:scale-110", styles.icon)}><Clock className="w-5 h-5 sm:w-6 sm:h-6" /></div>
                             <div className="text-left"><p className="text-[9px] sm:text-[11px] uppercase font-black text-slate-400 tracking-wider">Thời hạn sử dụng</p><p className="font-black text-sm sm:text-xl text-slate-800 tracking-tight">{plan.duration}</p></div>
                          </div>
                        </div>
                      </CardContent>
                      <CardFooter className="p-8 sm:p-12 pt-4 sm:pt-4">
                        <Button className={cn("w-full h-14 sm:h-20 rounded-3xl font-black text-lg sm:text-2xl shadow-2xl transition-all hover:scale-[1.02] active:scale-95 uppercase tracking-widest", styles.button)} asChild>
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

        <section id="renewal" className="py-20 sm:py-40 bg-slate-50 overflow-hidden border-t border-slate-100">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-20 items-stretch">
              <Card className="relative bg-white p-10 sm:p-20 rounded-[4rem] border border-slate-200 shadow-sm hover:shadow-2xl hover:border-primary/30 transition-all duration-700 flex flex-col justify-center items-center text-center group">
                <div className="inline-block px-5 py-2 bg-indigo-50 rounded-full mb-8">
                  <span className="text-[10px] font-black uppercase text-indigo-600 tracking-[0.3em]">Hệ thống thông minh</span>
                </div>
                <h2 className="text-4xl sm:text-7xl font-black text-slate-900 font-headline mb-8 tracking-tighter">Gia Hạn <span className="text-primary">Dịch Vụ</span></h2>
                <p className="text-sm sm:text-xl text-slate-500 leading-relaxed max-w-md mb-10 font-medium">
                  Kiểm tra thời gian và gia hạn tài khoản chỉ với vài giây. Hệ thống tự động cộng dồn thời gian chính xác cho bạn.
                </p>
                <div className="grid grid-cols-2 gap-10 sm:gap-20 pt-6">
                  <div className="text-center"><p className="text-4xl sm:text-6xl font-black text-primary tabular-nums">99.9%</p><p className="text-[10px] text-slate-400 font-black uppercase tracking-[0.2em] mt-2">Uptime</p></div>
                  <div className="text-center"><p className="text-4xl sm:text-6xl font-black text-indigo-600 tabular-nums">Real</p><p className="text-[10px] text-slate-400 font-black uppercase tracking-[0.2em] mt-2">Time Sync</p></div>
                </div>
              </Card>

              <Card className="relative rounded-[4rem] bg-white p-10 sm:p-16 border border-slate-200 shadow-sm hover:shadow-2xl hover:border-primary/30 transition-all duration-700 flex flex-col justify-center group">
                <div className="bg-[#0A1128] p-10 sm:p-14 rounded-[3rem] text-center mb-10 border border-white/5 shadow-2xl relative overflow-hidden">
                  <div className="absolute inset-0 opacity-[0.06]" style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg width='20' height='20' viewBox='0 0 20 20' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='%23ffffff' fill-opacity='1' fill-rule='evenodd'%3E%3Ccircle cx='3' cy='3' r='3'/%3E%3Ccircle cx='13' cy='13' r='3'/%3E%3C/g%3E%3C/svg%3E")` }} />
                  <LogIn className="w-10 h-10 sm:w-16 sm:h-16 text-primary mx-auto mb-6 relative z-10" />
                  <h3 className="text-2xl sm:text-3xl font-black text-white uppercase tracking-tighter relative z-10">Tra Cứu & Gia Hạn</h3>
                </div>
                <form onSubmit={handleRenewalLogin} className="space-y-6 sm:space-y-8">
                  <div className="space-y-3">
                    <Label className="text-[10px] font-black uppercase text-slate-400 ml-3 tracking-[0.3em]">Tên đăng nhập</Label>
                    <Input placeholder="Nhập username của bạn..." className="h-16 sm:h-20 rounded-[1.5rem] border-slate-100 bg-slate-50 font-bold px-8 focus:ring-primary shadow-inner text-lg" value={loginUsername} onChange={(e) => setLoginUsername(e.target.value)} required />
                  </div>
                  <div className="space-y-3">
                    <Label className="text-[10px] font-black uppercase text-slate-400 ml-3 tracking-[0.3em]">Mật khẩu truy cập</Label>
                    <Input type="password" placeholder="••••••••" className="h-16 sm:h-20 rounded-[1.5rem] border-slate-100 bg-slate-50 font-bold px-8 focus:ring-primary shadow-inner text-lg" value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} required />
                  </div>
                  <Button type="submit" className="w-full h-16 sm:h-20 rounded-[1.5rem] font-black text-lg sm:text-2xl shadow-2xl shadow-primary/20 transition-all active:scale-95 bg-primary hover:bg-primary/90 uppercase tracking-widest mt-6" disabled={isLoggingIn}>
                    {isLoggingIn ? <Loader2 className="animate-spin" /> : "Vào Trang Gia Hạn"}
                  </Button>
                </form>
              </Card>
            </div>
          </div>
        </section>

        <section id="recent" className="py-20 sm:py-32 bg-white border-t border-slate-100">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center space-y-4 mb-16 sm:mb-24">
              <div className="flex items-center justify-center gap-3 text-primary font-black text-[10px] sm:text-xs uppercase tracking-[0.4em]">
                <Activity className="w-5 h-5" /> Trạng thái hệ thống
              </div>
              <h2 className="text-3xl sm:text-5xl font-black font-headline tracking-tight text-slate-900">Vừa Kích Hoạt Thành Công</h2>
              <p className="text-sm sm:text-lg text-slate-500 font-medium">Lịch sử đăng ký và gia hạn gần nhất trong mạng lưới.</p>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-6 sm:gap-8">
              {isLoadingRecent && recentUsers.length === 0 ? (
                [1, 2, 3, 4, 5].map(i => (
                  <Card key={i} className="bg-white border-slate-50 shadow-sm animate-pulse h-44 rounded-[2.5rem]">
                    <CardContent className="p-8 flex flex-col items-center gap-5">
                      <div className="w-14 h-14 rounded-2xl bg-slate-50" />
                      <div className="h-4 bg-slate-100 rounded-full w-24" />
                    </CardContent>
                  </Card>
                ))
              ) : recentUsers.length === 0 ? (
                <div className="col-span-full text-center py-20 text-muted-foreground font-bold italic opacity-40">Chưa có hoạt động mới nào.</div>
              ) : (
                recentUsers.map((u, idx) => (
                  <Card key={idx} className="bg-white border-slate-100 shadow-sm hover:shadow-2xl transition-all duration-500 overflow-hidden group rounded-[2.5rem] border-b-8 border-b-primary/5">
                    <CardContent className="p-6 sm:p-8 flex flex-col items-center text-center">
                      <div className="w-10 h-10 sm:w-16 sm:h-16 rounded-3xl bg-emerald-50 text-emerald-500 flex items-center justify-center mb-4 sm:mb-6 group-hover:scale-110 transition-transform shadow-sm">
                        <CheckCircle2 className="w-5 h-5 sm:w-10 sm:h-10" />
                      </div>
                      <p className="text-xs sm:text-lg font-black text-slate-900 truncate w-full tracking-tighter">{u.username}</p>
                      <Badge variant="outline" className="text-[8px] sm:text-[10px] text-primary border-primary/20 bg-primary/5 font-black uppercase mt-2 sm:mt-3 px-4">{u.planName}</Badge>
                      <div className="mt-5 sm:mt-8 flex items-center gap-2 text-muted-foreground text-[8px] sm:text-[11px] font-bold uppercase tracking-[0.1em]">
                        <Clock className="w-3.5 h-3.5" />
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

      <footer className="bg-[#0A1128] text-white py-20 sm:py-32 px-4 border-t border-white/5">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-start gap-16 sm:gap-24">
          <div className="space-y-8 max-w-sm">
            <div className="flex items-center gap-4">
              <div className="p-2.5 bg-primary rounded-2xl shadow-2xl">
                <Wifi className="w-7 h-7 text-white" />
              </div>
              <span className="text-3xl font-black font-headline tracking-tighter text-white uppercase">{siteName}</span>
            </div>
            <p className="text-slate-400 text-sm sm:text-lg leading-relaxed font-medium">
              Hệ thống quản lý và truy cập hotspot chuyên nghiệp, an toàn và ổn định qua cổng thanh toán VietQR dành cho MikroTik RouterOS.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-2 gap-16 sm:gap-32">
            <div className="space-y-8">
              <h4 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary">Điều hướng</h4>
              <nav className="flex flex-col gap-5 text-sm sm:text-base font-bold text-slate-400">
                <Link href="#plans" className="hover:text-white transition-colors">Gói cước Wi-Fi</Link>
                <Link href="#renewal" className="hover:text-white transition-colors">Gia hạn sử dụng</Link>
                <Link href="#recent" className="hover:text-white transition-colors">Trạng thái mạng</Link>
              </nav>
            </div>
            <div className="space-y-8">
              <h4 className="text-[10px] font-black uppercase tracking-[0.4em] text-indigo-400">Hỗ trợ 24/7</h4>
              <div className="flex gap-5">
                {systemConfig?.contactPhone && (
                  <a href={`tel:${systemConfig.contactPhone}`} className="w-14 h-14 bg-white/5 rounded-2xl flex items-center justify-center hover:bg-primary transition-all border border-white/10 group shadow-2xl" title="Gọi ngay">
                    <Phone className="w-6 h-6 text-slate-400 group-hover:text-white" />
                  </a>
                )}
                {systemConfig?.zaloPhone && (
                  <a href={`https://zalo.me/${systemConfig.zaloPhone}`} target="_blank" rel="noreferrer" className="w-14 h-14 bg-white/5 rounded-2xl flex items-center justify-center hover:bg-blue-500 transition-all border border-white/10 group shadow-2xl" title="Chat Zalo">
                    <MessageCircle className="w-6 h-6 text-slate-400 group-hover:text-white" />
                  </a>
                )}
                {systemConfig?.facebookUrl && (
                  <a href={systemConfig.facebookUrl} target="_blank" rel="noreferrer" className="w-14 h-14 bg-white/5 rounded-2xl flex items-center justify-center hover:bg-blue-600 transition-all border border-white/10 group shadow-2xl" title="Facebook">
                    <Facebook className="w-6 h-6 text-slate-400 group-hover:text-white" />
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
        
        <div className="max-w-7xl mx-auto mt-24 pt-10 border-t border-white/5 flex flex-col sm:flex-row justify-between items-center gap-6 text-center sm:text-left">
          <p className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-600">© {isMounted ? new Date().getFullYear() : "..."} {siteName}. Secure Network Access.</p>
          <div className="flex items-center gap-8 text-[10px] font-black uppercase tracking-widest text-slate-600">
             <Link href="#" className="hover:text-slate-400 transition-colors">Terms of Service</Link>
             <Link href="#" className="hover:text-slate-400 transition-colors">Privacy Policy</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
