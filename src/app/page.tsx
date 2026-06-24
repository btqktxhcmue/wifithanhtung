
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
import { useFirestore, errorEmitter, FirestorePermissionError } from '@/firebase';
import { collectionGroup, getDocs, query, limit, where } from 'firebase/firestore';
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

        // Fetch Recent Users (10) - Fetch all then sort client-side to avoid Index requirement for collectionGroup
        const recentSnapshot = await getDocs(collectionGroup(db, 'hotspot_users'));
        const users = recentSnapshot.docs
          .map(doc => ({ id: doc.id, ...doc.data() }))
          .filter((u: any) => u.createdAt)
          .sort((a: any, b: any) => {
            const timeA = a.createdAt?.toMillis?.() || 0;
            const timeB = b.createdAt?.toMillis?.() || 0;
            return timeB - timeA;
          })
          .slice(0, 10);
        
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
        if (error.code === 'permission-denied') {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
            path: 'collectionGroup/public-access',
            operation: 'list',
          }));
        }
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
      toast({ variant: "destructive", title: "Lỗi", description: "Không thể thực hiện đăng nhập." });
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
    <div className="flex flex-col min-h-screen bg-background">
      <header className="fixed top-0 w-full z-50 bg-white/80 backdrop-blur-md border-b border-border">
        <div className="container mx-auto px-4 h-20 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-primary/10 rounded-xl">
              <Wifi className="w-6 h-6 text-primary" />
            </div>
            <span className="text-xl font-bold tracking-tight font-headline text-foreground">{siteName}</span>
          </div>
          <nav className="hidden md:flex items-center gap-8 text-sm font-medium">
            <Link href="#plans" className="hover:text-primary transition-colors text-muted-foreground">Gói Cước</Link>
            <Link href="#renewal" className="hover:text-primary transition-colors text-muted-foreground">Gia Hạn</Link>
            <Link href="#recent" className="hover:text-primary transition-colors text-muted-foreground">Kích Hoạt Mới</Link>
          </nav>
          <div className="flex items-center gap-4">
            <Button variant="ghost" asChild>
              <Link href="/admin/login">Quản Trị</Link>
            </Button>
            <Button variant="default" className="hidden sm:flex" asChild>
              <Link href="#plans">Kết Nối Ngay</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-grow pt-20">
        <section className="relative overflow-hidden py-20 lg:py-32 bg-slate-50">
          <div className="container mx-auto px-4 relative z-10">
            <div className="max-w-3xl">
              <div className="flex justify-center lg:justify-start">
                <Badge variant="outline" className="mb-4 py-1 px-4 border-primary/30 text-primary bg-primary/5">
                  Kết Nối Thế Hệ Mới
                </Badge>
              </div>
              <h1 className="text-4xl lg:text-7xl font-bold mb-6 leading-tight font-headline text-foreground text-center lg:text-left">
                Hotspot Tốc Độ Cao <br />
                <span className="text-primary">Mọi Lúc Mọi Nơi</span>
              </h1>
              <p className="text-lg lg:text-xl text-muted-foreground mb-10 max-w-2xl text-center lg:text-left mx-auto lg:mx-0">
                Trải nghiệm Internet liền mạch, an toàn và cực nhanh với {siteName}. 
                Chọn gói cước, thanh toán qua VietQR và truy cập chỉ trong vài giây.
              </p>
              <div className="flex flex-col sm:flex-row gap-4 justify-center lg:justify-start">
                <Button size="lg" className="h-14 px-8 text-lg font-semibold" asChild>
                  <Link href="#plans">Xem Các Gói Cước <ArrowRight className="ml-2 w-5 h-5" /></Link>
                </Button>
                <div className="flex items-center gap-4 text-sm text-muted-foreground bg-white p-4 rounded-xl border border-border shadow-sm">
                  <ShieldCheck className="w-5 h-5 text-primary" />
                  <span>Điểm Truy Cập Đã Xác Thực An Toàn</span>
                </div>
              </div>
            </div>
          </div>
          <div className="absolute top-0 right-0 w-1/2 h-full opacity-30 pointer-events-none hidden lg:block">
            <div className="absolute inset-0 bg-gradient-to-l from-slate-50 to-transparent z-10" />
            <Image 
              src={heroImage.imageUrl} 
              alt={heroImage.description} 
              fill 
              priority
              className="object-cover"
              data-ai-hint={heroImage.imageHint}
            />
          </div>
        </section>

        <section id="plans" className="py-24 bg-background">
          <div className="container mx-auto px-4">
            <div className="text-center mb-16">
              <h2 className="text-3xl lg:text-4xl font-bold mb-4 font-headline text-foreground">Gói Cước Internet</h2>
              <p className="text-muted-foreground max-w-xl mx-auto">
                Giá cả minh bạch, đơn giản cho mọi nhu cầu. Không chi phí ẩn, chỉ có tốc độ.
              </p>
            </div>

            {isLoadingPlans ? (
              <div className="flex justify-center p-12"><Loader2 className="animate-spin text-primary" /></div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                {plans.map((plan) => (
                  <Card key={plan.id} className={`relative flex flex-col border-border bg-white transition-all hover:translate-y-[-8px] hover:shadow-xl ${plan.popular ? 'ring-2 ring-primary border-primary' : ''}`}>
                    {plan.popular && (
                      <div className="absolute -top-4 left-1/2 -translate-x-1/2">
                        <Badge className="bg-primary text-primary-foreground font-bold py-1 px-4 shadow-lg">PHỔ BIẾN NHẤT</Badge>
                      </div>
                    )}
                    <CardHeader>
                      <CardTitle className="text-2xl font-bold font-headline text-foreground">{plan.name}</CardTitle>
                      <CardDescription>{plan.description}</CardDescription>
                    </CardHeader>
                    <CardContent className="flex-grow">
                      <div className="mb-6 flex items-baseline gap-1">
                        <span className="text-4xl font-bold text-primary">{plan.price}</span>
                        <span className="text-muted-foreground text-sm">VNĐ</span>
                      </div>
                      <ul className="space-y-4">
                        <li className="flex items-center gap-3 text-sm text-muted-foreground">
                          <Zap className="w-4 h-4 text-primary" />
                          <span>{plan.speed}</span>
                        </li>
                        <li className="flex items-center gap-3 text-sm text-muted-foreground">
                          <Globe className="w-4 h-4 text-primary" />
                          <span>{plan.duration}</span>
                        </li>
                        <li className="flex items-center gap-3 text-sm text-muted-foreground">
                          <ShieldCheck className="w-4 h-4 text-primary" />
                          <span>{plan.devices || '1 Thiết bị'}</span>
                        </li>
                      </ul>
                    </CardContent>
                    <CardFooter>
                      <Button variant={plan.popular ? 'default' : 'outline'} className="w-full h-12 font-semibold" asChild>
                        <Link href={`/plans/signup?planId=${plan.id}`}>Đăng Ký Ngay</Link>
                      </Button>
                    </CardFooter>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </section>

        <section id="renewal" className="py-24 bg-slate-50">
          <div className="container mx-auto px-4">
            <div className="max-w-xl mx-auto text-center">
              <h2 className="text-3xl font-bold mb-8 font-headline text-foreground">Gia Hạn Tài Khoản</h2>
              <Card className="border-primary/20 shadow-xl bg-white overflow-hidden text-left">
                <CardHeader className="bg-primary/5 text-center py-8">
                  <div className="mx-auto w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center mb-3">
                    <LogIn className="w-6 h-6 text-primary" />
                  </div>
                  <CardTitle className="text-2xl font-bold font-headline">Đăng Nhập Gia Hạn</CardTitle>
                  <CardDescription>Xem ngày hết hạn và mua thêm thời gian sử dụng</CardDescription>
                </CardHeader>
                <CardContent className="pt-8">
                  <form onSubmit={handleRenewalLogin} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="login-user">Tên tài khoản Wi-Fi</Label>
                      <div className="relative">
                        <User className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                        <Input 
                          id="login-user" 
                          placeholder="Ví dụ: khach_01" 
                          className="pl-10 h-11" 
                          value={loginUsername}
                          onChange={(e) => setLoginUsername(e.target.value)}
                          required
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="login-pass">Mật khẩu</Label>
                      <div className="relative">
                        <Lock className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                        <Input 
                          id="login-pass" 
                          type="password" 
                          placeholder="••••••" 
                          className="pl-10 h-11" 
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          required
                        />
                      </div>
                    </div>
                    <Button type="submit" className="w-full h-12 font-bold text-lg" disabled={isLoggingIn}>
                      {isLoggingIn ? <Loader2 className="animate-spin mr-2" /> : <LogIn className="mr-2 w-5 h-5" />}
                      Đăng Nhập Gia Hạn
                    </Button>
                  </form>
                </CardContent>
              </Card>
            </div>
          </div>
        </section>

        <section id="recent" className="py-24 bg-background">
          <div className="container mx-auto px-4">
            <div className="text-center mb-16">
              <div className="flex justify-center mb-4">
                <div className="p-2 bg-emerald-50 rounded-full">
                  <Activity className="w-6 h-6 text-emerald-500" />
                </div>
              </div>
              <h2 className="text-3xl lg:text-4xl font-bold mb-4 font-headline text-foreground">Kích Hoạt Gần Đây</h2>
              <p className="text-muted-foreground max-w-xl mx-auto">
                Thông tin 10 tài khoản Wi-Fi vừa được kích hoạt thành công trên hệ thống.
              </p>
            </div>

            <div className="max-w-4xl mx-auto">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {isLoadingRecent ? (
                  Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="h-20 bg-slate-50 animate-pulse rounded-xl" />
                  ))
                ) : recentUsers.length === 0 ? (
                  <div className="col-span-2 text-center py-10 text-muted-foreground border border-dashed rounded-2xl">
                    Chưa có hoạt động kích hoạt nào gần đây.
                  </div>
                ) : (
                  recentUsers.map((u, idx) => (
                    <Card key={idx} className="bg-white border-slate-100 shadow-sm hover:border-emerald-200 transition-colors">
                      <CardContent className="p-4 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-emerald-50 rounded-full flex items-center justify-center text-emerald-600">
                            <UserCheck className="w-5 h-5" />
                          </div>
                          <div>
                            <p className="font-bold text-slate-800 text-sm">{(u.username || '').substring(0, 3)}***</p>
                            <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground uppercase tracking-widest">
                              <Zap className="w-3 h-3" /> {u.planName}
                            </div>
                          </div>
                        </div>
                        <div className="text-right">
                          <Badge variant="outline" className="bg-emerald-50 text-emerald-600 border-none text-[10px] font-bold">
                            THÀNH CÔNG
                          </Badge>
                          <p className="text-[10px] text-muted-foreground mt-1 flex items-center justify-end gap-1">
                            <Clock className="w-3 h-3" /> 
                            {u.createdAt?.toDate ? formatDistanceToNow(u.createdAt.toDate(), { addSuffix: true, locale: vi }) : 'Vừa xong'}
                          </p>
                        </div>
                      </CardContent>
                    </Card>
                  ))
                )}
              </div>
            </div>
          </div>
        </section>

        <section className="py-24 bg-slate-50">
          <div className="container mx-auto px-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-20 items-center">
              <div className="text-center lg:text-left">
                <h2 className="text-3xl lg:text-4xl font-bold mb-8 font-headline text-foreground">Kết Nối Chỉ Với 3 Bước Đơn Giản</h2>
                <div className="space-y-8 max-w-md mx-auto lg:mx-0">
                  {[
                    { title: 'Chọn Gói Cước', desc: 'Duyệt qua danh sách các gói cước tốc độ cao được thiết kế cho nhu cầu của bạn.' },
                    { title: 'Thanh Toán VietQR Tức Thì', desc: 'Quét mã QR bằng ứng dụng ngân hàng để xác thực thanh toán ngay lập tức.' },
                    { title: 'Kích Hoạt Tự Động', desc: 'Tài khoản hotspot của bạn sẽ được tạo tự động. Chỉ cần đăng nhập và tận hưởng!' },
                  ].map((step, idx) => (
                    <div key={idx} className="flex gap-6 text-left">
                      <div className="flex-shrink-0 w-12 h-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center font-bold text-primary">
                        {idx + 1}
                      </div>
                      <div>
                        <h3 className="text-xl font-bold mb-2 font-headline text-foreground">{step.title}</h3>
                        <p className="text-muted-foreground">{step.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="relative aspect-video rounded-3xl overflow-hidden border border-border shadow-2xl">
                <Image 
                  src="https://picsum.photos/seed/setup/800/600" 
                  alt="Cách hoạt động" 
                  fill 
                  className="object-cover"
                  data-ai-hint="network setup"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-white/90 to-transparent flex items-end p-8">
                  <div className="bg-white/90 backdrop-blur-md p-4 rounded-2xl border border-border shadow-sm">
                    <div className="flex items-center gap-3 mb-2">
                      <CheckCircle2 className="w-5 h-5 text-primary" />
                      <span className="font-semibold text-foreground">Cấp Phát Tự Động</span>
                    </div>
                    <p className="text-xs text-muted-foreground">Tích hợp MikroTik API thời gian thực đảm bảo truy cập ngay sau khi thanh toán.</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-white border-t border-border py-12">
        <div className="container mx-auto px-4">
          <div className="flex flex-col md:flex-row justify-between items-center gap-8">
            <div className="flex items-center gap-2">
              <Wifi className="w-6 h-6 text-primary" />
              <span className="text-xl font-bold tracking-tight font-headline text-foreground">{siteName}</span>
            </div>
            <div className="text-sm text-muted-foreground">
              © {new Date().getFullYear()} {siteName}. Vận hành bởi MikroTik RouterOS.
            </div>
            <div className="flex gap-6">
              <Link href="#" className="text-muted-foreground hover:text-primary transition-colors">Quyền riêng tư</Link>
              <Link href="#" className="text-muted-foreground hover:text-primary transition-colors">Điều khoản</Link>
              <Link href="#" className="text-muted-foreground hover:text-primary transition-colors">Liên hệ</Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
