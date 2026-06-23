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
import { testMikroTikConnection } from '@/actions/mikrotik';

export default function MikroTikConfig() {
  const { toast } = useToast();
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [connectionType, setConnectionType] = useState('rest');
  
  // State cho form cấu hình
  const [config, setConfig] = useState({
    host: '192.168.88.1',
    port: '443',
    username: 'admin',
    password: '',
  });

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { id, value } = e.target;
    setConfig(prev => ({ ...prev, [id]: value }));
  };

  const handleSave = () => {
    setIsSaving(true);
    // Giả lập lưu cấu hình vào Firestore trong tương lai
    setTimeout(() => {
      setIsSaving(false);
      toast({
        title: "Đã lưu cấu hình",
        description: "Thông tin kết nối MikroTik v7 đã được cập nhật thành công.",
      });
    }, 1000);
  };

  const handleTestConnection = async () => {
    setIsTesting(true);
    
    try {
      const result = await testMikroTikConnection({
        ...config,
        connectionType
      });

      if (result.success) {
        toast({
          title: "Kết nối thành công!",
          description: result.message,
        });
      } else {
        toast({
          variant: "destructive",
          title: "Kết nối thất bại",
          description: result.message,
        });
      }
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Lỗi hệ thống",
        description: "Đã xảy ra lỗi không mong muốn khi thực hiện Server Action.",
      });
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500">
      <div>
        <h2 className="text-3xl font-bold font-headline">Cấu Hình Kết Nối MikroTik v7</h2>
        <p className="text-muted-foreground">Quản lý thông tin kết nối an toàn qua Server-side để tránh lỗi CORS</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* MikroTik v7 API Settings */}
        <Card className="bg-card/40 border-white/5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Cpu className="w-5 h-5 text-primary" /> RouterOS v7 API & REST
            </CardTitle>
            <CardDescription>Sử dụng REST API để có hiệu năng tốt nhất trên bản v7</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Loại kết nối</Label>
              <Select defaultValue="rest" onValueChange={(val) => {
                setConnectionType(val);
                setConfig(prev => ({ ...prev, port: val === 'rest' ? '443' : '8728' }));
              }}>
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
                  <Input 
                    id="host" 
                    value={config.host} 
                    onChange={handleInputChange}
                    className="pl-10 bg-white/5 border-white/10" 
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="port">Cổng kết nối</Label>
                <Input 
                  id="port" 
                  value={config.port} 
                  onChange={handleInputChange}
                  className="bg-white/5 border-white/10" 
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="username">Tài khoản quản trị</Label>
              <div className="relative">
                <Shield className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                <Input 
                  id="username" 
                  value={config.username} 
                  onChange={handleInputChange}
                  className="pl-10 bg-white/5 border-white/10" 
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Mật khẩu</Label>
              <div className="relative">
                <Key className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                <Input 
                  id="password" 
                  type="password" 
                  placeholder="Nhập mật khẩu router"
                  value={config.password} 
                  onChange={handleInputChange}
                  className="pl-10 bg-white/5 border-white/10" 
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-4">
              <div className="space-y-0.5">
                <Label>Xác thực qua Server-side</Label>
                <p className="text-xs text-muted-foreground">Tự động kích hoạt để bảo mật và tránh CORS</p>
              </div>
              <Switch checked={true} disabled />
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
              {isTesting ? "Đang kết nối qua Server..." : "Kiểm Tra Kết Nối v7"}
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
              <Label>Webhook Trạng thái v7</Label>
              <div className="p-3 bg-white/5 rounded-lg border border-dashed border-white/10">
                <p className="text-[10px] text-muted-foreground break-all">
                  https://{typeof window !== 'undefined' ? window.location.hostname : 'api.wifilink.net'}/v7/webhook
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
              <h4 className="font-bold mb-1">Kiến trúc Server-side cho v7</h4>
              <p className="text-sm text-muted-foreground">
                Để vượt qua chính sách CORS của trình duyệt, mọi yêu cầu tới MikroTik RouterOS v7 hiện được thực hiện thông qua <b>Next.js Server Actions</b>. Điều này giúp bảo vệ thông tin đăng nhập của bạn và đảm bảo khả năng tương thích 100% với REST API.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
