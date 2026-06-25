
"use client";

import { useState, useEffect, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { Loader2, CheckCircle, Smartphone, ShieldCheck, Landmark, RefreshCw, Ticket, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { useFirestore } from '@/firebase';
import { doc, getDoc, setDoc, serverTimestamp, collection, onSnapshot } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { vi } from 'date-fns/locale';

export default function PaymentPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { db } = useFirestore();
  const searchParams = useSearchParams();
  
  const planId = searchParams.get('planId');
  const planName = searchParams.get('planName') || planId || 'Gói cước';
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
  const [userData, setUserData] = useState<any>(null);
  const [isLoadingConfig, setIsLoadingConfig] = useState(true);
  const [txId, setTxId] = useState<string | null>(null);
  
  const isCreatedRef = useRef(false);

  useEffect(() => {
    async function createTransaction() {
      if (!db || !adminId || !planId || !routerId || isCreatedRef.current) return;
      
      isCreatedRef.current = true;
      try {
        const newTxRef = doc(collection(db, 'admins', adminId, 'transactions'));
        const txData = {
          amount,
          username,
          planName, 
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
      } catch (error) {
        console.error("Lỗi tạo giao dịch:", error);
        isCreatedRef.current = false;
      }
    }
    createTransaction();
  }, [db, adminId, planId, planName, routerId, amount, username, months, password, fullName, isRenewal, userId]);

  // Theo dõi trạng thái giao dịch và lấy thông tin người dùng sau khi thành công
  useEffect(() => {
    if (!db || !adminId || !txId) return;

    const txRef = doc(db, 'admins', adminId, 'transactions', txId);
    const unsubscribe = onSnapshot(txRef, async (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data.status === 'success') {
          setStatus('success');
          
          // Lấy thông tin ngày hết hạn từ hotspot_users sau khi webhook/admin đã kích hoạt
          const userFsId = username.replace(/[^a-zA-Z0-9]/g, '_');
          const userRef = doc(db, 'admins', adminId, 'hotspot_users', userFsId);
          const userSnap = await getDoc(userRef);
          if (userSnap.exists()) {
            setUserData(userSnap.data());
          }

          toast({
            title: "Thanh toán thành công!",
            description: "Hệ thống đã xác nhận và kích hoạt tài khoản của bạn.",
          });
        }
      }
    });

    return () => unsubscribe();
  }, [db, adminId, txId, toast, username]);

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

  const handleManualVerification = async () => {
    if (!db || !adminId || !txId) return;

    setStatus('verifying');
    try {
      const txRef = doc(db, 'admins', adminId, 'transactions', txId);
      const docSnap = await getDoc(txRef);
      
      if (docSnap.exists() && docSnap.data().status === 'success') {
        setStatus('success');
      } else {
        setTimeout(() => {
          if (status !== 'success') {
            setStatus('pending');
            toast({ 
              title: "Đang chờ ngân hàng", 
              description: "Hệ thống vẫn chưa nhận được thông tin từ ngân hàng. Vui lòng đảm bảo bạn đã chuyển đúng nội dung." 
            });
          }
        }, 3000);
      }
    } catch (error) {
      setStatus('pending');
      toast({ variant: "destructive", title: "Lỗi", description: "Không thể kiểm tra trạng thái lúc này." });
    }
  };

  const handleDownloadCard = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 600;
    canvas.height = 400;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const brand = (systemConfig?.siteName || 'HOTSPOT').toUpperCase();

    // Background
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Border
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, canvas.width - 10, canvas.height - 10);

    // Header
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 28px Arial';
    ctx.textAlign = 'center';
    ctx.fillText(`${brand} - THÔNG TIN TRUY CẬP`, canvas.width / 2, 80);

    // Divider
    ctx.strokeStyle = '#ffffff22';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(100, 110);
    ctx.lineTo(500, 110);
    ctx.stroke();

    // Data labels
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '24px Arial';
    ctx.textAlign = 'left';
    ctx.fillText('Họ và tên:', 100, 160);
    ctx.fillText('Tên tài khoản:', 100, 210);
    ctx.fillText('Mật khẩu:', 100, 260);
    ctx.fillText('Gói cước:', 100, 310);
    ctx.fillText('Hết hạn:', 100, 360);

    // Data values
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px Arial';
    ctx.fillText(userData?.fullName || fullName || 'Khách hàng', 300, 160);
    ctx.fillText(username || 'N/A', 300, 210);
    ctx.fillText(password || '---', 300, 260);
    ctx.fillText(planName, 300, 310);
    
    // Hiển thị ngày hết hạn thay vì thời hạn gói
    ctx.fillStyle = '#38bdf8';
    let expiryStr = 'Theo gói cước';
    if (userData?.expiredAt?.toDate) {
      expiryStr = format(userData.expiredAt.toDate(), 'yyyy-MM-dd');
    }
    ctx.fillText(expiryStr, 300, 360);

    // Download
    const link = document.createElement('a');
    link.download = `${brand}_Account_${username}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    
    toast({
      title: "Đã tải xuống",
      description: "Thẻ Wi-Fi đã được lưu vào máy của bạn.",
    });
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
        <Card className="w-full max-w-md text-center border-emerald-500/20 bg-emerald-500/5 animate-in zoom-in duration-300 rounded-[2rem] overflow-hidden">
          <CardContent className="pt-10 space-y-6">
            <div className="mx-auto w-20 h-20 bg-emerald-500/10 rounded-full flex items-center justify-center mb-2">
              <CheckCircle className="w-12 h-12 text-emerald-500" />
            </div>
            <div className="space-y-2">
              <h2 className="text-3xl font-bold font-headline text-slate-900">Thành Công!</h2>
              <p className="text-muted-foreground">Hệ thống đã xác nhận và kích hoạt tài khoản cho <b>{userData?.fullName || fullName}</b>.</p>
            </div>
            
            <div className="grid grid-cols-1 gap-3 px-4">
              <Button 
                className="w-full h-14 bg-emerald-600 hover:bg-emerald-700 font-bold text-lg rounded-xl shadow-lg shadow-emerald-500/20" 
                onClick={() => window.location.href = systemConfig?.redirectUrl || 'http://google.com'}
              >
                Đăng Nhập Wi-Fi Ngay
              </Button>
              <Button 
                variant="outline" 
                className="w-full h-14 border-slate-200 font-bold rounded-xl gap-2 hover:bg-slate-50 transition-all" 
                onClick={handleDownloadCard}
              >
                <Ticket className="w-5 h-5 text-primary" /> Tải Thẻ Wi-Fi Về Máy
              </Button>
            </div>
          </CardContent>
          <CardFooter className="bg-slate-50/50 p-6 flex justify-center">
             <Button variant="ghost" size="sm" asChild className="text-muted-foreground">
               <Link href="/">Quay về trang chủ</Link>
             </Button>
          </CardFooter>
        </Card>
      </div>
    );
  }

  const bankId = getBankId(paymentConfig?.bankName);
  const qrUrl = paymentConfig ? `https://img.vietqr.io/image/${bankId}-${paymentConfig.accountNo}-print.png?amount=${amount}&addInfo=${encodeURIComponent((systemConfig?.siteName || 'Hotspot') + '_' + username)}&accountName=${encodeURIComponent(paymentConfig.accountName)}` : '';

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-background space-y-8 animate-in fade-in duration-500">
      <div className="max-w-md w-full text-center space-y-2">
        <h1 className="text-3xl font-bold font-headline">Quét Mã Thanh Toán</h1>
        <p className="text-muted-foreground">Tài khoản sẽ được kích hoạt tự động sau khi bạn chuyển khoản thành công</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl w-full">
        <Card className="bg-card/40 border-white/5 overflow-hidden shadow-2xl rounded-[2.5rem]">
          <CardHeader className="bg-white/5 border-b border-white/5 flex flex-row justify-between items-center">
            <CardTitle className="text-lg flex items-center gap-2">
              <Landmark className="w-4 h-4 text-primary" /> {paymentConfig?.bankName || 'Đang tải ngân hàng...'}
            </CardTitle>
            <div className="text-primary font-mono font-bold bg-primary/10 px-3 py-1 rounded-full">{formatTime(countdown)}</div>
          </CardHeader>
          <CardContent className="flex items-center justify-center p-10">
            {isLoadingConfig ? <Loader2 className="animate-spin text-primary" /> : (
              <div className="bg-white p-4 rounded-2xl shadow-inner border border-slate-100 relative group">
                {qrUrl && (
                  <Image 
                    src={qrUrl}
                    alt="VietQR Napass" width={280} height={280} className="rounded-lg transition-transform group-hover:scale-105 duration-300"
                    unoptimized
                  />
                )}
                {status === 'verifying' && (
                  <div className="absolute inset-0 bg-white/80 backdrop-blur-sm rounded-2xl flex flex-col items-center justify-center gap-3">
                    <RefreshCw className="w-10 h-10 text-primary animate-spin" />
                    <p className="text-xs font-bold text-primary">Đang xác thực...</p>
                  </div>
                )}
              </div>
            )}
          </CardContent>
          <CardFooter className="bg-white/5 flex flex-col gap-2 p-6 text-sm">
            <div className="w-full flex justify-between border-b border-white/5 pb-2">
              <span className="text-muted-foreground">Chủ tài khoản:</span>
              <span className="font-bold uppercase text-slate-800">{paymentConfig?.accountName || '---'}</span>
            </div>
            <div className="w-full flex justify-between border-b border-white/5 pb-2">
              <span className="text-muted-foreground">Ngân hàng:</span>
              <span className="font-bold text-slate-800">{paymentConfig?.bankName || '---'}</span>
            </div>
            <div className="w-full flex justify-between border-b border-white/5 pb-2">
              <span className="text-muted-foreground">Số tiền:</span>
              <span className="font-bold text-primary text-lg">{Number(amount).toLocaleString()}đ</span>
            </div>
            <div className="w-full flex justify-between">
              <span className="text-muted-foreground">Nội dung CK:</span>
              <span className="font-bold text-accent bg-accent/10 px-2 py-0.5 rounded">{(systemConfig?.siteName || 'Hotspot')}_{username}</span>
            </div>
          </CardFooter>
        </Card>

        <div className="flex flex-col gap-6">
          <Card className="bg-card/40 border-white/5 rounded-[2rem]">
            <CardContent className="pt-6 space-y-4">
              <p className="text-sm font-bold text-primary flex items-center gap-2">
                <ShieldCheck className="w-4 h-4" /> Lưu ý quan trọng:
              </p>
              <div className="space-y-3 text-xs text-muted-foreground leading-relaxed">
                <p>• Vui lòng <strong>không thay đổi</strong> nội dung chuyển khoản để hệ thống nhận diện tự động.</p>
                <p>• Sau khi chuyển khoản thành công, tài khoản Wi-Fi sẽ được kích hoạt trong vòng 30-60 giây.</p>
                <p>• Nếu sau 2 phút vẫn chưa được kích hoạt, hãy nhấn nút <strong>"Tôi đã thanh toán"</strong> bên dưới.</p>
                <p>• Hỗ trợ khách hàng: <span className="font-bold text-slate-800">{paymentConfig?.phone || 'Liên hệ Admin'}</span></p>
              </div>
            </CardContent>
          </Card>

          <Alert className="bg-emerald-50 border-emerald-100 text-emerald-800 rounded-2xl">
            <Smartphone className="h-4 w-4 text-emerald-600" />
            <AlertTitle className="text-xs font-bold">Xử lý tự động 24/7</AlertTitle>
            <AlertDescription className="text-[10px]">Giao dịch được hệ thống kiểm tra và kích hoạt ngay cả trong đêm.</AlertDescription>
          </Alert>

          <Button className="w-full h-14 font-bold text-lg shadow-xl shadow-primary/20 rounded-2xl" onClick={handleManualVerification} disabled={status === 'verifying'}>
            {status === 'verifying' ? <><Loader2 className="mr-2 animate-spin" /> Đang kiểm tra giao dịch...</> : "Tôi Đã Thanh Toán"}
          </Button>
          
          <Button variant="ghost" size="sm" onClick={() => router.back()} className="text-muted-foreground hover:text-primary">
            Quay lại bước trước
          </Button>
        </div>
      </div>
    </div>
  );
}
