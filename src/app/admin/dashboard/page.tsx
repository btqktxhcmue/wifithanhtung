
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
  Package,
  Menu,
  X
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Sheet, SheetContent, SheetTrigger, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import Link from 'next/link';
import MikroTikConfig from '@/app/admin/components/mikrotik-config';
import RouterAssistant from '@/app/admin/components/router-assistant';
import PlanManagement from '@/app/admin/components/plan-management';
import UserManagement from '@/app/admin/components/user-management';
import TransactionHistory from '@/app/admin/components/transaction-history';
import SystemSettings from '@/app/admin/components/system-settings';
import { useAuth, useUser, useFirestore } from '@/firebase';
import { signOut } from 'firebase/auth';
import { collection, onSnapshot } from 'firebase/firestore';

export default function AdminDashboard() {
  const router = useRouter();
  const { auth } = useAuth();
  const { db } = useFirestore();
  const { user, loading } = useUser();
  const [activeTab, setActiveTab] = useState('overview');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  
  // Real-time stats
  const [stats, setStats] = useState({
    totalUsers: 0,
    activeUsers: 0,
    revenue: 0,
    pendingTx: 0
  });

  useEffect(() => {
    if (!loading && !user) {
      router.push('/admin/login');
    }
  }, [user, loading, router]);

  useEffect(() => {
    if (!db || !user) return;

    const usersRef = collection(db, 'admins', user.uid, 'hotspot_users');
    const unsubUsers = onSnapshot(usersRef, (snapshot) => {
      const all = snapshot.docs.map(d => d.data());
      setStats(prev => ({
        ...prev,
        totalUsers: all.length,
        activeUsers: all.filter(u => u.status === 'active').length
      }));
    });

    const txRef = collection(db, 'admins', user.uid, 'transactions');
    const unsubTx = onSnapshot(txRef, (snapshot) => {
      const all = snapshot.docs.map(d => d.data());
      const totalRev = all.filter(t => t.status === 'success').reduce((acc, curr) => acc + Number(curr.amount || 0), 0);
      setStats(prev => ({
        ...prev,
        revenue: totalRev,
        pendingTx: all.filter(t => t.status === 'pending').length
      }));
    });

    return () => {
      unsubUsers();
      unsubTx();
    };
  }, [db, user]);

  const handleLogout = async () => {
    if (!auth) return;
    await signOut(auth);
    router.push('/admin/login');
  };

  const navItems = [
    { id: 'overview', icon: LayoutDashboard, label: 'Tổng quan' },
    { id: 'users', icon: Users, label: 'Người dùng Hotspot' },
    { id: 'payments', icon: CreditCard, label: 'Giao dịch' },
    { id: 'plans', icon: Package, label: 'Quản lý Gói cước' },
    { id: 'mikrotik', icon: Cpu, label: 'Cấu hình MikroTik' },
    { id: 'assistant', icon: MessageSquareCode, label: 'Trợ lý AI' },
    { id: 'settings', icon: Settings, label: 'Cài đặt hệ thống' },
  ];

  if (loading || !user) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-background">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary"></div>
      </div>
    );
  }

  const SidebarContent = () => (
    <div className="flex flex-col h-full">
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
              onClick={() => {
                setActiveTab(item.id);
                setIsMobileMenuOpen(false);
              }}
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
    </div>
  );

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 border-r border-white/5 bg-card/50 flex-col">
        <SidebarContent />
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Topbar */}
        <header className="h-16 border-b border-white/5 flex items-center justify-between px-4 lg:px-8 bg-card/20 backdrop-blur-sm">
          <div className="flex items-center gap-4">
            {/* Mobile Menu Trigger */}
            <Sheet open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="lg:hidden">
                  <Menu className="w-6 h-6" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="p-0 w-64 bg-card border-r-white/5">
                <SheetHeader className="sr-only">
                  <SheetTitle>Menu Quản Trị</SheetTitle>
                </SheetHeader>
                <SidebarContent />
              </SheetContent>
            </Sheet>
            
            <div className="hidden md:relative md:block md:w-96">
              <Search className="absolute left-3 top-2.5 w-4 h-4 text-muted-foreground" />
              <Input placeholder="Tìm kiếm nhanh..." className="pl-10 bg-white/5 border-none h-10" />
            </div>
          </div>

          <div className="flex items-center gap-2 lg:gap-4">
            <Button variant="ghost" size="icon" className="relative hidden sm:flex">
              <Bell className="w-5 h-5 text-muted-foreground" />
              <span className="absolute top-2.5 right-2.5 w-2 h-2 bg-accent rounded-full border-2 border-background" />
            </Button>
            <div className="hidden sm:block h-8 w-px bg-white/10" />
            <div className="flex items-center gap-2 lg:gap-3">
              <div className="text-right hidden sm:block">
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
        <div className="flex-1 overflow-y-auto p-4 lg:p-8 custom-scrollbar">
          {activeTab === 'overview' && (
            <div className="space-y-6 lg:space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500">
              <div className="flex justify-between items-end">
                <div>
                  <h2 className="text-2xl lg:text-3xl font-bold font-headline">Tổng quan</h2>
                  <p className="text-muted-foreground text-sm">Trạng thái thời gian thực của mạng hotspot</p>
                </div>
              </div>

              {/* Stats Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-6">
                {[
                  { label: 'Doanh Thu', value: `${stats.revenue.toLocaleString()}đ`, change: 'Cập nhật tức thì', icon: CreditCard, color: 'text-green-400' },
                  { label: 'Người dùng Online', value: stats.activeUsers.toString(), change: `Trên tổng ${stats.totalUsers}`, icon: Users, color: 'text-primary' },
                  { label: 'Giao dịch chờ', value: stats.pendingTx.toString(), change: 'Cần xác thực', icon: TrendingUp, color: 'text-orange-400' },
                  { label: 'Trạng thái Router', value: 'Trực tuyến', change: 'Mọi thứ ổn định', icon: Activity, color: 'text-accent' },
                ].map((stat, idx) => (
                  <Card key={idx} className="bg-card/40 border-white/5">
                    <CardContent className="p-4 lg:p-6">
                      <div className="flex justify-between items-start mb-4">
                        <div className={`p-2 rounded-lg bg-white/5 ${stat.color}`}>
                          <stat.icon className="w-5 h-5" />
                        </div>
                        <Badge variant="outline" className="text-[9px] lg:text-[10px] border-white/10">{stat.change}</Badge>
                      </div>
                      <p className="text-xs lg:text-sm text-muted-foreground">{stat.label}</p>
                      <h3 className="text-xl lg:text-2xl font-bold mt-1 font-headline">{stat.value}</h3>
                    </CardContent>
                  </Card>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8">
                {/* Network Health */}
                <Card className="lg:col-span-2 bg-card/40 border-white/5">
                  <CardHeader>
                    <CardTitle className="text-lg">Tình trạng hệ thống</CardTitle>
                    <CardDescription>Giám sát tài nguyên máy chủ quản lý</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <div className="space-y-2">
                      <div className="flex justify-between text-xs">
                        <span className="text-muted-foreground">Sử dụng API MikroTik</span>
                        <span>Tốt (0.4s)</span>
                      </div>
                      <Progress value={20} className="h-1.5" />
                    </div>
                    <div className="space-y-2">
                      <div className="flex justify-between text-xs">
                        <span className="text-muted-foreground">Băng thông sử dụng (Trung bình)</span>
                        <span>125 Mbps</span>
                      </div>
                      <Progress value={65} className="h-1.5 bg-accent/10" />
                    </div>
                    <div className="pt-4 border-t border-white/5">
                      <div className="flex items-center gap-3 p-3 bg-accent/5 rounded-xl border border-accent/10">
                        <div className="p-2 bg-accent/20 rounded-lg">
                          <Zap className="w-4 h-4 text-accent" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-bold truncate">VietQR Webhook: Hoạt động</p>
                          <p className="text-[10px] text-muted-foreground truncate">Lắng nghe thông báo thanh toán thời gian thực</p>
                        </div>
                        <ArrowUpRight className="flex-shrink-0 w-4 h-4 text-accent" />
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Quick Info */}
                <Card className="bg-card/40 border-white/5">
                  <CardHeader>
                    <CardTitle className="text-lg">Thông tin nhanh</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="p-4 rounded-xl bg-white/5 border border-white/5 space-y-1">
                      <p className="text-xs text-muted-foreground">Phiên bản hệ thống</p>
                      <p className="text-sm font-bold">WiFiLink v1.5.0</p>
                    </div>
                    <div className="p-4 rounded-xl bg-white/5 border border-white/5 space-y-1">
                      <p className="text-xs text-muted-foreground">Địa chỉ IP quản trị</p>
                      <p className="text-sm font-bold">14.232.xxx.xxx</p>
                    </div>
                    <Button variant="outline" className="w-full text-xs h-9" asChild>
                      <Link href="/">Quay lại Trang chủ</Link>
                    </Button>
                  </CardContent>
                </Card>
              </div>
            </div>
          )}

          {activeTab === 'users' && <UserManagement />}
          {activeTab === 'payments' && <TransactionHistory />}
          {activeTab === 'mikrotik' && <MikroTikConfig />}
          {activeTab === 'assistant' && <RouterAssistant />}
          {activeTab === 'plans' && <PlanManagement />}
          {activeTab === 'settings' && <SystemSettings />}
        </div>
      </main>
    </div>
  );
}
