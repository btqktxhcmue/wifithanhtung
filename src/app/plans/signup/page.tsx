
"use client";

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { User, Lock, ChevronLeft, Wifi, MapPin, Loader2, Package } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useFirestore, errorEmitter, FirestorePermissionError } from '@/firebase';
import { collectionGroup, getDocs } from 'firebase/firestore';

export default function SignupPage() {
  const router = useRouter();
  const { db } = useFirestore();
  const searchParams = useSearchParams();
  const initialPlanId = searchParams.get('planId');
  
  const [isLoading, setIsLoading] = useState(false);
  const [isFetchingData, setIsFetchingData] = useState(true);
  const [routers, setRouters] = useState<any[]>([]);
  const [plans, setPlans] = useState<any[]>([]);
  const [selectedRouterId, setSelectedRouterId] = useState<string>('');
  const [selectedPlanId, setSelectedPlanId] = useState<string>(initialPlanId || '');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  useEffect(() => {
    async function fetchData() {
      if (!db) return;
      try {
        // Lấy danh sách router qua collectionGroup
        const routerSnapshot = await getDocs(collectionGroup(db, 'routers'));
        const routerList = routerSnapshot.docs.map(doc => {
          const pathParts = doc.ref.path.split('/');
          const adminId = pathParts[1];
          return { id: doc.id, adminId, ...doc.data() };
        });
        setRouters(routerList);
        if (routerList.length > 0) setSelectedRouterId(routerList[0].id);

        // Lấy danh sách gói cước qua collectionGroup
        const planSnapshot = await getDocs(collectionGroup(db, 'plans'));
        const planList = planSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setPlans(planList);
        if (!selectedPlanId && planList.length > 0) setSelectedPlanId(planList[0].id);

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
    setIsLoading(true);
    
    const selectedRouter = routers.find(r => r.id === selectedRouterId);
    const selectedPlan = plans.find(p => p.id === selectedPlanId);
    
    if (!selectedRouter || !selectedPlan) {
      setIsLoading(false);
      return;
    }

    const query = new URLSearchParams({
      planId: selectedPlanId,
      amount: selectedPlan.price,
      username,
      adminId: selectedRouter.adminId,
      routerId: selectedRouterId
    }).toString();

    setTimeout(() => {
      setIsLoading(false);
      router.push(`/payment?${query}`);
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
            Gói cước: <Badge variant="secondary" className="bg-secondary/50 text-white ml-1">{currentPlan?.name || 'Đang chọn...'}</Badge>
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isFetchingData ? (
            <div className="flex items-center justify-center p-8"><Loader2 className="animate-spin" /></div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Lựa chọn Router */}
              {routers.length > 1 && (
                <div className="space-y-3">
                  <Label className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-accent" /> Chọn địa điểm của bạn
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

              <div className="space-y-2">
                <Label htmlFor="username">Tên tài khoản Wi-Fi</Label>
                <div className="relative">
                  <User className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                  <Input 
                    id="username" 
                    placeholder="Ví dụ: khach_01" 
                    className="pl-10 h-11" 
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required 
                  />
                </div>
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="password">Mật khẩu</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                  <Input 
                    id="password" 
                    type="password" 
                    placeholder="Nhập mật khẩu của bạn" 
                    className="pl-10 h-11" 
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required 
                  />
                </div>
              </div>

              <Button type="submit" className="w-full h-12 font-semibold text-lg" disabled={isLoading}>
                {isLoading ? "Đang chuẩn bị..." : "Tiếp tục Thanh toán"}
              </Button>
            </form>
          )}
        </CardContent>
        <CardFooter className="flex flex-col gap-4 text-center">
          <p className="text-xs text-muted-foreground">
            Tài khoản này sẽ tự động được thêm vào MikroTik Profile <strong>{currentPlan?.mikrotikProfile}</strong> ngay sau khi thanh toán.
          </p>
        </CardFooter>
      </Card>
    </div>
  );
}
