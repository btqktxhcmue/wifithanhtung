
"use client";

import { useState, useEffect, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { CheckCircle, Ticket, Home, Loader2, Landmark } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { useFirestore } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { format } from 'date-fns';
import { vi } from 'date-fns/locale';

function SuccessContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { db } = useFirestore();
  
  const adminId = searchParams.get('adminId');
  const username = searchParams.get('username');
  
  const [userData, setUserData] = useState<any>(null);
  const [systemConfig, setSystemConfig] = useState<any>(null);
  const [paymentConfig, setPaymentConfig] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function fetchInfo() {
      if (!db || !adminId || !username) return;
      try {
        const sysSnap = await getDoc(doc(db, 'admins', adminId, 'settings', 'system'));
        if (sysSnap.exists()) setSystemConfig(sysSnap.data());

        const paySnap = await getDoc(doc(db, 'admins', adminId, 'settings', 'payment'));
        if (paySnap.exists()) setPaymentConfig(paySnap.data());

        const userFsId = username.replace(/[^a-zA-Z0-9]/g, '_');
        const userSnap = await getDoc(doc(db, 'admins', adminId, 'hotspot_users', userFsId));
        if (userSnap.exists()) setUserData(userSnap.data());
      } catch (e) {} finally { setIsLoading(false); }
    }
    fetchInfo();
  }, [db, adminId, username]);

  const handleDownloadCard = () => {
    if (!userData) return;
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

    // Header
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 28px Arial';
    ctx.textAlign = 'center';
    ctx.fillText(`${brand} - THÔNG TIN TRUY CẬP`, canvas.width / 2, 65);

    // Hotline right under header
    if (paymentConfig?.phone) {
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 18px Arial';
      ctx.textAlign = 'center';
      ctx.fillText(`HOTLINE HỖ TRỢ: ${paymentConfig.phone}`, canvas.width / 2, 100);
    }

    // Divider
    ctx.strokeStyle = '#ffffff22';
    ctx.lineWidth = 2;
    ctx.beginPath(); 
    ctx.moveTo(100, 120); 
    ctx.lineTo(500, 120); 
    ctx.stroke();

    // Data labels
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '22px Arial';
    ctx.textAlign = 'left';
    ctx.fillText('Họ và tên:', 100, 170);
    ctx.fillText('Tên tài khoản:', 100, 215);
    ctx.fillText('Mật khẩu:', 100, 260);
    ctx.fillText('Gói cước:', 100, 305);
    ctx.fillText('Hết hạn:', 100, 350);

    // Data values
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px Arial';
    ctx.fillText(userData.fullName || 'Khách hàng', 300, 170);
    ctx.fillText(userData.username || 'N/A', 300, 215);
    ctx.fillText(userData.password || '---', 300, 260);
    ctx.fillText(userData.planName || 'Gói cước', 300, 305);
    
    ctx.fillStyle = '#38bdf8';
    let expiryStr = 'Đang kích hoạt...';
    if (userData.expiredAt?.toDate) {
      expiryStr = format(userData.expiredAt.toDate(), 'dd/MM/yyyy', { locale: vi });
    }
    ctx.fillText(expiryStr, 300, 350);

    // Bottom note
    ctx.fillStyle = '#ffffff44';
    ctx.font = '12px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('Vui lòng lưu lại thẻ này để đăng nhập Wi-Fi.', canvas.width / 2, 385);

    const link = document.createElement('a');
    link.download = `${brand}_Account_${username}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  if (isLoading) return <div className="min-h-screen flex items-center justify-center"><Loader2 className="animate-spin text-primary w-12 h-12" /></div>;

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50">
      <Card className="w-full max-w-md text-center border-emerald-500/20 bg-emerald-500/5 animate-in zoom-in duration-300 rounded-[2rem] overflow-hidden shadow-2xl">
        <CardContent className="pt-12 space-y-6">
          <div className="w-24 h-24 bg-emerald-500 rounded-full flex items-center justify-center mx-auto shadow-lg shadow-emerald-500/20">
            <CheckCircle className="w-16 h-16 text-white" />
          </div>
          <h2 className="text-3xl font-black font-headline text-slate-800">Thanh Toán Xong!</h2>
          <p className="text-slate-500 text-sm px-6">Hệ thống đang đồng bộ dữ liệu tới Router MikroTik trong giây lát.</p>
          
          <div className="grid grid-cols-1 gap-3 px-6">
            <Button 
              className="w-full h-14 bg-emerald-600 hover:bg-emerald-700 font-bold rounded-2xl shadow-xl shadow-emerald-500/10" 
              onClick={() => window.location.href = systemConfig?.redirectUrl || 'http://google.com'}
            >
              Đăng Nhập Wi-Fi Ngay
            </Button>
            <Button variant="outline" className="w-full h-14 rounded-2xl gap-2 font-bold" onClick={handleDownloadCard}>
              <Ticket className="w-5 h-5 text-primary" /> Tải Thẻ Wi-Fi Của Bạn
            </Button>
          </div>
        </CardContent>
        <CardFooter className="bg-white/50 p-6 flex justify-center border-t border-emerald-100/20">
          <Button variant="ghost" asChild className="text-slate-400 font-bold">
            <Link href="/"><Home className="w-4 h-4 mr-2" /> Quay về trang chủ</Link>
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}

export default function SuccessPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><Loader2 className="animate-spin text-primary w-12 h-12" /></div>}>
      <SuccessContent />
    </Suspense>
  );
}
