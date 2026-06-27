"use client";

import { useState, useEffect } from 'react';
import { Share, PlusSquare, X, Download, Smartphone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function PWAInstallPrompt() {
  const [showPrompt, setShowPrompt] = useState(false);
  const [promptType, setPromptType] = useState<'android' | 'ios' | null>(null);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);

  useEffect(() => {
    // 1. Kiểm tra xem đã cài đặt chưa
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches 
      || (window.navigator as any).standalone 
      || document.referrer.includes('android-app://');

    if (isStandalone) return;

    // 2. Kiểm tra iOS
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as any).MSStream;
    
    // 3. Lắng nghe sự kiện install của Android/Chrome
    const handleBeforeInstallPrompt = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setPromptType('android');
      
      // Hiển thị sau 3 giây để không gây phiền ngay lập tức
      const timer = setTimeout(() => {
        const dismissed = localStorage.getItem('pwa_prompt_dismissed');
        if (!dismissed) setShowPrompt(true);
      }, 3000);
      return () => clearTimeout(timer);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    // 4. Nếu là iOS, hiển thị hướng dẫn riêng
    if (isIOS) {
      const timer = setTimeout(() => {
        const dismissed = localStorage.getItem('pwa_prompt_dismissed');
        if (!dismissed) {
          setPromptType('ios');
          setShowPrompt(true);
        }
      }, 5000);
      return () => clearTimeout(timer);
    }

    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setShowPrompt(false);
    }
    setDeferredPrompt(null);
  };

  const dismissPrompt = () => {
    setShowPrompt(false);
    // Lưu vào localStorage để không hiện lại trong 24h
    localStorage.setItem('pwa_prompt_dismissed', Date.now().toString());
  };

  if (!showPrompt) return null;

  return (
    <div className="fixed bottom-6 left-4 right-4 z-[100] animate-in slide-in-from-bottom-10 duration-500">
      <div className="bg-slate-900 text-white p-5 rounded-[2rem] shadow-2xl border border-white/10 relative overflow-hidden group">
        {/* Background Decoration */}
        <div className="absolute top-0 right-0 w-32 h-32 bg-primary/20 rounded-full blur-3xl -mr-16 -mt-16" />
        
        <button 
          onClick={dismissPrompt}
          className="absolute top-3 right-3 p-1.5 hover:bg-white/10 rounded-full transition-colors"
        >
          <X className="w-4 h-4 text-slate-400" />
        </button>

        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-primary rounded-2xl flex items-center justify-center shrink-0 shadow-lg">
            <Smartphone className="w-6 h-6 text-white" />
          </div>
          <div className="flex-1 pr-6">
            <h4 className="font-black text-sm uppercase tracking-tight">Cài đặt Ứng dụng</h4>
            <p className="text-[11px] text-slate-400 leading-tight mt-0.5">Trải nghiệm WiFiLink mượt mà hơn trên màn hình chính của bạn.</p>
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-white/5">
          {promptType === 'android' ? (
            <Button 
              onClick={handleInstallClick}
              className="w-full h-11 bg-primary hover:bg-primary/90 text-white font-black rounded-xl gap-2 shadow-xl shadow-primary/20"
            >
              <Download className="w-4 h-4" /> CÀI ĐẶT NGAY
            </Button>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-[10px] font-bold text-slate-300">
                <span className="w-5 h-5 rounded-full bg-white/10 flex items-center justify-center text-white">1</span>
                <span>Nhấn vào biểu tượng <Share className="w-3 h-3 inline text-primary mx-0.5" /> ở thanh công cụ Safari</span>
              </div>
              <div className="flex items-center gap-2 text-[10px] font-bold text-slate-300">
                <span className="w-5 h-5 rounded-full bg-white/10 flex items-center justify-center text-white">2</span>
                <span>Chọn <PlusSquare className="w-3 h-3 inline text-primary mx-0.5" /> "Thêm vào màn hình chính"</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
