
"use client";

import { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Wifi, ShieldCheck, Zap, Globe, ArrowRight, CheckCircle2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { PlaceHolderImages } from '@/app/lib/placeholder-images';
import { useFirestore, errorEmitter, FirestorePermissionError } from '@/firebase';
import { collectionGroup, getDocs, query, limit } from 'firebase/firestore';

export default function LandingPage() {
  const { db } = useFirestore();
  const [plans, setPlans] = useState<any[]>([]);
  const [isLoadingPlans, setIsLoadingPlans] = useState(true);
  const [siteName, setSiteName] = useState('Hotspot Manager');

  useEffect(() => {
    async function fetchData() {
      if (!db) return;
      try {
        // Fetch Plans via Collection Group
        const plansQuery = collectionGroup(db, 'plans');
        const querySnapshot = await getDocs(plansQuery);
        const planList = querySnapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));
        setPlans(planList);

        // Fetch Site Config via Collection Group
        const systemQuery = query(collectionGroup(db, 'settings'), limit(10));
        const systemSnapshot = await getDocs(systemQuery);
        const systemDoc = systemSnapshot.docs.find(d => d.id === 'system');
        if (systemDoc) {
          setSiteName(systemDoc.data().siteName || 'Hotspot Manager');
        }
      } catch (error: any) {
        // Chỉ emit lỗi nếu thực sự là lỗi quyền hạn và không phải do dữ liệu trống
        if (error.code === 'permission-denied') {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
            path: 'collectionGroup/public-data',
            operation: 'list',
          }));
        }
      } finally {
        setIsLoadingPlans(false);
      }
    }
    fetchData();
  }, [db]);

  const images = Array.isArray(PlaceHolderImages) ? PlaceHolderImages : [];
  const heroImage = images.find(img => img.id === 'hero-wifi') || {
    imageUrl: 'https://picsum.photos/seed/wifi/1200/800',
    description: 'Hotspot Connection',
    imageHint: 'wifi router'
  };

  return (
    <div className="flex flex-col min-h-screen bg-background">
      {/* Header */}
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
            <Link href="#how-it-works" className="hover:text-primary transition-colors text-muted-foreground">Cách Hoạt Động</Link>
            <Link href="#support" className="hover:text-primary transition-colors text-muted-foreground">Hỗ Trợ</Link>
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
        {/* Hero Section */}
        <section className="relative overflow-hidden py-20 lg:py-32 bg-slate-50">
          <div className="container mx-auto px-4 relative z-10">
            <div className="max-w-3xl">
              <Badge variant="outline" className="mb-4 py-1 px-4 border-primary/30 text-primary bg-primary/5">
                Kết Nối Thế Hệ Mới
              </Badge>
              <h1 className="text-5xl lg:text-7xl font-bold mb-6 leading-tight font-headline text-foreground">
                Hotspot Tốc Độ Cao <br />
                <span className="text-primary">Mọi Lúc Mọi Nơi</span>
              </h1>
              <p className="text-xl text-muted-foreground mb-10 max-w-2xl">
                Trải nghiệm Internet liền mạch, an toàn và cực nhanh với {siteName}. 
                Chọn gói cước, thanh toán qua VietQR và truy cập chỉ trong vài giây.
              </p>
              <div className="flex flex-col sm:flex-row gap-4">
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

        {/* Plans Section */}
        <section id="plans" className="py-24 bg-background">
          <div className="container mx-auto px-4">
            <div className="text-center mb-16">
              <h2 className="text-3xl lg:text-4xl font-bold mb-4 font-headline text-foreground">Chọn Gói Cước Internet</h2>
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
            
            {!isLoadingPlans && plans.length === 0 && (
              <div className="text-center py-12 border border-dashed rounded-2xl border-border text-muted-foreground">
                Đang cập nhật các gói cước mới nhất...
              </div>
            )}
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" className="py-24 bg-slate-50">
          <div className="container mx-auto px-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-20 items-center">
              <div>
                <h2 className="text-3xl lg:text-4xl font-bold mb-8 font-headline text-foreground">Kết Nối Chỉ Với 3 Bước Đơn Giản</h2>
                <div className="space-y-8">
                  {[
                    { title: 'Chọn Gói Cước', desc: 'Duyệt qua danh sách các gói cước tốc độ cao được thiết kế cho nhu cầu của bạn.' },
                    { title: 'Thanh Toán VietQR Tức Thì', desc: 'Quét mã QR bằng ứng dụng ngân hàng để xác thực thanh toán ngay lập tức.' },
                    { title: 'Kích Hoạt Tự Động', desc: 'Tài khoản hotspot của bạn sẽ được tạo tự động. Chỉ cần đăng nhập và tận hưởng!' },
                  ].map((step, idx) => (
                    <div key={idx} className="flex gap-6">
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

      {/* Footer */}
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
