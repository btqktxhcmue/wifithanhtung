
"use client";

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import { Loader2, CheckCircle, Smartphone, ShieldCheck, Landmark } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { useFirestore, errorEmitter, FirestorePermissionError } from '@/firebase';
import { doc, getDoc, setDoc, serverTimestamp, collection, Timestamp } from 'firebase/firestore';
import { createMikroTikUser } from '@/actions/mikrotik';
import { useToast } from '@/hooks/use-toast';
import { format, addHours, addDays, addMonths } from 'date-fns';

export default function PaymentPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { db } = useFirestore();
  const searchParams = useSearchParams();
  
  const planId = searchParams.get('planId');
  const amount = searchParams.get('amount') || '10000';
  const months = searchParams.get('months') || '1';
  const adminId = searchParams.get('adminId');
  const routerId = searchParams.get('routerId');
  const username = searchParams.get('username') || 'Guest';
  const password = searchParams.get('password') || '123456';
  
  const [status, setStatus] = useState<'pending' | 'verifying' | 'success' | 'error'>('pending');
  const [countdown, setCountdown] = useState(600);
  const [paymentConfig, setPaymentConfig] = useState<any>(null);
  const [routerConfig, setRouterConfig] = useState<any>(null);
  const [planConfig, setPlanConfig] = useState<any>(null);
  const [isLoadingConfig, setIsLoadingConfig] = useState(true);

  useEffect(() => {
    async function fetchData() {
      if (!db || !adminId || !routerId || !planId) {
        setIsLoadingConfig(false);
        return;
      }
      try {
        const paymentRef = doc(db, 'admins', adminId, 'settings', 'payment');
        const paySnap = await getDoc(paymentRef);
        if (paySnap.exists()) setPaymentConfig(paySnap.data());

        const routerRef = doc(db, 'admins', adminId, 'routers', routerId);
        const routerSnap = await getDoc(routerRef);
        if (routerSnap.exists()) setRouterConfig(routerSnap.data());

        const planRef = doc(db, 'admins', adminId, 'plans', planId);
        const planSnap = await getDoc(planRef);
        if (planSnap.exists()) setPlanConfig(planSnap.data());

      } catch (error) {
        console.error("Lỗi lấy cấu hình:", error);
      } finally {
        setIsLoadingConfig(false);
      }
    }
    fetchData();
  }, [db, adminId, routerId, planId]);

  useEffect(() => {
    if (countdown > 0 && status === 'pending') {
      const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [countdown, status]);

  const calculateExpiry = (baseDurationStr: string, multiplier: number) => {
    const now = new Date();
    
    // Ưu tiên tính theo số tháng khách chọn tại UI
    if (multiplier > 0) {
      return addMonths(now, multiplier);
    }

    // Fallback về duration của gói nếu không có multiplier
    const val = parseInt(baseDurationStr);
    if (isNaN(val)) return addDays(now, 1);

    if (baseDurationStr.toLowerCase().includes('giờ')) {
      return addHours(now, val);
    } else if (baseDurationStr.toLowerCase().includes('ngày')) {
      return addDays(now, val);
    } else if (baseDurationStr.toLowerCase().includes('tháng')) {
      return addMonths(now, val);
    }
    return addDays(now, 1);
  };

  const handlePaymentVerification = async () => {
    if (!db || !adminId || !routerConfig || !planConfig) {
      toast({ variant: "destructive", title: "Lỗi", description: "Không tìm thấy cấu hình hệ thống." });
      return;
    }

    setStatus('verifying');

    try {
      const expiryDate = calculateExpiry(planConfig.duration, parseInt(months));
      const expiryStr = format(expiryDate, 'yyyy-MM-dd HH:mm:ss');

      const result = await createMikroTikUser({
        host: routerConfig.host,
        port: routerConfig.port,
        username: routerConfig.username,
        password: routerConfig.password,
        hotspotUser: username,
        hotspotPass: password,
        profile: planConfig.mikrotikProfile,
        comment: expiryStr
      });

      if (!result.success) {
        throw new Error(result.message || "Không thể tạo tài khoản trên Router.");
      }

      const userRef = doc(collection(db, 'admins', adminId, 'hotspot_users'));
      await setDoc(userRef, {
        username,
        password,
        planName: planConfig.name,
        routerName: routerConfig.name,
        status: 'active',
        createdAt: serverTimestamp(),
        expiredAt: Timestamp.fromDate(expiryDate),
      });

      const txRef = doc(collection(db, 'admins', adminId, 'transactions'));
      await setDoc(txRef, {
        amount,
        username,
        planName: `${planConfig.name} (${months} tháng)`,
        status: 'success',
        createdAt: serverTimestamp(),
      });

      setStatus('success');
      toast({ title: "Thành công", description: "Tài khoản Wi-Fi của bạn đã sẵn sàng." });

    } catch (error: any) {
      console.error(error);
      setStatus('pending');
      toast({ 
        variant: "destructive", 
        title: "Lỗi kích hoạt", 
        description: error.message || "Đã có lỗi xảy ra khi tạo tài khoản." 
      });
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const bankAccount = {
    bankId: '970415', 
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
            <h2 className="text-3xl font-bold mb-2 font-headline">Kích Hoạt Thành Công!</h2>
            <p className="text-muted-foreground mb-8">
              Chào <strong>{username}</strong>, tài khoản của bạn đã được tạo. Bạn có thể kết nối ngay bây giờ.
            </p>
            <div className="p-4 bg-white/5 rounded-xl mb-8 text-left space-y-2 border border-white/5">
              <div className="flex justify-between text-sm"><span className="text-muted-foreground">Tài khoản:</span> <span>{username}</span></div>
              <div className="flex justify-between text-sm"><span className="text-muted-foreground">Mật khẩu:</span> <span>{password}</span></div>
              <div className="flex justify-between text-sm pt-2 border-t border-white/10">
                <span className="text-muted-foreground">Hết hạn:</span> 
                <span className="text-accent font-bold">
                  {format(calculateExpiry(planConfig?.duration, parseInt(months)), 'dd/MM/yyyy')}
                </span>
              </div>
            </div>
            <Button size="lg" className="w-full bg-accent text-accent-foreground hover:bg-accent/90" onClick={() => window.location.href = 'http://10.5.50.1/login'}>
              Đăng Nhập Wi-Fi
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
        <p className="text-muted-foreground">Quét mã VietQR để kích hoạt gói {months} tháng</p>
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
                  src={`https://img.vietqr.io/image/${bankAccount.bankId}-${bankAccount.accountNo}-compact.png?amount=${amount}&addInfo=WiFiLink_${username}&accountName=${encodeURIComponent(bankAccount.accountName)}`}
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
              <p className="text-sm">• Hệ thống sẽ tự động tạo tài khoản ngay khi nhận được thanh toán.</p>
              <p className="text-sm">• Tài khoản Wi-Fi sẽ có thời hạn <strong>{months} tháng</strong>.</p>
            </CardContent>
          </Card>

          <Alert className="bg-white/5 border-white/5">
            <ShieldCheck className="h-4 w-4 text-accent" />
            <AlertTitle>Cấp phát tự động</AlertTitle>
            <AlertDescription className="text-xs">
              Tài khoản: <strong>{username}</strong> sẽ được kích hoạt với tốc độ {planConfig?.speed}.
            </AlertDescription>
          </Alert>

          <Button 
            className="w-full h-14 font-bold text-lg bg-primary hover:bg-primary/90" 
            onClick={handlePaymentVerification}
            disabled={status === 'verifying' || isLoadingConfig}
          >
            {status === 'verifying' ? (
              <><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Đang kích hoạt Router...</>
            ) : "Tôi đã thanh toán"}
          </Button>
        </div>
      </div>
    </div>
  );
}
