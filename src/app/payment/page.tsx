
"use client";

import { useState, useEffect, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { Loader2, CheckCircle, Smartphone, ShieldCheck, Landmark, RefreshCw, Ticket, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { useFirestore, errorEmitter, FirestorePermissionError } from '@/firebase';
import { doc, getDoc, setDoc, serverTimestamp, collection, onSnapshot, deleteDoc } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { vi } from 'date-fns/locale';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

function PaymentContent() {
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
  const [systemConfig, setSystemConfig] = useState<any>(null);
  const [userData, setUserData] = useState<any>(null);
  const [isLoadingConfig, setIsLoadingConfig] = useState(true);
  const [txId, setTxId] = useState<string | null>(null);
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  
  const isCreatedRef = useRef(false);

  // Helper removing accents and spaces for QR compatibility
  const cleanStringForQR = (str: string) => {
    return str.normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd').replace(/Đ/g, 'D')
      .replace(/[^a-zA-Z0-9_]/g, '_') // Thay tất cả ký tự lạ và khoảng trắng bằng gạch dưới
      .toUpperCase();
  };

  // Helper mapping common banks to BINs for EMVCo generation
  const getBankBin = (bankName: string) => {
    const name = bankName.toLowerCase().replace(/\s/g, '');
    if (name.includes('vcb') || name.includes('vietcom')) return '970436';
    if (name.includes('bidv')) return '970418';
    if (name.includes('tcb') || name.includes('techcom')) return '970407';
    if (name.includes('vtb') || name.includes('vietin')) return '970415';
    if (name.includes('mb')) return '970422';
    if (name.includes('acb')) return '970416';
    if (name.includes('vp')) return '970432';
    if (name.includes('vib')) return '970441';
    if (name.includes('stb') || name.includes('sacom')) return '970403';
    if (name.includes('hdb')) return '970437';
    if (name.includes('shb')) return '970443';
    if (name.includes('tpb') || name.includes('tienphong')) return '970423';
    if (name.includes('msb')) return '970426';
    if (name.includes('ocb')) return '970448';
    if (name.includes('agri')) return '970405';
    return '970436'; 
  };

  function crc16(data: string) {
    let crc = 0xFFFF;
    for (let i = 0; i < data.length; i++) {
      crc ^= data.charCodeAt(i) << 8;
      for (let j = 0; j < 8; j++) {
        if ((crc & 0x8000) !== 0) {
          crc = ((crc << 1) ^ 0x1021) & 0xFFFF;
        } else {
          crc = (crc << 1) & 0xFFFF;
        }
      }
    }
    return crc.toString(16).toUpperCase().padStart(4, '0');
  }

  const generateEMVCo = (bin: string, acc: string, amountStr: string, memo: string) => {
    const f = (id: string, val: string) => {
      const v = String(val || "");
      const len = v.length.toString().padStart(2, '0');
      return id + len + v;
    };
    
    const cleanAmount = amountStr.replace(/\D/g, '') || "0";
    const cleanMemo = cleanStringForQR(memo).substring(0, 25);
    const bankBin = String(bin).trim();
    const accountNo = String(acc).trim();

    // Field 38: Merchant Account Information (NAPAS)
    const beneficiary = f('00', bankBin) + f('01', accountNo);
    const merchantAccountInfo = f('00', 'A000000727') + f('01', beneficiary) + f('02', 'QRIBFTTA');
    
    let payload = '000201' + '010212'; // Payload ID + Dynamic QR
    payload += f('38', merchantAccountInfo);
    payload += '5303704'; // Currency VND
    payload += f('54', cleanAmount);
    payload += '5802VN'; // Country
    payload += f('59', 'WIFILINK'); // Merchant Name
    payload += f('60', 'VIETNAM');  // City
    payload += f('62', f('08', cleanMemo)); // Field 62 sub 08 is content/memo
    payload += '6304'; // CRC Tag
    
    return payload + crc16(payload);
  };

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

  useEffect(() => {
    if (!db || !adminId || !txId) return;

    const txRef = doc(db, 'admins', adminId, 'transactions', txId);
    const unsubscribe = onSnapshot(txRef, async (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data.status === 'success') {
          setStatus('success');
          const userFsId = username.replace(/[^a-zA-Z0-9]/g, '_');
          const userRef = doc(db, 'admins', adminId, 'hotspot_users', userFsId);
          const userSnap = await getDoc(userRef);
          if (userSnap.exists()) {
            setUserData(userSnap.data());
          }
        }
      }
    });
    return () => unsubscribe();
  }, [db, adminId, txId, username]);

  useEffect(() => {
    async function fetchConfigs() {
      if (!db || !adminId) return;
      setIsLoadingConfig(true);
      try {
        const paySnap = await getDoc(doc(db, 'admins', adminId, 'settings', 'payment'));
        if (paySnap.exists()) setPaymentConfig(paySnap.data());

        const systemSnap = await getDoc(doc(db, 'admins', adminId, 'settings', 'system'));
        if (systemSnap.exists()) setSystemConfig(systemSnap.data());
      } catch (e) {} finally {
        setIsLoadingConfig(false);
      }
    }
    fetchConfigs();
  }, [db, adminId]);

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
      
      // Bước 1: Kiểm tra tức thì từ Server
      const docSnap1 = await getDoc(txRef);
      if (docSnap1.exists() && docSnap1.data().status === 'success') {
        setStatus('success');
        return;
      }

      // Bước 2: Chờ 3 giây để Webhook kịp xử lý và kiểm tra lại lần cuối
      await new Promise(resolve => setTimeout(resolve, 3000));
      
      const docSnap2 = await getDoc(txRef);
      if (docSnap2.exists() && docSnap2.data().status === 'success') {
        setStatus('success');
      } else {
        setStatus('pending');
        toast({ 
          variant: "destructive",
          title: "Chờ xác nhận", 
          description: "Ngân hàng chưa báo có tiền hoặc bạn chuyển sai nội dung. Vui lòng thử lại sau 30 giây." 
        });
      }
    } catch (error) {
      setStatus('pending');
      toast({ variant: "destructive", title: "Lỗi kết nối", description: "Không thể truy vấn máy chủ." });
    }
  };

  const moTrangTrungGianVietQR = () => {
    if (!paymentConfig || !amount || !username) return;
    
    const bin = getBankBin(paymentConfig.bankName || '');
    const acc = String(paymentConfig.accountNo || '').trim();
    
    if (!bin || !acc) {
      toast({ variant: "destructive", title: "Lỗi cấu hình", description: "Thông tin ngân hàng không hợp lệ." });
      return;
    }

    // Tạo nội dung: SITE_USERNAME (Ví dụ: WIFI_NGUYENA)
    const sitePrefix = cleanStringForQR(systemConfig?.siteName || 'WIFI');
    const userClean = cleanStringForQR(username);
    const memo = `${sitePrefix}_${userClean}`;
    
    const qrString = generateEMVCo(bin, acc, amount, memo);
    
    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    if (!isMobile) {
      alert("Tính năng mở App trực tiếp chỉ hoạt động trên ĐIỆN THOẠI.\n\nBạn vui lòng dùng điện thoại mở App ngân hàng để QUÉT MÃ QR đang hiển thị trên màn hình nhé!");
      return;
    }

    const encodedQr = encodeURIComponent(qrString);
    window.location.href = `https://dl.vietqr.io/pay?qr=${encodedQr}`;
  };

  const handleCancelPayment = () => {
    if (db && adminId && txId) {
      const txRef = doc(db, 'admins', adminId, 'transactions', txId);
      deleteDoc(txRef).catch(async (e) => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: txRef.path,
          operation: 'delete',
        }));
      });
    }
    toast({ title: "Đã hủy thanh toán" });
    router.back();
  };

  const handleDownloadCard = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 600;
    canvas.height = 400;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const brand = (systemConfig?.siteName || 'HOTSPOT').toUpperCase();
    
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, canvas.width - 10, canvas.height - 10);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 28px Arial';
    ctx.textAlign = 'center';
    ctx.fillText(`${brand} - THÔNG TIN TRUY CẬP`, canvas.width / 2, 80);
    ctx.strokeStyle = '#ffffff22';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(100, 110); ctx.lineTo(500, 110); ctx.stroke();
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '24px Arial';
    ctx.textAlign = 'left';
    ctx.fillText('Họ và tên:', 100, 160);
    ctx.fillText('Tên tài khoản:', 100, 210);
    ctx.fillText('Mật khẩu:', 100, 260);
    ctx.fillText('Gói cước:', 100, 310);
    ctx.fillText('Hết hạn:', 100, 360);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px Arial';
    ctx.fillText(userData?.fullName || fullName || 'Khách hàng', 300, 160);
    ctx.fillText(username || 'N/A', 300, 210);
    ctx.fillText(password || '---', 300, 260);
    ctx.fillText(planName, 300, 310);
    ctx.fillStyle = '#38bdf8';
    let expiryStr = 'Theo gói cước';
    if (userData?.expiredAt?.toDate) {
      expiryStr = format(userData.expiredAt.toDate(), 'dd/MM/yyyy', { locale: vi });
    }
    ctx.fillText(expiryStr, 300, 360);

    if (paymentConfig?.phone) {
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 18px Arial';
      ctx.textAlign = 'center';
      ctx.fillText(`HOTLINE HỖ TRỢ: ${paymentConfig.phone}`, canvas.width / 2, 385);
    } else {
      ctx.fillStyle = '#ffffff44';
      ctx.font = '12px Arial';
      ctx.textAlign = 'center';
      ctx.fillText('Vui lòng lưu lại thẻ này để đăng nhập Wi-Fi.', canvas.width / 2, 385);
    }

    const link = document.createElement('a');
    link.download = `${brand}_Account_${username}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const getBankIdShort = (bankName: string) => {
    if (!bankName) return 'vcb';
    const match = bankName.match(/\(([^)]+)\)/);
    if (match && match[1]) return match[1].toLowerCase().trim();
    return bankName.toLowerCase().trim().split(' ')[0];
  };

  const bankId = getBankIdShort(paymentConfig?.bankName || '');
  const qrUrl = paymentConfig ? `https://img.vietqr.io/image/${bankId}-${paymentConfig.accountNo}-print.png?amount=${amount}&addInfo=${encodeURIComponent((systemConfig?.siteName || 'Hotspot') + '_' + username)}&accountName=${encodeURIComponent(paymentConfig.accountName)}` : '';

  if (status === 'success') {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-background">
        <Card className="w-full max-w-md text-center border-emerald-500/20 bg-emerald-500/5 animate-in zoom-in duration-300 rounded-[2rem] overflow-hidden shadow-2xl">
          <CardContent className="pt-12 space-y-6">
            <div className="w-24 h-24 bg-emerald-500 rounded-full flex items-center justify-center mx-auto shadow-lg shadow-emerald-500/20">
              <CheckCircle className="w-16 h-16 text-white" />
            </div>
            <h2 className="text-3xl font-black font-headline text-slate-800">Thành Công!</h2>
            <p className="text-slate-500 text-sm px-6">Tài khoản của bạn đã được kích hoạt. Vui lòng đăng nhập hoặc tải thẻ để lưu lại thông tin.</p>
            <div className="grid grid-cols-1 gap-3 px-6">
              <Button className="w-full h-14 bg-emerald-600 hover:bg-emerald-700 font-bold rounded-2xl shadow-xl shadow-emerald-500/10" onClick={() => window.location.href = systemConfig?.redirectUrl || 'http://google.com'}>Đăng Nhập Ngay</Button>
              <Button variant="outline" className="w-full h-14 rounded-2xl gap-2 font-bold" onClick={handleDownloadCard}><Ticket className="w-5 h-5 text-primary" /> Tải Thẻ Wi-Fi</Button>
            </div>
          </CardContent>
          <CardFooter className="bg-white/50 p-6 flex justify-center border-t border-emerald-100/20"><Button variant="ghost" asChild className="text-slate-400 font-bold"><Link href="/">Quay về trang chủ</Link></Button></CardFooter>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-slate-50 space-y-8 animate-in fade-in duration-500">
      <div className="max-w-md w-full text-center space-y-2">
        <h1 className="text-3xl font-black font-headline text-slate-800 uppercase tracking-tight">Thanh Toán VietQR</h1>
        <p className="text-slate-500 text-sm font-medium">Hệ thống sẽ tự động kích hoạt sau khi nhận được tiền</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl w-full">
        <Card className="bg-white border-none overflow-hidden shadow-2xl rounded-[2.5rem]">
          <CardHeader className="bg-slate-50/80 border-b border-slate-100 flex flex-row justify-between items-center px-8 py-5">
            <CardTitle className="text-lg font-bold flex items-center gap-2 text-slate-700"><Landmark className="w-5 h-5 text-primary" /> {paymentConfig?.bankName || 'Đang tải...'}</CardTitle>
            <div className="text-primary font-black font-mono text-sm bg-primary/10 px-4 py-1.5 rounded-full">{formatTime(countdown)}</div>
          </CardHeader>
          <CardContent className="flex items-center justify-center p-12">
            {isLoadingConfig ? <Loader2 className="animate-spin text-primary w-8 h-8" /> : (
              <div className="bg-white p-4 rounded-3xl shadow-inner border border-slate-50 relative group">
                {qrUrl && <Image src={qrUrl} alt="VietQR" width={300} height={300} className="rounded-2xl transition-transform group-hover:scale-[1.02]" unoptimized />}
                {status === 'verifying' && <div className="absolute inset-0 bg-white/90 backdrop-blur-sm rounded-3xl flex flex-col items-center justify-center gap-4"><RefreshCw className="w-12 h-12 text-primary animate-spin" /><p className="text-sm font-black text-primary uppercase tracking-widest">Đang kiểm tra...</p></div>}
              </div>
            )}
          </CardContent>
          <CardFooter className="bg-slate-50/50 flex flex-col gap-3 p-8 text-sm border-t border-slate-100">
            <div className="w-full flex justify-between items-center"><span className="text-slate-500 font-bold uppercase text-[10px] tracking-widest">Số tiền</span><span className="font-black text-primary text-2xl tabular-nums">{Number(amount).toLocaleString()}đ</span></div>
            <div className="w-full flex justify-between items-center"><span className="text-slate-500 font-bold uppercase text-[10px] tracking-widest">Nội dung</span><span className="font-black text-accent-foreground bg-accent/10 px-3 py-1 rounded-lg">{(systemConfig?.siteName || 'Hotspot')}_{username}</span></div>
          </CardFooter>
        </Card>
        <div className="flex flex-col gap-4">
          <Card className="bg-white border-none rounded-[2.5rem] shadow-sm"><CardContent className="pt-8 px-8 space-y-4 text-[11px] text-slate-500 font-medium leading-relaxed">
            <div className="flex gap-3"><div className="w-5 h-5 rounded-full bg-blue-50 text-blue-500 flex items-center justify-center shrink-0">1</div><p>Giữ nguyên nội dung chuyển khoản để hệ thống nhận diện đơn hàng.</p></div>
            <div className="flex gap-3"><div className="w-5 h-5 rounded-full bg-blue-50 text-blue-500 flex items-center justify-center shrink-0">2</div><p>Kích hoạt tự động sau 30-60 giây khi ngân hàng báo có tiền.</p></div>
            <div className="flex gap-3"><div className="w-5 h-5 rounded-full bg-blue-50 text-blue-500 flex items-center justify-center shrink-0">3</div><p>Hotline hỗ trợ: <span className="text-primary font-bold">{paymentConfig?.phone || 'Liên hệ Admin'}</span></p></div>
          </CardContent></Card>
          
          <Button 
            className="w-full h-16 bg-primary hover:bg-primary/90 text-white font-black text-lg rounded-2xl shadow-xl shadow-primary/20 gap-3 transition-all active:scale-95"
            onClick={moTrangTrungGianVietQR}
            disabled={status === 'verifying'}
          >
            <div className="bg-white p-1.5 rounded-lg shadow-sm">
              <Image src="https://img.vietqr.io/image/vietqr.png" alt="VietQR" width={28} height={14} unoptimized />
            </div>
            Mở App Ngân hàng
          </Button>

          <Button className="w-full h-16 font-black text-lg rounded-2xl border-2 hover:bg-slate-50 transition-all active:scale-95" variant="outline" onClick={handleManualVerification} disabled={status === 'verifying'}>{status === 'verifying' ? "Đang kiểm tra..." : "Tôi Đã Thanh Toán"}</Button>
          
          <AlertDialog open={showCancelDialog} onOpenChange={setShowCancelDialog}>
            <AlertDialogTrigger asChild>
              <Button variant="ghost" className="text-slate-400 font-bold hover:bg-red-50 hover:text-red-500 transition-colors h-12 rounded-xl">Quay lại</Button>
            </AlertDialogTrigger>
            <AlertDialogContent className="rounded-[2.5rem] p-8 border-none shadow-2xl">
              <AlertDialogHeader>
                <AlertDialogTitle className="flex items-center gap-3 text-2xl font-black text-slate-800">
                  <AlertTriangle className="w-8 h-8 text-red-500" /> Hủy thanh toán?
                </AlertDialogTitle>
                <AlertDialogDescription className="text-slate-500 text-sm font-medium leading-relaxed">
                  Nếu bạn chưa chuyển tiền, bạn có thể hủy giao dịch này. Mọi dữ liệu tạm thời sẽ bị xóa khỏi hệ thống.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter className="gap-3 sm:gap-0 mt-6">
                <AlertDialogCancel className="rounded-2xl h-14 font-black bg-slate-50 border-none">Tiếp tục</AlertDialogCancel>
                <AlertDialogAction onClick={handleCancelPayment} className="rounded-2xl h-14 bg-red-500 hover:bg-red-600 font-black text-white shadow-xl shadow-red-500/20">
                  Xác nhận hủy
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>
    </div>
  );
}

export default function PaymentPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><Loader2 className="animate-spin text-primary w-12 h-12" /></div>}>
      <PaymentContent />
    </Suspense>
  );
}
