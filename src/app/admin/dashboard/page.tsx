
"use client";

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { 
  LayoutDashboard, 
  Settings, 
  Users, 
  CreditCard, 
  Activity, 
  MessageSquareCode, 
  LogOut, 
  Bell, 
  Search,
  Plus,
  ArrowUpRight,
  TrendingUp,
  Cpu,
  Zap,
  Package
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import MikroTikConfig from '@/app/admin/components/mikrotik-config';
import RouterAssistant from '@/app/admin/components/router-assistant';
import PlanManagement from '@/app/admin/components/plan-management';
import { useAuth, useUser } from '@/firebase';
import { signOut } from 'firebase/auth';

export default function AdminDashboard() {
  const router = useRouter();
  const { auth } = useAuth();
  const { user, loading } = useUser();
  const [activeTab, setActiveTab] = useState('overview');

  useEffect(() => {
    if (!loading && !user) {
      router.push('/admin/login');
    }
  }, [user, loading, router]);

  const handleLogout = async () => {
    if (!auth) return;
    await signOut(auth);
    router.push('/admin/login');
  };

  if (loading || !user) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-background">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary"></div>
      </div>
    );
  }

  const navItems = [
    { id: 'overview', icon: LayoutDashboard, label: 'Tổng quan' },
    { id: 'users', icon: Users, label: 'Người dùng Hotspot' },
    { id: 'payments', icon: CreditCard, label: 'Giao dịch' },
    { id: 'plans', icon: Package, label: 'Quản lý Gói cước' },
    { id: 'mikrotik', icon: Cpu, label: 'Cấu hình MikroTik' },
    { id: 'assistant', icon: MessageSquareCode, label: 'Trợ lý AI' },
    { id: 'settings', icon: Settings, label: 'Cài đặt hệ thống' },
  ];

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      {/* Sidebar */}
      <aside className="w-64 border-r border-white/5 bg-card/50 flex flex-col">
        <div className="p-6">
          <div className="flex items-center gap-2 mb-8">
            <div className="p-1.5 bg-primary/20 rounded-lg">
              <Activity className="w-5 h-5 text-primary" />
            </div>
            <span className="text-lg font-bold font-headline">WiFiLink <span className="text-accent">Pro</span></span>
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all ${
                  activeTab === item.id 
                  ? 'bg-primary text-primary-foreground font-semibold' 
                  : 'text-muted-foreground hover:bg-white/5 hover:text-white'
                }`}
              >
                <item.icon className="w-4 h-4" />
                {item.label}
              </button>
            ))}
          </nav>
        </div>

        <div className="mt-auto p-6 border-t border-white/5">
          <Button variant="ghost" className="w-full justify-start text-muted-foreground hover:text-red-400" onClick={handleLogout}>
            <LogOut className="w-4 h-4 mr-3" /> Đăng xuất
          </Button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Topbar */}
        <header className="h-16 border-b border-white/5 flex items-center justify-between px-8 bg-card/20 backdrop-blur-sm">
          <div className="relative w-96">
            <Search className="absolute left-3 top-2.5 w-4 h-4 text-muted-foreground" />
            <Input placeholder="Tìm kiếm người dùng, giao dịch..." className="pl-10 bg-white/5 border-none h-10" />
          </div>
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" className="relative">
              <Bell className="w-5 h-5 text-muted-foreground" />
              <span className="absolute top-2.5 right-2.5 w-2 h-2 bg-accent rounded-full border-2 border-background" />
            </Button>
            <div className="h-8 w-px bg-white/10" />
            <div className="flex items-center gap-3">
              <div className="text-right">
                <p className="text-xs font-semibold">{user.displayName || 'Quản trị viên'}</p>
                <p className="text-[10px] text-muted-foreground">{user.email}</p>
              </div>
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary to-accent overflow-hidden">
                {user.photoURL ? (
                  <img src={user.photoURL} alt="Avatar" className="w-full h-full object-cover" />
                ) : (
                   <div className="w-full h-full flex items-center justify-center bg-secondary text-[10px] font-bold">AD</div>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-8 custom-scrollbar">
          {activeTab === 'overview' && (
            <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500">
              <div className="flex justify-between items-end">
                <div>
                  <h2 className="text-3xl font-bold font-headline">Tổng quan Bảng điều khiển</h2>
                  <p className="text-muted-foreground">Trạng thái thời gian thực của mạng hotspot</p>
                </div>
                <Button className="gap-2">
                  <Plus className="w-4 h-4" /> Thêm người dùng
                </Button>
              </div>

              {/* Stats Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                {[
                  { label: 'Tổng Doanh Thu', value: '12.450.000đ', change: '+12.5%', icon: CreditCard, color: 'text-green-400' },
                  { label: 'Phiên Đang Hoạt Động', value: '1.284', change: '+8.2%', icon: Users, color: 'text-primary' },
                  { label: 'Tải Router', value: '24%', change: 'Bình thường', icon: Activity, color: 'text-accent' },
                  { label: 'Đơn Chờ Xử Lý', value: '12', change: '-4', icon: TrendingUp, color: 'text-orange-400' },
                ].map((stat, idx) => (
                  <Card key={idx} className="bg-card/40 border-white/5">
                    <CardContent className="p-6">
                      <div className="flex justify-between items-start mb-4">
                        <div className={`p-2 rounded-lg bg-white/5 ${stat.color}`}>
                          <stat.icon className="w-5 h-5" />
                        </div>
                        <Badge variant="outline" className="text-[10px] border-white/10">{stat.change}</Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">{stat.label}</p>
                      <h3 className="text-2xl font-bold mt-1 font-headline">{stat.value}</h3>
                    </CardContent>
                  </Card>Stat
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Recent Activity */}
                <Card className="lg:col-span-2 bg-card/40 border-white/5">
                  <CardHeader>
                    <div className="flex justify-between items-center">
                      <CardTitle className="text-lg">Đăng Ký Gần Đây</CardTitle>
                      <Button variant="ghost" size="sm" className="text-xs">Xem tất cả</Button>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-6">
                      {[
                        { name: 'Nguyễn Văn A', plan: 'Gói Tuần', time: '2 phút trước', status: 'Thành công' },
                        { name: 'Trần Thị B', plan: 'Gói Ngày', time: '15 phút trước', status: 'Thành công' },
                        { name: 'Lê Văn C', plan: 'Gói Tháng', time: '1 giờ trước', status: 'Đang chờ' },
                        { name: 'Phạm Minh D', plan: 'Gói Tuần', time: '3 giờ trước', status: 'Thành công' },
                      ].map((item, idx) => (
                        <div key={idx} className="flex items-center justify-between p-3 rounded-xl hover:bg-white/5 transition-colors border border-transparent hover:border-white/5">
                          <div className="flex items-center gap-4">
                            <div className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center font-bold text-xs">
                              {item.name[0]}
                            </div>
                            <div>
                              <p className="text-sm font-semibold">{item.name}</p>
                              <p className="text-xs text-muted-foreground">{item.plan} • {item.time}</p>
                            </div>
                          </div>
                          <Badge className={item.status === 'Thành công' ? 'bg-green-500/20 text-green-400 border-green-500/20' : 'bg-orange-500/20 text-orange-400 border-orange-500/20'}>
                            {item.status}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>

                {/* Network Health */}
                <Card className="bg-card/40 border-white/5">
                  <CardHeader>
                    <CardTitle className="text-lg">Sức Khỏe Hệ Thống</CardTitle>
                    <CardDescription>Chẩn đoán router thời gian thực</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <div className="space-y-2">
                      <div className="flex justify-between text-xs">
                        <span className="text-muted-foreground">Sử dụng CPU</span>
                        <span>42%</span>
                      </div>
                      <Progress value={42} className="h-1.5" />
                    </div>
                    <div className="space-y-2">
                      <div className="flex justify-between text-xs">
                        <span className="text-muted-foreground">Bộ nhớ khả dụng</span>
                        <span>86%</span>
                      </div>
                      <Progress value={86} className="h-1.5 bg-accent/10" />
                    </div>
                    <div className="space-y-2">
                      <div className="flex justify-between text-xs">
                        <span className="text-muted-foreground">Lưu trữ</span>
                        <span>12%</span>
                      </div>
                      <Progress value={12} className="h-1.5 bg-primary/10" />
                    </div>

                    <div className="pt-4 border-t border-white/5">
                      <div className="flex items-center gap-3 p-3 bg-accent/5 rounded-xl border border-accent/10">
                        <div className="p-2 bg-accent/20 rounded-lg">
                          <Zap className="w-4 h-4 text-accent" />
                        </div>
                        <div>
                          <p className="text-xs font-bold">Trạng thái API: Trực tuyến</p>
                          <p className="text-[10px] text-muted-foreground">Kiểm tra lần cuối 3 giây trước</p>
                        </div>
                        <ArrowUpRight className="ml-auto w-4 h-4 text-accent" />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          )}

          {activeTab === 'mikrotik' && <MikroTikConfig />}
          {activeTab === 'assistant' && <RouterAssistant />}
          {activeTab === 'plans' && <PlanManagement />}
          
          {['users', 'payments', 'settings'].includes(activeTab) && (
            <div className="flex flex-col items-center justify-center h-[60vh] text-center">
              <div className="w-16 h-16 bg-white/5 rounded-full flex items-center justify-center mb-4">
                <Settings className="w-8 h-8 text-muted-foreground" />
              </div>
              <h3 className="text-xl font-bold font-headline">Phần này đang được xây dựng</h3>
              <p className="text-muted-foreground">Mô-đun này nằm trong lộ trình cập nhật phiên bản 2.0.</p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
