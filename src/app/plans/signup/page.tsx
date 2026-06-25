
"use client";

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { User, Lock, ChevronLeft, Wifi, MapPin, Loader2, Calendar, UserCircle, ShieldCheck, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useFirestore, errorEmitter, FirestorePermissionError } from '@/firebase';
import { collectionGroup, getDocs, query, limit, doc, getDoc } from 'firebase/firestore';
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
        description: "Mật khẩu xác nhận không trùng khớp."
      });
      return;
    }

    if (username.includes(' ')) {
      toast({
        variant: "destructive",
        title: "Lỗi tên tài khoản",
        description: "Tên tài khoản không được chứa khoảng trắng."
      });
      return;
    }

    setIsLoading(true);
    
    const selectedRouter = routers.find(r => r.id === selectedRouterId);
    const selectedPlan = plans.find(p => p.id === selectedPlanId);
    
    if (!selectedRouter || !selectedPlan || !db) {
      setIsLoading(false);
      return;
    }

    try {
      // KIỂM TRA TRÙNG TÊN TÀI KHOẢN TRƯỚC KHI THANH TOÁN
      const userFsId = username.trim().replace(/[^a-zA-Z0-9]/g, '_');
      const userRef = doc(db, 'admins', selectedRouter.adminId, 'hotspot_users', userFsId);
      const userSnap = await getDoc(userRef);

      if (userSnap.exists()) {
        toast({
          variant: "destructive",
          title: "Tài khoản đã tồn tại",
          description: "Tên đăng nhập này đã có người sử dụng. Vui lòng chọn tên khác."
        });
        setIsLoading(false);
        return;
      }

      const basePrice = parseInt(selectedPlan.price.replace(/\D/g, '')) || 0;
      const totalPrice = basePrice * parseInt(selectedMonths);

      const queryParams = new URLSearchParams({
        planId: selectedPlanId,
        amount: totalPrice.toString(),
        months: selectedMonths,
        username: username.trim(),
        fullName: fullName.trim(),
        adminId: selectedRouter.adminId,
        routerId: selectedRouterId,
        password 
      }).toString();

      router.push(`/payment?${queryParams}`);
    } catch (error) {
      console.error("Lỗi kiểm tra tài khoản:", error);
      toast({
        variant: "destructive",
        title: "Lỗi hệ thống",
        description: "Không thể kiểm tra tính khả dụng của tên tài khoản."
      });
    } finally {
      setIsLoading(false);
    }
  };

  const currentPlan = plans.find(p => p.id === selectedPlanId);

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50">
      <div className="absolute top-8 left-8">
        <Button variant="ghost" asChild>
          <Link href="/#plans" className="flex items-center gap-2">
            <ChevronLeft className="w-4 h-4" /> Quay lại
          </Link>
        </Button>
      </div>

      <Card className="w-full max-w-md bg-white border-slate-200 shadow-xl rounded-[2rem] overflow-hidden">
        <CardHeader className="text-center pt-10">
          <div className="mx-auto w-14 h-14 bg-primary/10 rounded-2xl flex items-center justify-center mb-4 border border-primary/20">
            <Wifi className="w-7 h-7 text-primary" />
          </div>
          <CardTitle className="text-2xl font-bold font-headline text-slate-800">Đăng Ký Truy Cập</CardTitle>
          <CardDescription>
            Tạo tài khoản tại <span className="text-primary font-bold">{siteName}</span>
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isFetchingData ? (
            <div className="flex flex-col items-center justify-center p-8 gap-3">
              <Loader2 className="animate-spin text-primary w-8 h-8" />
              <p className="text-xs text-muted-foreground">Đang tải cấu hình...</p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 flex justify-between items-center">
                <div>
                  <p className="text-[10px] text-muted-foreground uppercase font-bold">Gói cước</p>
                  <p className="font-bold text-slate-800">{currentPlan?.name || '---'}</p>
                </div>
                <Badge variant="outline" className="bg-white border-primary/20 text-primary">{currentPlan?.price}đ</Badge>
              </div>

              <div className="space-y-2">
                <Label htmlFor="router" className="text-xs font-bold text-slate-500 uppercase flex items-center gap-2">
                  <MapPin className="w-3.5 h-3.5" /> Địa điểm kết nối
                </Label>
                <Select value={selectedRouterId} onValueChange={setSelectedRouterId}>
                  <SelectTrigger className="h-12 bg-white border-slate-200 rounded-xl">
                    <SelectValue placeholder="Chọn địa điểm" />
                  </SelectTrigger>
                  <SelectContent>
                    {routers.map(router => (
                      <SelectItem key={router.id} value={router.id}>{router.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="duration" className="text-xs font-bold text-slate-500 uppercase flex items-center gap-2">
                  <Calendar className="w-3.5 h-3.5" /> Thời gian đăng ký
                </Label>
                <Select value={selectedMonths} onValueChange={setSelectedMonths}>
                  <SelectTrigger className="h-12 bg-white border-slate-200 rounded-xl">
                    <SelectValue placeholder="Chọn thời gian" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">1 Tháng</SelectItem>
                    <SelectItem value="3">3 Tháng (Tiết kiệm)</SelectItem>
                    <SelectItem value="6">6 Tháng (Ưu đãi lớn)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="fullName" className="text-xs font-bold text-slate-500 uppercase">Họ và tên khách hàng</Label>
                <div className="relative">
                  <UserCircle className="absolute left-3 top-3.5 w-4 h-4 text-slate-400" />
                  <Input 
                    id="fullName" 
                    placeholder="Ví dụ: Nguyễn Văn A" 
                    className="pl-10 h-12 rounded-xl" 
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required 
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="username" className="text-xs font-bold text-slate-500 uppercase">Tên đăng nhập Wi-Fi</Label>
                <div className="relative">
                  <User className="absolute left-3 top-3.5 w-4 h-4 text-slate-400" />
                  <Input 
                    id="username" 
                    placeholder="Ví dụ: nva_01" 
                    className="pl-10 h-12 rounded-xl" 
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required 
                  />
                </div>
                <p className="text-[10px] text-muted-foreground italic">Dùng để đăng nhập vào trang chào Wi-Fi.</p>
              </div>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="password" className="text-xs font-bold text-slate-500 uppercase">Mật khẩu</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-3.5 w-4 h-4 text-slate-400" />
                    <Input 
                      id="password" 
                      type="password" 
                      placeholder="••••••" 
                      className="pl-10 h-12 rounded-xl" 
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required 
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirmPassword" className="text-xs font-bold text-slate-500 uppercase">Xác nhận</Label>
                  <div className="relative">
                    <ShieldCheck className="absolute left-3 top-3.5 w-4 h-4 text-slate-400" />
                    <Input 
                      id="confirmPassword" 
                      type="password" 
                      placeholder="••••••" 
                      className="pl-10 h-12 rounded-xl" 
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required 
                    />
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100">
                <div className="flex justify-between items-center mb-6">
                  <span className="text-sm font-medium text-slate-500">Tổng thanh toán:</span>
                  <span className="text-2xl font-black text-red-600">
                    {(parseInt(currentPlan?.price.replace(/\D/g, '') || '0') * parseInt(selectedMonths)).toLocaleString()}đ
                  </span>
                </div>
                <Button type="submit" className="w-full h-14 font-bold text-lg rounded-2xl shadow-xl shadow-primary/20" disabled={isLoading}>
                  {isLoading ? <Loader2 className="animate-spin mr-2" /> : "Tiếp tục Thanh toán"}
                </Button>
              </div>
            </form>
          )}
        </CardContent>
        <CardFooter className="bg-slate-50 p-6 text-center">
          <p className="text-[10px] text-muted-foreground leading-relaxed">
            <AlertCircle className="w-3 h-3 inline mr-1" />
            Bằng cách nhấn tiếp tục, bạn đồng ý với các điều khoản sử dụng Wi-Fi của chúng tôi. Tài khoản sẽ được kích hoạt sau khi xác nhận thanh toán.
          </p>
        </CardFooter>
      </Card>
    </div>
  );
}
