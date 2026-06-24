
"use client";

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import { Loader2, CheckCircle, Smartphone, ShieldCheck, Landmark } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { useFirestore } from '@/firebase';
import { doc, getDoc, setDoc, serverTimestamp, collection, onSnapshot } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';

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
  const fullName = searchParams.get('fullName') || '';
  const password = searchParams.get('password') || '123456';
  const isRenewal = searchParams.get('isRenewal') === 'true';
  const userId = searchParams.get('userId');
  
  const [status, setStatus] = useState<'pending' | 'verifying' | 'success' | 'error'>('pending');
  const [countdown, setCountdown] = useState(600);
  const [paymentConfig, setPaymentConfig] = useState<any>(null);
  const [routerConfig, setRouterConfig] = useState<any>(null);
  const [planConfig, setPlanConfig] = useState<any>(null);
  const [systemConfig, setSystemConfig] = useState<any>(null);
  const [isLoadingConfig, setIsLoadingConfig] = useState(true);
  const [txId, setTxId] = useState<string | null>(null);

  useEffect(() => {
    async function initTransaction() {
      if (!db || !adminId || !planId || !routerId || txId) return;
      
      const newTxRef = doc(collection(db, 'admins', adminId, 'transactions'));
      const txData = {
        amount,
        username,
        planName: planId,
        planId,
        routerId,
        months,
        password,
        fullName,
        isRenewal,
        userId: userId || null,
        status: 'pending',
        createdAt: serverTimestamp(),
      };
      
      await setDoc(newTxRef, txData);
      setTxId(newTxRef.id);

      const unsub = onSnapshot(newTxRef, (doc) => {
        if (doc.exists() && doc.data().status === 'success') {
          setStatus('success');
        }
      });

      return () => unsub();
    }
    initTransaction();
  }, [db, adminId, planId, routerId, txId, amount, username, months, password, fullName, isRenewal, userId]);

  useEffect(() => {
    async function fetchConfigs() {
      if (!db || !adminId || !routerId || !planId) return;
      setIsLoadingConfig(true);
      try {
        const paySnap = await getDoc(doc(db, 'admins', adminId, 'settings', 'payment'));
        if (paySnap.exists()) setPaymentConfig(paySnap.data());

        const systemSnap = await getDoc(doc(db, 'admins', adminId, 'settings', 'system'));
        if (systemSnap.exists()) setSystemConfig(systemSnap.data());

        const routerSnap = await getDoc(doc(db, 'admins', adminId, 'routers', routerId));
        if (routerSnap.exists()) setRouterConfig(routerSnap.data());

        const planSnap = await getDoc(doc(db, 'admins', adminId, 'plans', planId));
        if (planSnap.exists()) setPlanConfig(planSnap.data());
      } catch (e) {} finally {
        setIsLoadingConfig(false);
      }
    }
    fetchConfigs();
  }, [db, adminId, routerId, planId]);

  useEffect(() => {
    if (countdown > 0 && status === 'pending') {
      const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [countdown, status]);

  const handleManualVerification = () => {
    setStatus('verifying');
    setTimeout(() => {
      setStatus('pending');
      toast({ 
        title: "Đang kiểm tra", 
        description: "Hệ thống đang chờ xác nhận từ ngân hàng. Vui lòng đợi trong giây lát." 
      });
    }, 2000);
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const getBankId = (bankName: string) => {
    const match = bankName?.match(/\(([^)]+)\)/);
    if (match) return match[1].toLowerCase();
    return bankName?.split(' ')[0].toLowerCase() || 'vcb';
  };

  if (status === 'success') {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-background">
        <Card className="w-full max-w-md text-center border-emerald-500/20 bg-emerald-500/5">
          <CardContent className="pt-10">
            <CheckCircle className="w-16 h-16 text-emerald-500 mx-auto mb-6" />
            <h2 className="text-3xl font-bold mb-2 font-headline">Thành Công!</h2>
            <p className="text-muted-foreground mb-8">Hệ thống đã nhận được thanh toán và kích hoạt tài khoản của bạn.</p>
            <Button className="w-full bg-emerald-600" onClick={() => window.location.href = systemConfig?.redirectUrl || 'http://google.com'}>Đăng Nhập Wi-Fi</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const bankId = getBankId(paymentConfig?.bankName);
  const qrUrl = paymentConfig ? `https://img.vietqr.io/image/${bankId}-${paymentConfig.accountNo}-print.png?amount=${amount}&addInfo=${encodeURIComponent((systemConfig?.siteName || 'Hotspot') + '_' + username)}&accountName=${encodeURIComponent(paymentConfig.accountName)}` : '';

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-background space-y-8">
      <div className="max-w-md w-full text-center space-y-2">
        <h1 className="text-3xl font-bold font-headline">Quét Mã Thanh Toán</h1>
        <p className="text-muted-foreground">Tài khoản sẽ được kích hoạt tự động sau khi bạn chuyển khoản thành công</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl w-full">
        <Card className="bg-card/40 border-white/5 overflow-hidden">
          <CardHeader className="bg-white/5 border-b border-white/5 flex flex-row justify-between items-center">
            <CardTitle className="text-lg flex items-center gap-2">
              <Landmark className="w-4 h-4 text-primary" /> {paymentConfig?.bankName || 'Ngân hàng'}
            </CardTitle>
            <div className="text-primary font-mono font-bold">{formatTime(countdown)}</div>
          </CardHeader>
          <CardContent className="flex items-center justify-center p-10">
            {isLoadingConfig ? <Loader2 className="animate-spin" /> : (
              <div className="bg-white p-4 rounded-2xl shadow-2xl">
                {qrUrl && (
                  <Image 
                    src={qrUrl}
                    alt="VietQR Napass" width={280} height={280} className="rounded-lg"
                    unoptimized
                  />
                )}
              </div>
            )}
          </CardContent>
          <CardFooter className="bg-white/5 flex flex-col gap-2 p-4 text-sm">
            <div className="w-full flex justify-between"><span>Chủ TK:</span><span className="font-bold uppercase">{paymentConfig?.accountName}</span></div>
            <div className="w-full flex justify-between"><span>Số tiền:</span><span className="font-bold text-primary">{Number(amount).toLocaleString()}đ</span></div>
            <div className="w-full flex justify-between"><span>Nội dung:</span><span className="font-bold text-accent">{(systemConfig?.siteName || 'Hotspot')}_{username}</span></div>
          </CardFooter>
        </Card>

        <div className="flex flex-col gap-6">
          <Card className="bg-card/40 border-white/5">
            <CardContent className="pt-6 space-y-4">
              <p className="text-sm font-bold text-primary">Lưu ý quan trọng:</p>
              <p className="text-sm text-muted-foreground">• Vui lòng giữ nguyên nội dung chuyển khoản để hệ thống nhận diện tự động.</p>
              <p className="text-sm text-muted-foreground">• Sau khi chuyển khoản thành công, tài khoản Wi-Fi sẽ được kích hoạt trong 30 giây.</p>
              <p className="text-sm text-muted-foreground">• Nếu có sự cố, vui lòng liên hệ: <span className="font-bold text-slate-800">{paymentConfig?.phone || 'Hệ thống'}</span></p>
            </CardContent>
          </Card>

          <Alert className="bg-white/5 border-white/5">
            <ShieldCheck className="h-4 w-4 text-accent" />
            <AlertTitle>Chuẩn Napass 24/7</AlertTitle>
            <AlertDescription className="text-xs">Giao dịch của bạn được xử lý an toàn qua cổng VietQR.</AlertDescription>
          </Alert>

          <Button className="w-full h-14 font-bold" onClick={handleManualVerification} disabled={status === 'verifying'}>
            {status === 'verifying' ? <><Loader2 className="mr-2 animate-spin" /> Đang kiểm tra...</> : "Tôi Đã Thanh Toán"}
          </Button>
        </div>
      </div>
    </div>
  );
}
