
"use client";

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import { Loader2, CheckCircle, Smartphone, ShieldCheck, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

export default function PaymentPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const planId = searchParams.get('planId') || 'plan-daily';
  const amount = searchParams.get('amount') || '10000';
  
  const [status, setStatus] = useState<'pending' | 'verifying' | 'success'>('pending');
  const [countdown, setCountdown] = useState(600); // 10 phút

  useEffect(() => {
    if (countdown > 0 && status === 'pending') {
      const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [countdown, status]);

  const verifyPayment = () => {
    setStatus('verifying');
    // Giả lập độ trễ xác thực
    setTimeout(() => {
      setStatus('success');
    }, 3000);
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  if (status === 'success') {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-background">
        <Card className="w-full max-w-md text-center border-accent/20 bg-accent/5">
          <CardContent className="pt-10">
            <div className="mx-auto w-20 h-20 bg-accent/20 rounded-full flex items-center justify-center mb-6">
              <CheckCircle className="w-10 h-10 text-accent" />
            </div>
            <h2 className="text-3xl font-bold mb-2 font-headline">Thanh Toán Thành Công!</h2>
            <p className="text-muted-foreground mb-8">
              Tài khoản của bạn đã được cấp quyền trên hotspot MikroTik. 
              Bây giờ bạn có thể kết nối Wi-Fi và đăng nhập bằng thông tin đã đăng ký.
            </p>
            <Button size="lg" className="w-full bg-accent text-accent-foreground hover:bg-accent/90" asChild>
              <button onClick={() => window.location.href = 'http://mikrotik.hotspot/login'}>
                Đến Trang Đăng Nhập Wi-Fi
              </button>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-background space-y-8">
      <div className="max-w-md w-full text-center space-y-2">
        <h1 className="text-3xl font-bold font-headline">Hoàn Tất Thanh Toán</h1>
        <p className="text-muted-foreground">Quét mã VietQR bên dưới để kích hoạt tài khoản của bạn</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl w-full">
        <Card className="bg-card/40 border-white/5 overflow-hidden">
          <CardHeader className="bg-white/5 border-b border-white/5">
            <div className="flex justify-between items-center">
              <CardTitle className="text-lg">Quét VietQR</CardTitle>
              <div className="flex items-center gap-2 text-primary font-mono font-bold">
                <Loader2 className="w-4 h-4 animate-spin" />
                {formatTime(countdown)}
              </div>
            </div>
          </CardHeader>
          <CardContent className="flex items-center justify-center p-10">
            <div className="relative bg-white p-4 rounded-2xl shadow-2xl">
              <Image 
                src={`https://img.vietqr.io/image/970415-123456789-compact.png?amount=${amount}&addInfo=WiFiLink_${planId}&accountName=WIFILINK_MANAGER`}
                alt="Mã Thanh Toán VietQR"
                width={280}
                height={280}
                className="rounded-lg"
              />
              <div className="absolute inset-0 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity bg-white/60 backdrop-blur-sm rounded-xl">
                <Button variant="outline" size="sm" onClick={() => window.open(`https://img.vietqr.io/image/970415-123456789-compact.png?amount=${amount}&addInfo=WiFiLink_${planId}&accountName=WIFILINK_MANAGER`, '_blank')}>
                  Tải Mã QR
                </Button>
              </div>
            </div>
          </CardContent>
          <CardFooter className="bg-white/5 flex flex-col gap-2 p-4">
            <div className="w-full flex justify-between text-sm">
              <span className="text-muted-foreground">Chủ tài khoản:</span>
              <span className="font-semibold text-white">WIFILINK MANAGER</span>
            </div>
            <div className="w-full flex justify-between text-sm">
              <span className="text-muted-foreground">Số tiền cần trả:</span>
              <span className="font-semibold text-primary">{Number(amount).toLocaleString()} VNĐ</span>
            </div>
          </CardFooter>
        </Card>

        <div className="flex flex-col gap-6">
          <Card className="bg-card/40 border-white/5">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-accent" /> Hướng dẫn thanh toán
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex gap-4">
                <div className="w-6 h-6 rounded-full bg-primary/20 text-primary flex items-center justify-center text-xs font-bold flex-shrink-0">1</div>
                <p className="text-sm">Mở ứng dụng Ngân hàng hoặc Ví điện tử.</p>
              </div>
              <div className="flex gap-4">
                <div className="w-6 h-6 rounded-full bg-primary/20 text-primary flex items-center justify-center text-xs font-bold flex-shrink-0">2</div>
                <p className="text-sm">Chọn "Quét QR" và trỏ vào mã QR bên trái.</p>
              </div>
              <div className="flex gap-4">
                <div className="w-6 h-6 rounded-full bg-primary/20 text-primary flex items-center justify-center text-xs font-bold flex-shrink-0">3</div>
                <p className="text-sm">Xác nhận thanh toán. Wi-Fi sẽ được kích hoạt tự động.</p>
              </div>
            </CardContent>
          </Card>

          <Alert className="bg-white/5 border-white/5">
            <ShieldCheck className="h-4 w-4 text-accent" />
            <AlertTitle>Xác Thực Tức Thì</AlertTitle>
            <AlertDescription className="text-xs">
              Hệ thống sẽ kiểm tra giao dịch của bạn mỗi 10 giây.
            </AlertDescription>
          </Alert>

          <Button 
            className="w-full h-14 font-bold text-lg" 
            onClick={verifyPayment}
            disabled={status === 'verifying'}
          >
            {status === 'verifying' ? (
              <>
                <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Đang kiểm tra giao dịch...
              </>
            ) : "Tôi đã thanh toán"}
          </Button>

          <div className="flex items-center gap-2 justify-center text-xs text-muted-foreground">
            <AlertCircle className="w-3 h-3" />
            <span>Cần trợ giúp? Liên hệ hotline hỗ trợ của chúng tôi.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
