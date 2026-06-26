
"use client";

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { XCircle, Home, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';

function CancelContent() {
  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50">
      <Card className="w-full max-w-md text-center border-red-500/20 bg-red-500/5 animate-in zoom-in duration-300 rounded-[2rem] overflow-hidden shadow-2xl">
        <CardContent className="pt-12 space-y-6">
          <div className="w-24 h-24 bg-red-500 rounded-full flex items-center justify-center mx-auto shadow-lg shadow-red-500/20">
            <XCircle className="w-16 h-16 text-white" />
          </div>
          <h2 className="text-3xl font-black font-headline text-slate-800">Đã Hủy Giao Dịch</h2>
          <p className="text-slate-500 text-sm px-6">Bạn vừa chọn hủy thanh toán trên hệ thống PayOS. Giao dịch này sẽ được loại bỏ khỏi danh sách chờ.</p>
          
          <div className="px-6">
            <Button className="w-full h-14 bg-slate-800 hover:bg-slate-900 font-bold rounded-2xl shadow-xl" asChild>
              <Link href="/">Chọn Gói Khác</Link>
            </Button>
          </div>
        </CardContent>
        <CardFooter className="bg-white/50 p-6 flex justify-center border-t border-red-100/20">
          <Button variant="ghost" asChild className="text-slate-400 font-bold">
            <Link href="/"><Home className="w-4 h-4 mr-2" /> Quay về trang chủ</Link>
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}

export default function CancelPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center">...</div>}>
      <CancelContent />
    </Suspense>
  );
}
