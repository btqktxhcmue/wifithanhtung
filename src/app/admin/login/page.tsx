
"use client";

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ShieldCheck, Lock, Mail, ChevronLeft, Wifi } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { useAuth, useUser, useFirestore } from '@/firebase';
import { signInWithEmailAndPassword, setPersistence, browserLocalPersistence, browserSessionPersistence } from 'firebase/auth';
import { useToast } from '@/hooks/use-toast';
import { collectionGroup, getDocs, query, limit } from 'firebase/firestore';

export default function AdminLoginPage() {
  const router = useRouter();
  const { auth } = useAuth();
  const { db } = useFirestore();
  const { user, loading } = useUser();
  const { toast } = useToast();
  
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [siteName, setSiteName] = useState('Hotspot Admin');

  useEffect(() => {
    if (!loading && user) {
      router.push('/admin/dashboard');
    }
  }, [user, loading, router]);

  useEffect(() => {
    async function fetchSiteName() {
      if (!db) return;
      try {
        const systemQuery = query(collectionGroup(db, 'settings'), limit(5));
        const systemSnapshot = await getDocs(systemQuery);
        const systemDoc = systemSnapshot.docs.find(d => d.id === 'system');
        if (systemDoc) {
          setSiteName(systemDoc.data().siteName || 'Hotspot Admin');
        }
      } catch (e) {}
    }
    fetchSiteName();
  }, [db]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth) return;
    
    setIsLoggingIn(true);
    try {
      // Thiết lập chế độ lưu tài khoản (Persistence)
      await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence);
      
      await signInWithEmailAndPassword(auth, email, password);
      toast({
        title: "Đăng nhập thành công",
        description: "Chào mừng bạn quay trở lại hệ thống.",
      });
      router.push('/admin/dashboard');
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Lỗi đăng nhập",
        description: "Email hoặc mật khẩu không chính xác.",
      });
    } finally {
      setIsLoggingIn(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-background">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center mb-8">
          <div className="w-14 h-14 bg-primary/10 rounded-2xl flex items-center justify-center mb-3 border border-primary/20">
            <Wifi className="w-7 h-7 text-primary" />
          </div>
          <h1 className="text-2xl font-bold font-headline text-foreground">{siteName} <span className="text-primary text-sm font-normal">Admin</span></h1>
        </div>

        <Card className="bg-card shadow-xl border-border">
          <CardHeader>
            <CardTitle className="text-lg font-bold font-headline flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-primary" /> Đăng Nhập
            </CardTitle>
            <CardDescription>Vui lòng nhập thông tin để tiếp tục</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                  <Input 
                    id="email" 
                    type="email" 
                    placeholder="admin@hotspot.net" 
                    className="pl-10 h-11" 
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required 
                  />
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <Label htmlFor="password">Mật khẩu</Label>
                </div>
                <div className="relative">
                  <Lock className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                  <Input 
                    id="password" 
                    type="password" 
                    placeholder="••••••••" 
                    className="pl-10 h-11" 
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required 
                  />
                </div>
              </div>

              <div className="flex items-center space-x-2 py-2">
                <Checkbox 
                  id="remember" 
                  checked={rememberMe} 
                  onCheckedChange={(checked) => setRememberMe(!!checked)} 
                />
                <label
                  htmlFor="remember"
                  className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer text-muted-foreground"
                >
                  Lưu tài khoản đăng nhập
                </label>
              </div>

              <Button type="submit" className="w-full h-11 mt-2 font-semibold shadow-sm" disabled={isLoggingIn}>
                {isLoggingIn ? "Đang xác thực..." : "Vào Bảng Điều Khiển"}
              </Button>
            </form>

            <div className="relative my-6">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-border"></span>
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-card px-2 text-muted-foreground">Tùy chọn khác</span>
              </div>
            </div>

            <Button variant="outline" asChild className="w-full h-11 border-border hover:bg-slate-50 transition-colors">
              <Link href="/" className="flex items-center justify-center gap-2">
                <ChevronLeft className="w-4 h-4" /> Quay lại Trang chủ
              </Link>
            </Button>
          </CardContent>
          <CardFooter className="text-center text-[10px] text-muted-foreground">
            Mọi truy cập đều được ghi nhật ký và giám sát bởi {siteName}.
          </CardFooter>
        </Card>
      </div>
    </div>
  );
}
