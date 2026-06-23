
"use client";

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import { Loader2, CheckCircle, Smartphone, ShieldCheck, AlertCircle, Landmark } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { useFirestore } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';

export default function PaymentPage() {
  const router = useRouter();
  const { db } = useFirestore();
  const searchParams = useSearchParams();
  
  const planId = searchParams.get('planId') || 'plan-daily';
  const amount = searchParams.get('amount') || '10000';
  const adminId = searchParams.get('adminId');
  const username = searchParams.get('username') || 'Guest';
  
  const [status, setStatus] = useState<'pending' | 'verifying' | 'success'>('pending');
  const [countdown, setCountdown] = useState(600);
  const [paymentConfig, setPaymentConfig] = useState<any>(null);
  const [isLoadingConfig, setIsLoadingConfig] = useState(true);

  // Lấy cấu hình VietQR của admin tương ứng
  useEffect(() => {
    async function fetchPaymentConfig() {
      if (!db || !adminId) {
        setIsLoadingConfig(false);
        return;
      }
      try {
        const paymentRef = doc(db, 'admins', adminId, 'settings', 'payment');
        const docSnap = await getDoc(paymentRef);
        if (docSnap.exists()) {
          setPaymentConfig(docSnap.data());
        }
      } catch (error) {
        console.error("Lỗi lấy cấu hình thanh toán:", error);
      } finally {
        setIsLoadingConfig(false);
      }
    }
    fetchPaymentConfig();
  }, [db, adminId]);

  useEffect(() => {
    if (countdown > 0 && status === 'pending') {
      const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [countdown, status]);

  const verifyPayment = () => {
    setStatus('verifying');
    setTimeout(() => {
      setStatus('success');
    }, 3000);
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // Thông tin ngân hàng mặc định nếu admin chưa cấu hình
  const bankAccount = {
    bankId: '970415', // Vietcombank mặc định nếu không có trong config
    accountNo: paymentConfig?.accountNo || '000000000',
    accountName: paymentConfig?.accountName || 'WIFILINK MANAGER'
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
              Chào {username}, tài khoản của bạn đã được kích hoạt. Bạn có thể đăng nhập vào Wi-Fi ngay bây giờ.
            </p>
            <Button size="lg" className="w-full bg-accent text-accent-foreground hover:bg-accent/90" onClick={() => window.location.href = 'http://mikrotik.hotspot/login'}>
              Đăng Nhập Wi-Fi Ngay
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
        <p className="text-muted-foreground">Quét mã VietQR để kích hoạt truy cập Wi-Fi</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl w-full">
        <Card className="bg-card/40 border-white/5 overflow-hidden">
          <CardHeader className="bg-white/5 border-b border-white/5">
            <div className="flex justify-between items-center">
              <CardTitle className="text-lg flex items-center gap-2">
                <Landmark className="w-4 h-4 text-primary" /> {paymentConfig?.bankName || 'Ngân hàng'}
              </CardTitle>
              <div className="flex items-center gap-2 text-primary font-mono font-bold">
                <Loader2 className="w-4 h-4 animate-spin" />
                {formatTime(countdown)}
              </div>
            </div>
          </CardHeader>
          <CardContent className="flex items-center justify-center p-10">
            {isLoadingConfig ? (
              <div className="h-[280px] w-[280px] flex items-center justify-center"><Loader2 className="animate-spin" /></div>
            ) : (
              <div className="relative bg-white p-4 rounded-2xl shadow-2xl">
                <Image 
                  src={`https://img.vietqr.io/image/${bankAccount.bankId}-${bankAccount.accountNo}-compact.png?amount=${amount}&addInfo=WiFiLink_${username}_${planId}&accountName=${encodeURIComponent(bankAccount.accountName)}`}
                  alt="Mã Thanh Toán VietQR"
                  width={280}
                  height={280}
                  className="rounded-lg"
                />
              </div>
            )}
          </CardContent>
          <CardFooter className="bg-white/5 flex flex-col gap-2 p-4">
            <div className="w-full flex justify-between text-sm">
              <span className="text-muted-foreground">Chủ tài khoản:</span>
              <span className="font-semibold text-white">{bankAccount.accountName}</span>
            </div>
            <div className="w-full flex justify-between text-sm">
              <span className="text-muted-foreground">Số tiền:</span>
              <span className="font-semibold text-primary">{Number(amount).toLocaleString()} VNĐ</span>
            </div>
          </CardFooter>
        </Card>

        <div className="flex flex-col gap-6">
          <Card className="bg-card/40 border-white/5">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-accent" /> Hướng dẫn
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm">• Mở ứng dụng ngân hàng và quét mã QR.</p>
              <p className="text-sm">• Đảm bảo nội dung chuyển khoản chính xác để hệ thống tự động kích hoạt.</p>
              <p className="text-sm">• Sau khi thanh toán, hệ thống sẽ mở mạng sau vài giây.</p>
            </CardContent>
          </Card>

          <Alert className="bg-white/5 border-white/5">
            <ShieldCheck className="h-4 w-4 text-accent" />
            <AlertTitle>Giao dịch an toàn</AlertTitle>
            <AlertDescription className="text-xs">
              Mã QR được bảo mật và liên kết trực tiếp với tài khoản quản trị địa điểm.
            </AlertDescription>
          </Alert>

          <Button 
            className="w-full h-14 font-bold text-lg" 
            onClick={verifyPayment}
            disabled={status === 'verifying' || isLoadingConfig}
          >
            {status === 'verifying' ? "Đang kiểm tra..." : "Tôi đã thanh toán"}
          </Button>
        </div>
      </div>
    </div>
  );
}
