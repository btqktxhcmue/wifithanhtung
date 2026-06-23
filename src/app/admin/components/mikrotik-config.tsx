"use client";

import { useState } from 'react';
import { Cpu, Server, Shield, Key, Landmark, User, CreditCard, Save, RefreshCw, Globe, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';

export default function MikroTikConfig() {
  const { toast } = useToast();
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [connectionType, setConnectionType] = useState('rest');

  const handleSave = () => {
    setIsSaving(true);
    // Giả lập lưu cấu hình
    setTimeout(() => {
      setIsSaving(false);
      toast({
        title: "Đã lưu cấu hình",
        description: "Thông tin kết nối MikroTik v7 đã được cập nhật thành công.",
      });
    }, 1500);
  };

  const handleTestConnection = () => {
    setIsTesting(true);
    // Giả lập kiểm tra kết nối tới RouterOS v7 REST API
    setTimeout(() => {
      setIsTesting(false);
      const isSuccess = Math.random() > 0.3; // Tỷ lệ thành công giả lập
      
      if (isSuccess) {
        toast({
          title: "Kết nối thành công!",
          description: "Đã thiết lập liên kết an toàn tới MikroTik RouterOS v7 qua REST API.",
        });
      } else {
        toast({
          variant: "destructive",
          title: "Kết nối thất bại",
          description: "Không thể truy cập REST API. Vui lòng kiểm tra địa chỉ IP, Port và quyền truy cập trong /ip/service.",
        });
      }
    }, 2000);
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500">
      <div>
        <h2 className="text-3xl font-bold font-headline">Cấu Hình Kết Nối MikroTik v7</h2>
        <p className="text-muted-foreground">Quản lý thông tin kết nối an toàn cho RouterOS v7</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* MikroTik v7 API Settings */}
        <Card className="bg-card/40 border-white/5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Cpu className="w-5 h-5 text-primary" /> RouterOS v7 API & REST
            </CardTitle>
            <CardDescription>Cấu hình phương thức kết nối tới router v7 của bạn</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Loại kết nối</Label>
              <Select defaultValue="rest" onValueChange={setConnectionType}>
                <SelectTrigger className="bg-white/5 border-white/10">
                  <SelectValue placeholder="Chọn loại kết nối" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="rest">REST API (Khuyên dùng cho v7 - Port 443)</SelectItem>
                  <SelectItem value="api">API Truyền thống (Port 8728/8729)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="host">Địa chỉ IP / Domain</Label>
                <div className="relative">
                  <Server className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                  <Input id="host" defaultValue="192.168.88.1" className="pl-10 bg-white/5 border-white/10" />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="port">Cổng kết nối</Label>
                <Input id="port" defaultValue={connectionType === 'rest' ? '443' : '8728'} className="bg-white/5 border-white/10" />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="api_user">Tài khoản quản trị</Label>
              <div className="relative">
                <Shield className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                <Input id="api_user" defaultValue="admin" className="pl-10 bg-white/5 border-white/10" />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="api_pass">Mật khẩu</Label>
              <div className="relative">
                <Key className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                <Input id="api_pass" type="password" defaultValue="••••••••" className="pl-10 bg-white/5 border-white/10" />
              </div>
            </div>

            <div className="flex items-center justify-between pt-4">
              <div className="space-y-0.5">
                <Label>Xác thực SSL/HTTPS</Label>
                <p className="text-xs text-muted-foreground">Bắt buộc nếu sử dụng REST API trên v7</p>
              </div>
              <Switch checked={connectionType === 'rest'} />
            </div>
          </CardContent>
          <CardFooter className="border-t border-white/5 pt-6">
            <Button 
              variant="outline" 
              className="w-full gap-2 border-white/10 hover:bg-white/5"
              onClick={handleTestConnection}
              disabled={isTesting}
            >
              {isTesting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              Kiểm Tra Kết Nối v7
            </Button>
          </CardFooter>
        </Card>

        {/* Banking Settings */}
        <Card className="bg-card/40 border-white/5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Landmark className="w-5 h-5 text-accent" /> Cấu Hình VietQR
            </CardTitle>
            <CardDescription>Cài đặt để tự động hóa thanh toán</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="bank">Ngân hàng thụ hưởng</Label>
              <div className="relative">
                <Landmark className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                <Input id="bank" defaultValue="Vietcombank (VCB)" className="pl-10 bg-white/5 border-white/10" />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="account_no">Số tài khoản</Label>
              <div className="relative">
                <CreditCard className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                <Input id="account_no" defaultValue="123456789" className="pl-10 bg-white/5 border-white/10" />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="account_name">Tên chủ tài khoản</Label>
              <div className="relative">
                <User className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                <Input id="account_name" defaultValue="WIFILINK MANAGER" className="pl-10 bg-white/5 border-white/10" />
              </div>
            </div>
            <div className="space-y-2 pt-2">
              <Label>Webhook Kết Nối MikroTik v7</Label>
              <div className="p-3 bg-white/5 rounded-lg border border-dashed border-white/10">
                <p className="text-[10px] text-muted-foreground break-all">
                  https://api.wifilink.net/v7/webhook?token=pk_live_51...
                </p>
              </div>
            </div>
          </CardContent>
          <CardFooter className="border-t border-white/5 pt-6">
            <Button className="w-full gap-2 bg-primary text-primary-foreground hover:bg-primary/90" onClick={handleSave} disabled={isSaving}>
              {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {isSaving ? "Đang lưu..." : "Lưu Cấu Hình v7"}
            </Button>
          </CardFooter>
        </Card>
      </div>

      <Card className="bg-primary/5 border-primary/20">
        <CardContent className="p-6">
          <div className="flex items-start gap-4">
            <div className="p-3 bg-primary/20 rounded-2xl">
              <Globe className="w-6 h-6 text-primary" />
            </div>
            <div>
              <h4 className="font-bold mb-1">Tính năng RouterOS v7</h4>
              <p className="text-sm text-muted-foreground">
                Hệ thống WiFiLink đã được tối ưu cho kiến trúc v7. Chúng tôi khuyến nghị kích hoạt dịch vụ <b>REST API</b> trong <code>/ip/service</code> để có tốc độ phản hồi và bảo mật tốt nhất.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}