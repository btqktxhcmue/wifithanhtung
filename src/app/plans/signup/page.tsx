
"use client";

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { User, Lock, ChevronLeft, Wifi } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export default function SignupPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const planId = searchParams.get('planId') || 'plan-daily';
  
  const [isLoading, setIsLoading] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    
    // Mô phỏng quá trình tạo tài khoản hotspot trên MikroTik
    // Trong thực tế, đây sẽ là nơi gọi API để tạo user trong /ip/hotspot/user
    setTimeout(() => {
      setIsLoading(false);
      // Chuyển hướng sang trang thanh toán kèm theo thông tin gói
      const amount = planId === 'plan-daily' ? '10000' : planId === 'plan-weekly' ? '50000' : '180000';
      router.push(`/payment?planId=${planId}&amount=${amount}&username=${encodeURIComponent(username)}`);
    }, 1500);
  };

  const getPlanName = (id: string) => {
    switch(id) {
      case 'plan-daily': return 'Gói Ngày';
      case 'plan-weekly': return 'Gói Tuần';
      case 'plan-monthly': return 'Gói Tháng';
      default: return id;
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-background">
      <div className="absolute top-8 left-8">
        <Button variant="ghost" asChild>
          <Link href="/#plans" className="flex items-center gap-2">
            <ChevronLeft className="w-4 h-4" /> Quay lại Gói Cước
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
            Gói đã chọn: <Badge variant="secondary" className="bg-secondary/50 text-white ml-1">{getPlanName(planId)}</Badge>
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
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
              <p className="text-[10px] text-muted-foreground">Sử dụng tên này để đăng nhập vào trang chào Wi-Fi.</p>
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
              {isLoading ? "Đang chuẩn bị đơn hàng..." : "Tiếp tục Thanh toán"}
            </Button>
          </form>
        </CardContent>
        <CardFooter className="flex flex-col gap-4 text-center">
          <p className="text-xs text-muted-foreground">
            Lưu ý: Bạn cần ghi nhớ thông tin này để đăng nhập sau khi thanh toán thành công.
          </p>
        </CardFooter>
      </Card>
    </div>
  );
}
