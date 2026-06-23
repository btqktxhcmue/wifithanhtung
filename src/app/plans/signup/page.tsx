
"use client";

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { User, Mail, Phone, Lock, ChevronLeft, Wifi } from 'lucide-react';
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    // Mô phỏng lưu trữ dữ liệu người dùng tạm thời
    setTimeout(() => {
      setIsLoading(false);
      router.push(`/payment?planId=${planId}&amount=10000`);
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
          <CardTitle className="text-2xl font-bold font-headline">Tạo Tài Khoản Của Bạn</CardTitle>
          <CardDescription>
            Gói đã chọn: <Badge variant="secondary" className="bg-secondary/50 text-white ml-1">{getPlanName(planId)}</Badge>
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="fullname">Họ và Tên</Label>
              <div className="relative">
                <User className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                <Input id="fullname" placeholder="Nguyễn Văn A" className="pl-10" required />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="phone">Số Điện Thoại</Label>
              <div className="relative">
                <Phone className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                <Input id="phone" type="tel" placeholder="090 123 4567" className="pl-10" required />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Địa Chỉ Email</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                <Input id="email" type="email" placeholder="email@vi-du.com" className="pl-10" required />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Mật Khẩu Đăng Nhập</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                <Input id="password" type="password" placeholder="••••••••" className="pl-10" required />
              </div>
            </div>
            <Button type="submit" className="w-full h-12 mt-4 font-semibold text-lg" disabled={isLoading}>
              {isLoading ? "Đang chuẩn bị đơn hàng..." : "Tiếp tục Thanh toán"}
            </Button>
          </form>
        </CardContent>
        <CardFooter className="flex flex-col gap-4 text-center">
          <p className="text-xs text-muted-foreground">
            Bằng cách nhấn tiếp tục, bạn đồng ý với Điều khoản Dịch vụ và Chính sách Bảo mật của chúng tôi. 
            Tài khoản sẽ được kích hoạt ngay sau khi xác thực thanh toán.
          </p>
        </CardFooter>
      </Card>
    </div>
  );
}
