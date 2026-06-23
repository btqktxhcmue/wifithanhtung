"use client";

import { useState } from 'react';
import { Cpu, Server, Shield, Key, Landmark, User, CreditCard, Save, RefreshCw, Globe, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { testMikroTikConnection } from '@/actions/mikrotik';

export default function MikroTikConfig() {
  const { toast } = useToast();
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  
  // State cho form cấu hình, mặc định v7 REST API qua cổng 80
  const [config, setConfig] = useState({
    host: '192.168.88.1',
    port: '80',
    username: 'admin',
    password: '',
  });

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { id, value } = e.target;
    setConfig(prev => ({ ...prev, [id]: value }));
  };

  const handleSave = () => {
    setIsSaving(true);
    // Giả lập lưu cấu hình vào Firestore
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
        connectionType: 'rest' // Luôn sử dụng REST API cho v7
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
        description: "Đã xảy ra lỗi không mong muốn khi thực hiện kết nối máy chủ.",
      });
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500">
      <div>
        <h2 className="text-3xl font-bold font-headline">Cấu Hình MikroTik v7</h2>
        <p className="text-muted-foreground">Thiết lập kết nối an toàn qua REST API của RouterOS v7</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* MikroTik v7 API Settings */}
        <Card className="bg-card/40 border-white/5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Cpu className="w-5 h-5 text-primary" /> Thông tin RouterOS v7
            </CardTitle>
            <CardDescription>Kết nối qua Server-side để bảo mật và tránh lỗi CORS</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="host">Địa chỉ IP / Domain</Label>
                <div className="relative">
                  <Server className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                  <input 
                    id="host" 
                    value={config.host} 
                    onChange={handleInputChange}
                    className="flex h-10 w-full rounded-md border border-white/10 bg-white/5 px-3 py-2 pl-10 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50" 
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="port">Cổng (REST API)</Label>
                <input 
                  id="port" 
                  value={config.port} 
                  onChange={handleInputChange}
                  className="flex h-10 w-full rounded-md border border-white/10 bg-white/5 px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50" 
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="username">Tài khoản admin</Label>
              <div className="relative">
                <Shield className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                <input 
                  id="username" 
                  value={config.username} 
                  onChange={handleInputChange}
                  className="flex h-10 w-full rounded-md border border-white/10 bg-white/5 px-3 py-2 pl-10 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50" 
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Mật khẩu Router</Label>
              <div className="relative">
                <Key className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                <input 
                  id="password" 
                  type="password" 
                  placeholder="Nhập mật khẩu"
                  value={config.password} 
                  onChange={handleInputChange}
                  className="flex h-10 w-full rounded-md border border-white/10 bg-white/5 px-3 py-2 pl-10 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50" 
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-4">
              <div className="space-y-0.5">
                <Label>Giao thức REST v7</Label>
                <p className="text-xs text-muted-foreground">Luôn sử dụng REST API cho RouterOS v7</p>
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
              {isTesting ? "Đang kết nối..." : "Kiểm Tra Kết Nối v7"}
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
                <input id="bank" defaultValue="Vietcombank (VCB)" className="flex h-10 w-full rounded-md border border-white/10 bg-white/5 px-3 py-2 pl-10 text-sm ring-offset-background" />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="account_no">Số tài khoản</Label>
              <div className="relative">
                <CreditCard className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                <input id="account_no" defaultValue="123456789" className="flex h-10 w-full rounded-md border border-white/10 bg-white/5 px-3 py-2 pl-10 text-sm ring-offset-background" />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="account_name">Tên chủ tài khoản</Label>
              <div className="relative">
                <User className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                <input id="account_name" defaultValue="WIFILINK MANAGER" className="flex h-10 w-full rounded-md border border-white/10 bg-white/5 px-3 py-2 pl-10 text-sm ring-offset-background" />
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
                Mọi yêu cầu tới MikroTik RouterOS v7 hiện được thực hiện thông qua <b>Next.js Server Actions</b> để vượt qua CORS. Hệ thống sử dụng cổng 80 (HTTP) làm mặc định cho REST API.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
