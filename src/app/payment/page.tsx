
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
  const [countdown, setCountdown] = useState(600); // 10 minutes

  useEffect(() => {
    if (countdown > 0 && status === 'pending') {
      const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [countdown, status]);

  const verifyPayment = () => {
    setStatus('verifying');
    // Mock verification delay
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
            <h2 className="text-3xl font-bold mb-2 font-headline">Payment Successful!</h2>
            <p className="text-muted-foreground mb-8">
              Your account has been provisioned on the MikroTik hotspot. 
              You can now connect to the Wi-Fi and log in with your credentials.
            </p>
            <Button size="lg" className="w-full bg-accent text-accent-foreground hover:bg-accent/90" asChild>
              <button onClick={() => window.location.href = 'http://mikrotik.hotspot/login'}>
                Go to Wi-Fi Login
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
        <h1 className="text-3xl font-bold font-headline">Complete Your Payment</h1>
        <p className="text-muted-foreground">Scan the VietQR code below to activate your account</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl w-full">
        <Card className="bg-card/40 border-white/5 overflow-hidden">
          <CardHeader className="bg-white/5 border-b border-white/5">
            <div className="flex justify-between items-center">
              <CardTitle className="text-lg">VietQR Scan</CardTitle>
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
                alt="VietQR Payment Code"
                width={280}
                height={280}
                className="rounded-lg"
              />
              <div className="absolute inset-0 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity bg-white/60 backdrop-blur-sm rounded-xl">
                <Button variant="outline" size="sm" onClick={() => window.open(`https://img.vietqr.io/image/970415-123456789-compact.png?amount=${amount}&addInfo=WiFiLink_${planId}&accountName=WIFILINK_MANAGER`, '_blank')}>
                  Download QR
                </Button>
              </div>
            </div>
          </CardContent>
          <CardFooter className="bg-white/5 flex flex-col gap-2 p-4">
            <div className="w-full flex justify-between text-sm">
              <span className="text-muted-foreground">Account Name:</span>
              <span className="font-semibold text-white">WIFILINK MANAGER</span>
            </div>
            <div className="w-full flex justify-between text-sm">
              <span className="text-muted-foreground">Amount to pay:</span>
              <span className="font-semibold text-primary">{Number(amount).toLocaleString()} VNĐ</span>
            </div>
          </CardFooter>
        </Card>

        <div className="flex flex-col gap-6">
          <Card className="bg-card/40 border-white/5">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-accent" /> How to pay
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex gap-4">
                <div className="w-6 h-6 rounded-full bg-primary/20 text-primary flex items-center justify-center text-xs font-bold flex-shrink-0">1</div>
                <p className="text-sm">Open your Mobile Banking or E-wallet app.</p>
              </div>
              <div className="flex gap-4">
                <div className="w-6 h-6 rounded-full bg-primary/20 text-primary flex items-center justify-center text-xs font-bold flex-shrink-0">2</div>
                <p className="text-sm">Select "Scan QR" and point to the code on the left.</p>
              </div>
              <div className="flex gap-4">
                <div className="w-6 h-6 rounded-full bg-primary/20 text-primary flex items-center justify-center text-xs font-bold flex-shrink-0">3</div>
                <p className="text-sm">Confirm payment. Your Wi-Fi will be activated automatically.</p>
              </div>
            </CardContent>
          </Card>

          <Alert className="bg-white/5 border-white/5">
            <ShieldCheck className="h-4 w-4 text-accent" />
            <AlertTitle>Instant Verification</AlertTitle>
            <AlertDescription className="text-xs">
              Our system checks for your payment every 10 seconds.
            </AlertDescription>
          </Alert>

          <Button 
            className="w-full h-14 font-bold text-lg" 
            onClick={verifyPayment}
            disabled={status === 'verifying'}
          >
            {status === 'verifying' ? (
              <>
                <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Verifying Transaction...
              </>
            ) : "I have paid"}
          </Button>

          <div className="flex items-center gap-2 justify-center text-xs text-muted-foreground">
            <AlertCircle className="w-3 h-3" />
            <span>Need help? Contact our support line.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
