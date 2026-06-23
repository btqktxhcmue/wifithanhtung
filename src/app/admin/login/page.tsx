
"use client";

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ShieldCheck, Lock, Mail, ChevronLeft, Wifi } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';

export default function AdminLoginPage() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    // Giả lập xác thực
    setTimeout(() => {
      setIsLoading(false);
      router.push('/admin/dashboard');
    }, 1500);
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[#1a1c22]">
      <div className="absolute top-8 left-8">
        <Button variant="ghost" asChild>
          <Link href="/" className="flex items-center gap-2">
            <ChevronLeft className="w-4 h-4" /> Quay lại Trang chủ
          </Link>
        </Button>
      </div>

      <div className="w-full max-w-md">
        <div className="flex flex-col items-center mb-10">
          <div className="w-16 h-16 bg-primary/20 rounded-2xl flex items-center justify-center mb-4">
            <Wifi className="w-8 h-8 text-primary" />
          </div>
          <h1 className="text-3xl font-bold font-headline">WiFiLink <span className="text-accent">Manager</span></h1>
          <p className="text-muted-foreground">Bảng Điều Khiển Quản Trị</p>
        </div>

        <Card className="bg-card/60 border-white/5 backdrop-blur-xl">
          <CardHeader>
            <CardTitle className="text-xl font-bold font-headline flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-primary" /> Đăng Nhập Bảo Mật
            </CardTitle>
            <CardDescription>Nhập thông tin quản trị viên để tiếp tục</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Email Quản Trị</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                  <Input id="email" type="email" placeholder="admin@wifilink.net" className="pl-10 h-11" required />
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <Label htmlFor="password">Mã Bảo Mật</Label>
                  <Link href="#" className="text-xs text-primary hover:underline">Quên truy cập?</Link>
                </div>
                <div className="relative">
                  <Lock className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                  <Input id="password" type="password" placeholder="••••••••" className="pl-10 h-11" required />
                </div>
              </div>
              <Button type="submit" className="w-full h-11 mt-2 font-semibold" disabled={isLoading}>
                {isLoading ? "Đang xác thực..." : "Vào Bảng Điều Khiển"}
              </Button>
            </form>
          </CardContent>
          <CardFooter className="text-center text-xs text-muted-foreground">
            Hệ thống này chỉ dành cho nhân viên có thẩm quyền. 
            Mọi truy cập đều được ghi nhật ký và giám sát.
          </CardFooter>
        </Card>
      </div>
    </div>
  );
}
