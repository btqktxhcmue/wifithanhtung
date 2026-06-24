
"use client";

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { User, Lock, ChevronLeft, Wifi, MapPin, Loader2, Calendar, UserCircle, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useFirestore, errorEmitter, FirestorePermissionError } from '@/firebase';
import { collectionGroup, getDocs, query, limit } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';

export default function SignupPage() {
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
        const routerList = routerSnapshot.docs.map(doc => {
          const pathParts = doc.ref.path.split('/');
          const adminId = pathParts[1];
          return { id: doc.id, adminId, ...doc.data() };
        });
        setRouters(routerList);
        if (routerList.length > 0) setSelectedRouterId(routerList[0].id);

        const planSnapshot = await getDocs(collectionGroup(db, 'plans'));
        const planList = planSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setPlans(planList);
        if (!selectedPlanId && planList.length > 0) setSelectedPlanId(planList[0].id);

        const systemQuery = query(collectionGroup(db, 'settings'), limit(5));
        const systemSnapshot = await getDocs(systemQuery);
        const systemDoc = systemSnapshot.docs.find(d => d.id === 'system');
        if (systemDoc) {
          setSiteName(systemDoc.data().siteName || 'Hotspot Manager');
        }

      } catch (error: any) {
        if (error.code === 'permission-denied') {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
            path: 'collectionGroup/routers-plans',
            operation: 'list',
          }));
        }
      } finally {
        setIsFetchingData(false);
      }
    }
    fetchData();
  }, [db]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (password !== confirmPassword) {
      toast({
        variant: "destructive",
        title: "Lỗi mật khẩu",
        description: "Mật khẩu xác nhận không trùng khớp. Vui lòng kiểm tra lại."
      });
      return;
    }

    setIsLoading(true);
    
    const selectedRouter = routers.find(r => r.id === selectedRouterId);
    const selectedPlan = plans.find(p => p.id === selectedPlanId);
    
    if (!selectedRouter || !selectedPlan) {
      setIsLoading(false);
      return;
    }

    const basePrice = parseInt(selectedPlan.price.replace(/\D/g, '')) || 0;
    const totalPrice = basePrice * parseInt(selectedMonths);

    const queryParams = new URLSearchParams({
      planId: selectedPlanId,
      amount: totalPrice.toString(),
      months: selectedMonths,
      username,
      fullName,
      adminId: selectedRouter.adminId,
      routerId: selectedRouterId,
      password 
    }).toString();

    setTimeout(() => {
      setIsLoading(false);
      router.push(`/payment?${queryParams}`);
    }, 1000);
  };

  const currentPlan = plans.find(p => p.id === selectedPlanId);

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-background">
      <div className="absolute top-8 left-8">
        <Button variant="ghost" asChild>
          <Link href="/#plans" className="flex items-center gap-2">
            <ChevronLeft className="w-4 h-4" /> Quay lại Trang chủ
          </Link>
        </Button>
      </div>

      <Card className="w-full max-w-md bg-card/40 border-white/5 backdrop-blur-lg">
        <CardHeader className="text-center">
          <div className="mx-auto w-12 h-12 bg-primary/20 rounded-2xl flex items-center justify-center mb-4">
            <Wifi className="w-6 h-6 text-primary" />
          </div>
          <CardTitle className="text-2xl font-bold font-headline">Đăng Ký Truy Cập</CardTitle>
          <CardDescription>
            Tạo tài khoản tại <span className="text-primary font-bold">{siteName}</span>
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isFetchingData ? (
            <div className="flex items-center justify-center p-8"><Loader2 className="animate-spin" /></div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Plan Badge Info */}
              <div className="p-3 rounded-lg bg-primary/5 border border-primary/10 text-center">
                <p className="text-xs text-muted-foreground mb-1 uppercase tracking-tighter">Gói cước đang chọn</p>
                <p className="font-bold text-slate-800">{currentPlan?.name || 'Đang chọn...'}</p>
              </div>

              {/* Lựa chọn Router */}
              {routers.length > 1 && (
                <div className="space-y-2">
                  <Label className="flex items-center gap-2 text-xs text-muted-foreground uppercase tracking-wider">
                    <MapPin className="w-3.5 h-3.5 text-accent" /> Chọn địa điểm
                  </Label>
                  <RadioGroup value={selectedRouterId} onValueChange={setSelectedRouterId} className="grid gap-2">
                    {routers.map((router) => (
                      <div key={router.id} className="flex items-center space-x-2 p-3 rounded-lg bg-white/5 border border-white/5 hover:border-primary/20 transition-all cursor-pointer">
                        <RadioGroupItem value={router.id} id={`router-${router.id}`} />
                        <Label htmlFor={`router-${router.id}`} className="flex-1 cursor-pointer font-medium">{router.name}</Label>
                      </div>
                    ))}
                  </RadioGroup>
                </div>
              )}

              {/* Lựa chọn Thời gian */}
              <div className="space-y-2">
                <Label htmlFor="duration" className="flex items-center gap-2 text-xs text-muted-foreground uppercase tracking-wider">
                  <Calendar className="w-3.5 h-3.5 text-primary" /> Thời hạn đăng ký
                </Label>
                <Select value={selectedMonths} onValueChange={setSelectedMonths}>
                  <SelectTrigger className="h-11 bg-white/5 border-white/10">
                    <SelectValue placeholder="Chọn thời gian" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">1 Tháng (Mặc định)</SelectItem>
                    <SelectItem value="3">3 Tháng (Ưu đãi)</SelectItem>
                    <SelectItem value="6">6 Tháng (Tiết kiệm)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="fullName">Họ và tên</Label>
                <div className="relative">
                  <UserCircle className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                  <Input 
                    id="fullName" 
                    placeholder="Nguyễn Văn A" 
                    className="pl-10 h-11 bg-white/5 border-white/10" 
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required 
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="username">Tên tài khoản Wi-Fi (Tên đăng nhập)</Label>
                <div className="relative">
                  <User className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                  <Input 
                    id="username" 
                    placeholder="Ví dụ: khach_01" 
                    className="pl-10 h-11 bg-white/5 border-white/10" 
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required 
                  />
                </div>
              </div>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="password">Mật khẩu</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                    <Input 
                      id="password" 
                      type="password" 
                      placeholder="••••••" 
                      className="pl-10 h-11 bg-white/5 border-white/10" 
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required 
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirmPassword">Xác nhận mật khẩu</Label>
                  <div className="relative">
                    <ShieldCheck className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                    <Input 
                      id="confirmPassword" 
                      type="password" 
                      placeholder="••••••" 
                      className="pl-10 h-11 bg-white/5 border-white/10" 
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required 
                    />
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-white/5">
                <div className="flex justify-between items-end mb-4">
                  <span className="text-sm text-muted-foreground">Tổng thanh toán:</span>
                  <span className="text-xl font-bold text-accent">
                    {(parseInt(currentPlan?.price.replace(/\D/g, '') || '0') * parseInt(selectedMonths)).toLocaleString()} VNĐ
                  </span>
                </div>
                <Button type="submit" className="w-full h-12 font-bold text-lg bg-primary hover:bg-primary/90" disabled={isLoading}>
                  {isLoading ? <Loader2 className="animate-spin" /> : "Tiếp tục Thanh toán"}
                </Button>
              </div>
            </form>
          )}
        </CardContent>
        <CardFooter className="text-center">
          <p className="text-[10px] text-muted-foreground leading-relaxed">
            Tài khoản của bạn sẽ được kích hoạt ngay lập tức sau khi {siteName} nhận được thanh toán thành công.
          </p>
        </CardFooter>
      </Card>
    </div>
  );
}
