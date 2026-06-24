
"use client";

import { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Wifi, Zap, Activity, Loader2, LogIn, Clock, CheckCircle2, ChevronRight, Users, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PlaceHolderImages } from '@/app/lib/placeholder-images';
import { useFirestore } from '@/firebase';
import { collectionGroup, getDocs, query, limit, where, orderBy, onSnapshot } from 'firebase/firestore';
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
  const [systemConfig, setSystemConfig] = useState<any>(null);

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
        setPlans(querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));

        // Fetch Site Config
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
      } finally {
        setIsLoadingPlans(false);
      }
    }
    fetchData();

    // Listen for recent users (Realtime) - Hiển thị 20 người dùng vừa kích hoạt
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
          console.error("Recent Users Error (Possible Index Issue):", error);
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
      // Tối ưu truy vấn: Tìm theo username trước để tránh yêu cầu composite index phức tạp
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

      // Kiểm tra mật khẩu trong mã nguồn để đảm bảo an toàn và linh hoạt
      if (userData.password !== loginPassword) {
        toast({
          variant: "destructive",
          title: "Đăng nhập thất bại",
          description: "Mật khẩu không chính xác. Vui lòng thử lại."
        });
        setIsLoggingIn(false);
        return;
      }

      // Lấy adminId từ đường dẫn tài liệu (path: admins/ADMIN_ID/hotspot_users/USER_ID)
      const pathParts = userDoc.ref.path.split('/');
      const adminId = pathParts[1];
      
      toast({ title: "Thành công", description: "Đang chuyển đến trang cá nhân của bạn..." });
      router.push(`/plans/renew?username=${loginUsername}&adminId=${adminId}&userId=${userDoc.id}`);
      
    } catch (error: any) {
      console.error("Auth Error:", error);
      toast({ 
        variant: "destructive", 
        title: "Lỗi hệ thống", 
        description: error.message?.includes('index') 
          ? "Hệ thống đang đồng bộ dữ liệu. Vui lòng thử lại sau 1 phút." 
          : "Không thể xác thực tài khoản. Vui lòng kiểm tra lại thông tin." 
      });
    } finally {
      setIsLoggingIn(false);
    }
  };

  const images = Array.isArray(PlaceHolderImages) ? PlaceHolderImages : [];
  
  // Ưu tiên dùng heroImageUrl từ config hệ thống nếu có
  const heroImage = systemConfig?.heroImageUrl ? { imageUrl: systemConfig.heroImageUrl, description: 'Hero Image', imageHint: '' } : (images.find(img => img.id === 'hero-wifi') || {
    imageUrl: 'https://picsum.photos/seed/wifi/1200/800',
    description: 'Hotspot Connection',
    imageHint: 'wifi router'
  });

  return (
    <div className="flex flex-col min-h-screen bg-[#FDFDFF] text-slate-900">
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
            <Link href="#recent" className="text-slate-500 hover:text-primary transition-all">Vừa Kích Hoạt</Link>
          </nav>
          <div className="flex items-center gap-4">
            <Link href="/admin/login" className="text-sm font-semibold text-slate-500 hover:text-primary transition-colors px-3 py-2">Admin</Link>
            <Button className="rounded-xl font-bold shadow-lg" asChild>
              <Link href="#plans">Bắt Đầu</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-grow pt-20">
        {/* Hero Section */}
        <section className="relative py-20 lg:py-28 overflow-hidden">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
              <div className="relative group flex flex-col items-center h-full">
                <div className="absolute -inset-2 bg-gradient-to-r from-primary/40 to-indigo-500/40 rounded-[2.5rem] blur-2xl opacity-60" />
                <Card className="relative bg-white/95 backdrop-blur p-12 rounded-[2.5rem] border-none shadow-2xl flex flex-col justify-center items-center text-center w-full flex-grow">
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary/10 text-primary font-bold text-xs uppercase tracking-wider mb-6">
                    <Activity className="w-3 h-3" /> Wi-Fi Thế Hệ Mới
                  </div>
                  <h1 className="text-4xl lg:text-5xl font-black text-slate-900 leading-tight font-headline mb-6">
                    Kết Nối <span className="text-primary">Tốc Độ Cao</span><br />
                    Chỉ Với Một Lần Quét
                  </h1>
                  <p className="text-lg text-slate-500 leading-relaxed max-w-lg">
                    {systemConfig?.welcomeMessage || "Dịch vụ Wi-Fi Hotspot tự động, ổn định và bảo mật. Đăng ký nhanh chóng qua VietQR để tận hưởng internet không giới hạn."}
                  </p>
                </Card>
              </div>

              <div className="relative rounded-[2.5rem] overflow-hidden shadow-2xl border-4 border-white h-full min-h-[450px]">
                <Image src={heroImage.imageUrl} alt={heroImage.description} fill className="object-cover" />
              </div>
            </div>
          </div>
        </section>

        {/* Plans Section */}
        <section id="plans" className="py-24 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center space-y-4 mb-16">
              <h2 className="text-3xl lg:text-4xl font-bold text-slate-900 font-headline">Gói Cước Truy Cập</h2>
              <p className="text-slate-500 max-w-2xl mx-auto">Thanh toán tự động qua VietQR - Nhận tài khoản sau 30 giây.</p>
            </div>

            {isLoadingPlans ? (
              <div className="flex justify-center p-20"><Loader2 className="animate-spin text-primary w-8 h-8" /></div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                {plans.map((plan) => (
                  <Card key={plan.id} className={`flex flex-col border-slate-100 bg-white hover:shadow-2xl transition-all duration-500 rounded-[2rem] overflow-hidden ${plan.popular ? 'ring-2 ring-primary ring-offset-4' : 'shadow-sm'}`}>
                    <CardHeader className="pt-8 pb-4 text-center">
                      <div className="flex justify-center mb-2">
                        {plan.popular && <Badge className="bg-primary text-white font-bold">HOT</Badge>}
                      </div>
                      <CardTitle className="text-xl font-bold">{plan.name}</CardTitle>
                      <CardDescription className="line-clamp-2">{plan.description || "Internet ổn định."}</CardDescription>
                    </CardHeader>
                    <CardContent className="flex-grow space-y-6 px-8 text-center">
                      <div className="flex items-baseline justify-center gap-1">
                        <span className="text-4xl font-black text-slate-900">{plan.price}</span>
                        <span className="text-slate-400 font-bold text-sm">VNĐ</span>
                      </div>
                      <ul className="space-y-3 text-left">
                        <li className="flex items-center gap-3 text-slate-600 font-medium text-sm">
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" /> <span>Tốc độ: <strong>{plan.speed}</strong></span>
                        </li>
                        <li className="flex items-center gap-3 text-slate-600 font-medium text-sm">
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" /> <span>Thời hạn: <strong>{plan.duration}</strong></span>
                        </li>
                      </ul>
                    </CardContent>
                    <CardFooter className="p-8 pt-4">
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
        <section id="renewal" className="py-24 bg-slate-50 overflow-hidden border-t border-slate-100">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
              <div className="relative group flex flex-col items-center h-full">
                <div className="absolute -inset-2 bg-gradient-to-r from-indigo-500/30 to-primary/30 rounded-[2.5rem] blur-2xl opacity-60" />
                <Card className="relative bg-white/95 backdrop-blur p-12 rounded-[2.5rem] border-none shadow-2xl flex flex-col justify-center items-center text-center w-full flex-grow">
                  <h2 className="text-3xl lg:text-5xl font-bold text-slate-900 font-headline mb-6">Gia Hạn <span className="text-primary">Tài Khoản</span></h2>
                  <p className="text-lg text-slate-500 leading-relaxed max-w-md mb-8">
                    Kiểm tra thời gian sử dụng và gia hạn tài khoản chỉ với vài thao tác. Hệ thống tự động cộng dồn thời gian cho bạn.
                  </p>
                  <div className="grid grid-cols-2 gap-12 pt-4">
                    <div className="text-center"><p className="text-3xl font-bold text-primary">10k+</p><p className="text-xs text-slate-400 font-bold uppercase">Users</p></div>
                    <div className="text-center"><p className="text-3xl font-bold text-primary">24/7</p><p className="text-xs text-slate-400 font-bold uppercase">Uptime</p></div>
                  </div>
                </Card>
              </div>

              <Card className="relative rounded-[2.5rem] bg-white p-8 shadow-2xl h-full flex flex-col justify-center">
                <div className="bg-primary/5 p-8 rounded-[2rem] text-center mb-8 border border-primary/10">
                  <LogIn className="w-8 h-8 text-primary mx-auto mb-3" />
                  <h3 className="text-xl font-bold">Tra Cứu & Gia Hạn</h3>
                </div>
                <form onSubmit={handleRenewalLogin} className="space-y-6">
                  <div className="space-y-2">
                    <Input placeholder="Tên đăng nhập" className="h-12 rounded-xl" value={loginUsername} onChange={(e) => setLoginUsername(e.target.value)} required />
                  </div>
                  <div className="space-y-2">
                    <Input type="password" placeholder="Mật khẩu" className="h-12 rounded-xl" value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} required />
                  </div>
                  <Button type="submit" className="w-full h-12 rounded-xl font-bold" disabled={isLoggingIn}>
                    {isLoggingIn ? <Loader2 className="animate-spin" /> : "Vào Trang Gia Hạn"}
                  </Button>
                </form>
              </Card>
            </div>
          </div>
        </section>

        {/* Recent Activity Section - Bottom - Hiển thị 20 người dùng vừa kích hoạt, 2 cột trên mobile */}
        <section id="recent" className="py-20 bg-white border-t border-slate-100">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center space-y-3 mb-12">
              <div className="flex items-center justify-center gap-2 text-primary font-bold text-sm uppercase tracking-widest">
                <Users className="w-4 h-4" /> Hoạt động gần đây
              </div>
              <h2 className="text-3xl font-bold font-headline">Vừa kích hoạt thành công</h2>
              <p className="text-muted-foreground">Tài khoản được hệ thống tự động mở sau khi nhận được thanh toán</p>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {isLoadingRecent ? (
                <div className="col-span-full flex justify-center py-10"><Loader2 className="animate-spin text-primary" /></div>
              ) : recentUsers.length === 0 ? (
                <div className="col-span-full text-center py-10 text-muted-foreground">Chưa có hoạt động mới nào.</div>
              ) : (
                recentUsers.map((u, idx) => (
                  <Card key={idx} className="bg-white border-slate-100 shadow-sm hover:shadow-md transition-all overflow-hidden group">
                    <CardContent className="p-4 flex flex-col items-center text-center">
                      <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-500 flex items-center justify-center mb-3 group-hover:scale-110 transition-transform">
                        <CheckCircle2 className="w-5 h-5" />
                      </div>
                      <p className="text-sm font-bold text-slate-800 truncate w-full">{u.username}</p>
                      <p className="text-[10px] text-primary font-bold uppercase mt-1">{u.planName}</p>
                      <div className="mt-3 flex items-center gap-1.5 text-muted-foreground text-[10px] font-medium">
                        <Clock className="w-3 h-3" />
                        {u.createdAt?.toDate ? formatDistanceToNow(u.createdAt.toDate(), { addSuffix: true, locale: vi }) : 'vừa xong'}
                      </div>
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-slate-900 text-white py-12 text-center">
        <p>© {new Date().getFullYear()} {siteName}. WiFiLink Pro Solution.</p>
      </footer>
    </div>
  );
}
