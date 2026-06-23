
"use client";

import { useState } from 'react';
import { Cpu, Server, Shield, Key, Landmark, User, CreditCard, Save, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';

export default function MikroTikConfig() {
  const [isSaving, setIsSaving] = useState(false);

  const handleSave = () => {
    setIsSaving(true);
    setTimeout(() => setIsSaving(false), 1500);
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500">
      <div>
        <h2 className="text-3xl font-bold font-headline">Cài Đặt Kết Nối</h2>
        <p className="text-muted-foreground">Quản lý an toàn thông tin API MikroTik và thanh toán</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* MikroTik API Settings */}
        <Card className="bg-card/40 border-white/5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Cpu className="w-5 h-5 text-primary" /> MikroTik RouterOS API
            </CardTitle>
            <CardDescription>Cấu hình kết nối tới router của bạn</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="host">Host / Địa chỉ IP</Label>
                <div className="relative">
                  <Server className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                  <Input id="host" defaultValue="192.168.88.1" className="pl-10" />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="port">Cổng API</Label>
                <Input id="port" defaultValue="8728" />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="api_user">Tài khoản API</Label>
              <div className="relative">
                <Shield className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                <Input id="api_user" defaultValue="admin" className="pl-10" />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="api_pass">Mật khẩu API</Label>
              <div className="relative">
                <Key className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                <Input id="api_pass" type="password" defaultValue="••••••••" className="pl-10" />
              </div>
            </div>
            <div className="flex items-center justify-between pt-4">
              <div className="space-y-0.5">
                <Label>Sử dụng SSL (API-SSL)</Label>
                <p className="text-xs text-muted-foreground">Bật kết nối mã hóa (Cổng 8729)</p>
              </div>
              <Switch />
            </div>
          </CardContent>
          <CardFooter className="border-t border-white/5 pt-6">
            <Button variant="outline" className="w-full gap-2">
              <RefreshCw className="w-4 h-4" /> Kiểm Tra Kết Nối
            </Button>
          </CardFooter>
        </Card>

        {/* Banking Settings */}
        <Card className="bg-card/40 border-white/5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Landmark className="w-5 h-5 text-accent" /> Cấu Hình Thanh Toán
            </CardTitle>
            <CardDescription>Cài đặt để tạo mã VietQR</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="bank">Ngân hàng thụ hưởng</Label>
              <div className="relative">
                <Landmark className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                <Input id="bank" defaultValue="Vietcombank (VCB)" className="pl-10" />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="account_no">Số tài khoản</Label>
              <div className="relative">
                <CreditCard className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                <Input id="account_no" defaultValue="123456789" className="pl-10" />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="account_name">Tên chủ tài khoản</Label>
              <div className="relative">
                <User className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                <Input id="account_name" defaultValue="WIFILINK MANAGER" className="pl-10" />
              </div>
            </div>
            <div className="space-y-2 pt-2">
              <Label>Webhook Tự Động Kích Hoạt</Label>
              <div className="p-3 bg-white/5 rounded-lg border border-dashed border-white/10">
                <p className="text-[10px] text-muted-foreground break-all">
                  https://api.wifilink.net/webhook/payment/verify?token=pk_live_51...
                </p>
              </div>
            </div>
          </CardContent>
          <CardFooter className="border-t border-white/5 pt-6">
            <Button className="w-full gap-2" onClick={handleSave} disabled={isSaving}>
              <Save className="w-4 h-4" /> {isSaving ? "Đang lưu..." : "Lưu Cấu Hình"}
            </Button>
          </CardFooter>
        </Card>
      </div>

      <Card className="bg-primary/5 border-primary/20">
        <CardContent className="p-6">
          <div className="flex items-start gap-4">
            <div className="p-3 bg-primary/20 rounded-2xl">
              <Shield className="w-6 h-6 text-primary" />
            </div>
            <div>
              <h4 className="font-bold mb-1">Khuyến Nghị Bảo Mật</h4>
              <p className="text-sm text-muted-foreground">
                Chúng tôi khuyên bạn nên sử dụng một tài khoản API riêng trên MikroTik với quyền hạn hạn chế (hotspot, read, write) 
                thay vì tài khoản 'admin' chính để tăng cường bảo mật.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
