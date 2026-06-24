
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

        // Fetch Recent Users - Sử dụng chỉ mục COLLECTION_GROUP_DESC cho hotspot_users/createdAt
        const recentQuery = query(
          collectionGroup(db, 'hotspot_users'), 
          orderBy('createdAt', 'desc'), 
          limit(10)
        );
        const recentSnapshot = await getDocs(recentQuery);
        const users = recentSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setRecentUsers(users);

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
      toast({ variant: "destructive", title: "Lỗi", description: "Không thể thực hiện đăng nhập. Vui lòng kiểm tra chỉ mục Firestore." });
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
    <div className="flex flex-col min-h-screen bg-white text-slate-900 overflow-x-hidden">
      {/* Header */}
      <header className="fixed top-0 w-full z-50 bg-white/90 backdrop-blur-md border-b border-slate-100 transition-all">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-primary/10 rounded-2xl shadow-sm">
              <Wifi className="w-7 h-7 text-primary" />
            </div>
            <span className="text-2xl font-bold tracking-tight font-headline text-slate-800">{siteName}</span>
          </div>
          <nav className="hidden lg:flex items-center gap-10 text-[15px] font-semibold">
            <Link href="#plans" className="text-slate-600 hover:text-primary transition-colors">Gói Cước</Link>
            <Link href="#renewal" className="text-slate-600 hover:text-primary transition-colors">Gia Hạn</Link>
            <Link href="#recent" className="text-slate-600 hover:text-primary transition-colors">Hoạt Động</Link>
          </nav>
          <div className="flex items-center gap-4">
            <Button variant="ghost" asChild className="font-semibold text-slate-600">
              <Link href="/admin/login">Admin</Link>
            </Button>
            <Button variant="default" className="hidden md:flex rounded-xl font-bold px-6 py-6 shadow-lg shadow-primary/25" asChild>
              <Link href="#plans">Kết Nối Ngay</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-grow pt-20">
        {/* Hero Section */}
        <section className="relative overflow-hidden pt-16 pb-24 lg:pt-32 lg:pb-40 bg-gradient-to-br from-slate-50 to-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
              <div className="text-center lg:text-left space-y-8 animate-in fade-in slide-in-from-left duration-700">
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/5 border border-primary/20 text-primary font-bold text-sm">
                  <Activity className="w-4 h-4" /> Internet Tốc Độ Cao Cho Mọi Nhà
                </div>
                <h1 className="text-5xl lg:text-7xl font-black text-slate-900 leading-[1.1] font-headline">
                  Wi-Fi <span className="text-primary italic">Cực Nhanh</span><br />
                  Chỉ Với Một Chạm
                </h1>
                <p className="text-xl text-slate-600 leading-relaxed max-w-xl mx-auto lg:mx-0">
                  Hệ thống hotspot chuyên nghiệp, an toàn và ổn định. Đăng ký tài khoản, thanh toán VietQR và truy cập Internet tốc độ cao ngay lập tức.
                </p>
                <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-4">
                  <Button size="lg" className="h-16 px-10 text-lg font-bold rounded-2xl w-full sm:w-auto shadow-xl shadow-primary/30" asChild>
                    <Link href="#plans">Bắt Đầu Sử Dụng <ArrowRight className="ml-2 w-5 h-5" /></Link>
                  </Button>
                  <div className="flex items-center gap-3 px-6 py-4 rounded-2xl bg-white border border-slate-100 shadow-sm">
                    <ShieldCheck className="w-6 h-6 text-emerald-500" />
                    <span className="text-sm font-semibold text-slate-600">Đã Xác Thực An Toàn</span>
                  </div>
                </div>
              </div>

              <div className="relative hidden lg:block animate-in fade-in zoom-in duration-1000">
                <div className="absolute -top-10 -right-10 w-72 h-72 bg-primary/10 rounded-full blur-3xl" />
                <div className="absolute -bottom-10 -left-10 w-72 h-72 bg-blue-400/10 rounded-full blur-3xl" />
                <div className="relative z-10 rounded-[2.5rem] overflow-hidden shadow-2xl border-8 border-white">
                  <Image 
                    src={heroImage.imageUrl} 
                    alt={heroImage.description} 
                    width={800}
                    height={600}
                    className="object-cover transition-transform duration-700 hover:scale-105"
                    data-ai-hint={heroImage.imageHint}
                  />
                </div>
                <div className="absolute bottom-8 right-8 z-20 bg-white/90 backdrop-blur px-6 py-4 rounded-2xl shadow-xl border border-white/50 animate-bounce">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-emerald-500 rounded-lg">
                      <Zap className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-500 uppercase">Tốc độ thực tế</p>
                      <p className="text-lg font-black text-slate-800">100+ Mbps</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Plans Section */}
        <section id="plans" className="py-32 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center space-y-4 mb-20">
              <h2 className="text-4xl lg:text-5xl font-black text-slate-900 font-headline">Bảng Giá Gói Cước</h2>
              <p className="text-slate-500 max-w-2xl mx-auto text-lg">
                Chúng tôi cung cấp đa dạng các gói cước linh hoạt phù hợp với nhu cầu từ sinh viên đến doanh nghiệp.
              </p>
            </div>

            {isLoadingPlans ? (
              <div className="flex justify-center p-20"><Loader2 className="animate-spin text-primary w-10 h-10" /></div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-10">
                {plans.map((plan) => (
                  <Card key={plan.id} className={`group relative flex flex-col border-slate-100 bg-white shadow-lg transition-all duration-300 hover:shadow-2xl hover:-translate-y-3 rounded-3xl overflow-hidden ${plan.popular ? 'ring-4 ring-primary/20 border-primary' : ''}`}>
                    {plan.popular && (
                      <div className="absolute top-0 right-0">
                        <div className="bg-primary text-white font-black text-[10px] uppercase tracking-tighter px-6 py-1.5 rotate-45 translate-x-[28px] translate-y-[15px] shadow-lg">Hot</div>
                      </div>
                    )}
                    <CardHeader className="pt-10 pb-6 text-center lg:text-left">
                      <CardTitle className="text-2xl font-black text-slate-800">{plan.name}</CardTitle>
                      <CardDescription className="text-slate-400 font-medium">{plan.description || "Internet tốc độ cao, không giới hạn dung lượng."}</CardDescription>
                    </CardHeader>
                    <CardContent className="flex-grow space-y-8 px-8">
                      <div className="flex items-baseline justify-center lg:justify-start gap-2">
                        <span className="text-5xl font-black text-primary">{plan.price}</span>
                        <span className="text-slate-400 font-bold">VNĐ</span>
                      </div>
                      <div className="h-px bg-slate-50 w-full" />
                      <ul className="space-y-5">
                        <li className="flex items-center gap-4 text-slate-600 font-semibold justify-center lg:justify-start">
                          <div className="p-1.5 bg-primary/10 rounded-lg"><Zap className="w-4 h-4 text-primary" /></div>
                          <span>Tốc độ: <span className="text-slate-900">{plan.speed}</span></span>
                        </li>
                        <li className="flex items-center gap-4 text-slate-600 font-semibold justify-center lg:justify-start">
                          <div className="p-1.5 bg-primary/10 rounded-lg"><Clock className="w-4 h-4 text-primary" /></div>
                          <span>Thời gian: <span className="text-slate-900">{plan.duration}</span></span>
                        </li>
                        <li className="flex items-center gap-4 text-slate-600 font-semibold justify-center lg:justify-start">
                          <div className="p-1.5 bg-primary/10 rounded-lg"><ShieldCheck className="w-4 h-4 text-primary" /></div>
                          <span>Thiết bị: <span className="text-slate-900">{plan.devices || '1 Thiết bị'}</span></span>
                        </li>
                      </ul>
                    </CardContent>
                    <CardFooter className="p-8">
                      <Button variant={plan.popular ? 'default' : 'outline'} className="w-full h-14 rounded-2xl font-black text-lg shadow-md transition-all group-hover:scale-[1.02]" asChild>
                        <Link href={`/plans/signup?planId=${plan.id}`}>Đăng Ký Ngay</Link>
                      </Button>
                    </CardFooter>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Renewal Section */}
        <section id="renewal" className="py-32 bg-slate-50">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-20 items-center">
              <div className="space-y-8 text-center lg:text-left order-2 lg:order-1">
                <h2 className="text-4xl lg:text-6xl font-black text-slate-900 font-headline leading-tight">Bạn Đã Có<br /><span className="text-primary">Tài Khoản?</span></h2>
                <p className="text-xl text-slate-600 leading-relaxed">
                  Đăng nhập để xem thời gian sử dụng còn lại, lịch sử giao dịch và mua thêm các gói gia hạn với ưu đãi đặc biệt dành cho khách hàng thân thiết.
                </p>
                <div className="flex items-center gap-6 justify-center lg:justify-start text-slate-400">
                  <div className="flex flex-col items-center lg:items-start">
                    <span className="text-3xl font-black text-slate-800">10k+</span>
                    <span className="text-xs font-bold uppercase tracking-widest">Khách hàng</span>
                  </div>
                  <div className="w-px h-10 bg-slate-200" />
                  <div className="flex flex-col items-center lg:items-start">
                    <span className="text-3xl font-black text-slate-800">24/7</span>
                    <span className="text-xs font-bold uppercase tracking-widest">Hỗ trợ</span>
                  </div>
                </div>
              </div>

              <div className="order-1 lg:order-2">
                <Card className="border-none shadow-2xl rounded-[2.5rem] bg-white overflow-hidden">
                  <CardHeader className="bg-primary p-10 text-center">
                    <div className="mx-auto w-16 h-16 bg-white/20 rounded-2xl flex items-center justify-center mb-4">
                      <LogIn className="w-8 h-8 text-white" />
                    </div>
                    <CardTitle className="text-2xl font-black text-white">Đăng Nhập Gia Hạn</CardTitle>
                    <CardDescription className="text-white/80 font-medium">Truy cập trang cá nhân của bạn</CardDescription>
                  </CardHeader>
                  <CardContent className="p-10">
                    <form onSubmit={handleRenewalLogin} className="space-y-6">
                      <div className="space-y-2">
                        <Label htmlFor="login-user" className="font-bold text-slate-700">Tên tài khoản Wi-Fi</Label>
                        <div className="relative">
                          <User className="absolute left-4 top-3.5 w-5 h-5 text-slate-400" />
                          <Input 
                            id="login-user" 
                            placeholder="Ví dụ: khach_01" 
                            className="pl-12 h-14 rounded-xl bg-slate-50 border-slate-100" 
                            value={loginUsername}
                            onChange={(e) => setLoginUsername(e.target.value)}
                            required
                          />
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="login-pass" className="font-bold text-slate-700">Mật khẩu</Label>
                        <div className="relative">
                          <Lock className="absolute left-4 top-3.5 w-5 h-5 text-slate-400" />
                          <Input 
                            id="login-pass" 
                            type="password" 
                            placeholder="••••••" 
                            className="pl-12 h-14 rounded-xl bg-slate-50 border-slate-100" 
                            value={loginPassword}
                            onChange={(e) => setLoginPassword(e.target.value)}
                            required
                          />
                        </div>
                      </div>
                      <Button type="submit" className="w-full h-16 rounded-2xl font-black text-lg shadow-xl shadow-primary/25" disabled={isLoggingIn}>
                        {isLoggingIn ? <Loader2 className="animate-spin mr-2 h-6 w-6" /> : <LogIn className="mr-2 w-6 h-6" />}
                        Vào Trang Gia Hạn
                      </Button>
                    </form>
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        </section>

        {/* Recent Activity Section */}
        <section id="recent" className="py-32 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center space-y-4 mb-20">
              <div className="inline-flex p-3 bg-emerald-50 rounded-2xl text-emerald-500 mb-4">
                <Activity className="w-8 h-8" />
              </div>
              <h2 className="text-4xl lg:text-5xl font-black text-slate-900 font-headline">Hoạt Động Gần Đây</h2>
              <p className="text-slate-500 max-w-xl mx-auto text-lg">
                Minh bạch và thời gian thực. Cập nhật mới nhất các tài khoản vừa được kích hoạt thành công.
              </p>
            </div>

            <div className="max-w-5xl mx-auto">
              {isLoadingRecent ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="h-24 bg-slate-50 animate-pulse rounded-[1.5rem]" />
                  ))}
                </div>
              ) : recentUsers.length === 0 ? (
                <div className="text-center py-24 text-slate-400 border-2 border-dashed border-slate-100 rounded-[2.5rem]">
                  Chưa có hoạt động kích hoạt nào gần đây. Hãy là người đầu tiên!
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {recentUsers.map((u, idx) => (
                    <div key={idx} className="group flex items-center justify-between p-6 rounded-[1.5rem] bg-white border border-slate-100 shadow-sm hover:border-emerald-200 hover:shadow-lg transition-all duration-300">
                      <div className="flex items-center gap-5">
                        <div className="w-14 h-14 bg-emerald-50 rounded-2xl flex items-center justify-center text-emerald-500 group-hover:bg-emerald-500 group-hover:text-white transition-colors duration-300">
                          <UserCheck className="w-7 h-7" />
                        </div>
                        <div>
                          <p className="font-black text-slate-800 text-lg">{(u.username || '').substring(0, 3)}***</p>
                          <div className="flex items-center gap-2 text-xs font-bold text-slate-400 uppercase tracking-widest mt-1">
                            <Zap className="w-3.5 h-3.5 text-primary" /> {u.planName}
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                        <Badge variant="outline" className="bg-emerald-50 text-emerald-600 border-none px-3 py-1 font-black text-[10px] tracking-tighter">
                          THÀNH CÔNG
                        </Badge>
                        <p className="text-[10px] font-bold text-slate-400 mt-2 flex items-center justify-end gap-1.5 uppercase">
                          <Clock className="w-3.5 h-3.5" /> 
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
      <footer className="bg-slate-900 text-white py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row justify-between items-center gap-12">
            <div className="flex flex-col items-center md:items-start gap-4 text-center md:text-left">
              <div className="flex items-center gap-3">
                <Wifi className="w-10 h-10 text-primary" />
                <span className="text-3xl font-black tracking-tight font-headline">{siteName}</span>
              </div>
              <p className="text-slate-400 max-w-xs font-medium">Giải pháp kết nối Internet hotspot hàng đầu, vận hành bởi công nghệ MikroTik tiên tiến.</p>
            </div>
            <div className="flex gap-10 text-sm font-bold uppercase tracking-widest text-slate-400">
              <Link href="#" className="hover:text-white transition-colors">Về chúng tôi</Link>
              <Link href="#" className="hover:text-white transition-colors">Điều khoản</Link>
              <Link href="#" className="hover:text-white transition-colors">Bảo mật</Link>
            </div>
            <div className="text-sm font-bold text-slate-500">
              © {new Date().getFullYear()} {siteName}. All Rights Reserved.
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
