"use client";

import { useState, useEffect, useRef } from 'react';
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
  X,
  Layers,
  UserCheck,
  CalendarDays,
  HardDrive,
  Download,
  Upload,
  RefreshCw,
  Server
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
import HotspotProfiles from '@/app/admin/components/hotspot-profiles';
import MikroTikUsers from '@/app/admin/components/mikrotik-users';
import { useAuth, useUser, useFirestore } from '@/firebase';
import { signOut } from 'firebase/auth';
import { collection, onSnapshot } from 'firebase/firestore';
import { getMikroTikSystemStats } from '@/actions/mikrotik';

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
    totalRevenue: 0,
    monthlyRevenue: 0,
    yearlyRevenue: 0,
    pendingTx: 0
  });

  // Router Health Stats
  const [routers, setRouters] = useState<any[]>([]);
  const [routerHealth, setRouterHealth] = useState<{
    name: string;
    cpu: string;
    ram: string;
    rx: string;
    tx: string;
    isLoading: boolean;
  }>({
    name: 'Đang tải...',
    cpu: '0',
    ram: '0',
    rx: '0 Mbps',
    tx: '0 Mbps',
    isLoading: true
  });

  // For calculating current throughput (Mbps)
  const prevTrafficRef = useRef<{ rx: number; tx: number; time: number }>({ rx: 0, tx: 0, time: Date.now() });

  useEffect(() => {
    if (!loading && !user) {
      router.push('/admin/login');
    }
  }, [user, loading, router]);

  // Fetch routers to use for health monitoring
  useEffect(() => {
    if (!db || !user) return;
    const routersRef = collection(db, 'admins', user.uid, 'routers');
    const unsubscribe = onSnapshot(routersRef, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setRouters(docs);
    });
    return () => unsubscribe();
  }, [db, user]);

  // Polling Router Stats every 3 seconds
  useEffect(() => {
    if (routers.length === 0 || activeTab !== 'overview') return;

    const router = routers[0]; // Monitor the first router as primary
    
    const fetchHealth = async () => {
      try {
        const result = await getMikroTikSystemStats({
          host: router.host,
          port: router.port,
          username: router.username,
          password: router.password
        });

        if (result.success) {
          const { identity, resource, interfaces } = result;
          
          // CPU and RAM usage
          const cpuLoad = resource['cpu-load'] || '0';
          const totalRam = parseInt(resource['total-memory'] || '1');
          const freeRam = parseInt(resource['free-memory'] || '0');
          const ramUsage = Math.round(((totalRam - freeRam) / totalRam) * 100);

          // Calculate Traffic Rate (Mbps)
          let currentTotalRxBytes = 0;
          let currentTotalTxBytes = 0;
          interfaces.forEach((int: any) => {
            currentTotalRxBytes += parseInt(int['rx-byte'] || '0');
            currentTotalTxBytes += parseInt(int['tx-byte'] || '0');
          });

          const now = Date.now();
          const timeDiff = (now - prevTrafficRef.current.time) / 1000; // seconds
          
          let rxRateMbps = 0;
          let txRateMbps = 0;

          if (prevTrafficRef.current.rx > 0 && timeDiff > 0) {
            // Formula: (Current - Prev) * 8 (bits) / time / 1024^2 (Mega)
            rxRateMbps = ((currentTotalRxBytes - prevTrafficRef.current.rx) * 8) / timeDiff / (1024 * 1024);
            txRateMbps = ((currentTotalTxBytes - prevTrafficRef.current.tx) * 8) / timeDiff / (1024 * 1024);
          }

          // Update ref for next poll
          prevTrafficRef.current = { 
            rx: currentTotalRxBytes, 
            tx: currentTotalTxBytes, 
            time: now 
          };

          setRouterHealth({
            name: identity?.name || router.name,
            cpu: cpuLoad.toString(),
            ram: ramUsage.toString(),
            rx: rxRateMbps.toFixed(2) + ' Mbps',
            tx: txRateMbps.toFixed(2) + ' Mbps',
            isLoading: false
          });
        }
      } catch (e) {
        console.error("Health poll error:", e);
      }
    };

    fetchHealth();
    const interval = setInterval(fetchHealth, 3000);
    return () => clearInterval(interval);
  }, [routers, activeTab]);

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
      const now = new Date();
      const currentMonth = now.getMonth();
      const currentYear = now.getFullYear();

      const all = snapshot.docs.map(d => {
        const data = d.data();
        return {
          ...data,
          amount: Number(data.amount || 0),
          createdAtDate: data.createdAt?.toDate ? data.createdAt.toDate() : new Date()
        };
      });

      const successTx = all.filter(t => t.status === 'success');
      
      const totalRevenue = successTx.reduce((acc, curr) => acc + curr.amount, 0);
      
      const monthlyRevenue = successTx
        .filter(t => t.createdAtDate.getMonth() === currentMonth && t.createdAtDate.getFullYear() === currentYear)
        .reduce((acc, curr) => acc + curr.amount, 0);
        
      const yearlyRevenue = successTx
        .filter(t => t.createdAtDate.getFullYear() === currentYear)
        .reduce((acc, curr) => acc + curr.amount, 0);

      setStats(prev => ({
        ...prev,
        totalRevenue,
        monthlyRevenue,
        yearlyRevenue,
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
    { id: 'router-users', icon: UserCheck, label: 'Tài khoản Router' },
    { id: 'payments', icon: CreditCard, label: 'Giao dịch' },
    { id: 'plans', icon: Package, label: 'Quản lý Gói cước' },
    { id: 'profiles', icon: Layers, label: 'Dịch vụ MikroTik' },
    { id: 'mikrotik', icon: Cpu, label: 'Cấu hình MikroTik' },
    { id: 'assistant', icon: MessageSquareCode, label: 'Trợ lý AI' },
    { id: 'settings', icon: Settings, label: 'Cài đặt hệ thống' },
  ];

  if (loading || !user) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-white">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary"></div>
      </div>
    );
  }

  const SidebarContent = () => (
    <div className="flex flex-col h-full bg-white">
      <div className="p-6">
        <div className="flex items-center gap-2 mb-8">
          <div className="p-1.5 bg-primary/10 rounded-lg">
            <Activity className="w-5 h-5 text-primary" />
          </div>
          <span className="text-lg font-bold font-headline text-foreground">WiFiLink <span className="text-primary">Pro</span></span>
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
                ? 'bg-primary text-primary-foreground font-semibold shadow-md shadow-primary/20' 
                : 'text-muted-foreground hover:bg-slate-50 hover:text-primary'
              }`}
            >
              <item.icon className="w-4 h-4" />
              {item.label}
            </button>
          ))}
        </nav>
      </div>

      <div className="mt-auto p-6 border-t border-slate-100">
        <Button variant="ghost" className="w-full justify-start text-muted-foreground hover:text-red-500 hover:bg-red-50" onClick={handleLogout}>
          <LogOut className="w-4 h-4 mr-3" /> Đăng xuất
        </Button>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen bg-slate-50 overflow-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 border-r border-slate-100 bg-white flex-col">
        <SidebarContent />
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Topbar */}
        <header className="h-16 border-b border-slate-100 flex items-center justify-between px-4 lg:px-8 bg-white/80 backdrop-blur-sm">
          <div className="flex items-center gap-4">
            {/* Mobile Menu Trigger */}
            <Sheet open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="lg:hidden text-slate-600">
                  <Menu className="w-6 h-6" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="p-0 w-64 bg-white border-r-slate-100">
                <SheetHeader className="sr-only">
                  <SheetTitle>Menu Quản Trị</SheetTitle>
                </SheetHeader>
                <SidebarContent />
              </SheetContent>
            </Sheet>
            
            <div className="hidden md:relative md:block md:w-96">
              <Search className="absolute left-3 top-2.5 w-4 h-4 text-muted-foreground" />
              <Input placeholder="Tìm kiếm nhanh..." className="pl-10 bg-slate-50 border-none h-10 ring-offset-transparent focus-visible:ring-primary/20" />
            </div>
          </div>

          <div className="flex items-center gap-2 lg:gap-4">
            <Button variant="ghost" size="icon" className="relative hidden sm:flex text-slate-600 hover:bg-slate-50">
              <Bell className="w-5 h-5" />
              <span className="absolute top-2.5 right-2.5 w-2 h-2 bg-primary rounded-full border-2 border-white" />
            </Button>
            <div className="hidden sm:block h-8 w-px bg-slate-100" />
            <div className="flex items-center gap-2 lg:gap-3">
              <div className="text-right hidden sm:block">
                <p className="text-xs font-semibold text-slate-800">{user.displayName || 'Quản trị viên'}</p>
                <p className="text-[10px] text-muted-foreground">{user.email}</p>
              </div>
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary to-blue-400 overflow-hidden shadow-sm">
                {user.photoURL ? (
                  <img src={user.photoURL} alt="Avatar" className="w-full h-full object-cover" />
                ) : (
                   <div className="w-full h-full flex items-center justify-center bg-slate-100 text-primary text-[10px] font-bold">AD</div>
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
                  <h2 className="text-2xl lg:text-3xl font-bold font-headline text-slate-800">Tổng quan</h2>
                  <p className="text-muted-foreground text-sm">Trạng thái thời gian thực của mạng hotspot</p>
                </div>
              </div>

              {/* Stats Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-6">
                {[
                  { label: 'Doanh Thu Tháng', value: `${stats.monthlyRevenue.toLocaleString()}đ`, change: 'Tháng này', icon: CalendarDays, color: 'text-emerald-500', bg: 'bg-emerald-50' },
                  { label: 'Doanh Thu Năm', value: `${stats.yearlyRevenue.toLocaleString()}đ`, change: 'Năm nay', icon: TrendingUp, color: 'text-amber-500', bg: 'bg-amber-50' },
                  { label: 'Tổng Doanh Thu', value: `${stats.totalRevenue.toLocaleString()}đ`, change: 'Tất cả thời gian', icon: CreditCard, color: 'text-indigo-500', bg: 'bg-indigo-50' },
                  { label: 'Người dùng Online', value: stats.activeUsers.toString(), change: `Trên tổng ${stats.totalUsers}`, icon: Users, color: 'text-primary', bg: 'bg-blue-50' },
                ].map((stat, idx) => (
                  <Card key={idx} className="bg-white border-slate-100 shadow-sm">
                    <CardContent className="p-4 lg:p-6">
                      <div className="flex justify-between items-start mb-4">
                        <div className={`p-2 rounded-lg ${stat.bg} ${stat.color}`}>
                          <stat.icon className="w-5 h-5" />
                        </div>
                        <Badge variant="outline" className="text-[9px] lg:text-[10px] border-slate-100 bg-slate-50/50 text-slate-500">{stat.change}</Badge>
                      </div>
                      <p className="text-xs lg:text-sm text-muted-foreground">{stat.label}</p>
                      <h3 className="text-xl lg:text-2xl font-bold mt-1 font-headline text-slate-800">{stat.value}</h3>
                    </CardContent>
                  </Card>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8">
                {/* Network Health */}
                <Card className="lg:col-span-2 bg-white border-slate-100 shadow-sm">
                  <CardHeader className="flex flex-row items-center justify-between">
                    <div>
                      <CardTitle className="text-lg text-slate-800">Tình trạng hệ thống</CardTitle>
                      <CardDescription>Cập nhật mỗi 3 giây: <span className="text-primary font-bold">{routerHealth.name}</span></CardDescription>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse" />
                      <span className="text-[10px] text-muted-foreground uppercase tracking-widest">Live</span>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                      <div className="space-y-4">
                        <div className="space-y-2">
                          <div className="flex justify-between text-xs mb-1">
                            <span className="flex items-center gap-2 text-muted-foreground font-medium">
                              <Cpu className="w-3.5 h-3.5" /> CPU Load
                            </span>
                            <span className={parseInt(routerHealth.cpu) > 80 ? 'text-red-500 font-bold' : 'text-emerald-600 font-bold'}>
                              {routerHealth.cpu}%
                            </span>
                          </div>
                          <Progress value={parseInt(routerHealth.cpu)} className="h-2 bg-slate-100" />
                        </div>
                        <div className="space-y-2">
                          <div className="flex justify-between text-xs mb-1">
                            <span className="flex items-center gap-2 text-muted-foreground font-medium">
                              <HardDrive className="w-3.5 h-3.5" /> RAM Usage
                            </span>
                            <span className={parseInt(routerHealth.ram) > 80 ? 'text-red-500 font-bold' : 'text-primary font-bold'}>
                              {routerHealth.ram}%
                            </span>
                          </div>
                          <Progress value={parseInt(routerHealth.ram)} className="h-2 bg-slate-100" />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 flex flex-col items-center justify-center gap-1">
                          <Download className="w-4 h-4 text-emerald-500" />
                          <span className="text-[10px] uppercase text-muted-foreground font-bold">Lưu lượng RX</span>
                          <span className="text-sm font-bold text-slate-800">{routerHealth.rx}</span>
                        </div>
                        <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 flex flex-col items-center justify-center gap-1">
                          <Upload className="w-4 h-4 text-blue-500" />
                          <span className="text-[10px] uppercase text-muted-foreground font-bold">Lưu lượng TX</span>
                          <span className="text-sm font-bold text-slate-800">{routerHealth.tx}</span>
                        </div>
                      </div>
                    </div>

                    <div className="pt-4 border-t border-slate-50">
                      <div className="flex items-center gap-3 p-3 bg-blue-50/50 rounded-xl border border-blue-100/50">
                        <div className="p-2 bg-white rounded-lg shadow-sm">
                          <Zap className="w-4 h-4 text-primary" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-bold truncate text-slate-800">Kết nối API: Ổn định</p>
                          <p className="text-[10px] text-muted-foreground truncate">Lắng nghe thông báo từ Router MikroTik</p>
                        </div>
                        <RefreshCw className={`flex-shrink-0 w-3.5 h-3.5 text-primary/40 ${routerHealth.isLoading ? 'animate-spin' : ''}`} />
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Quick Info */}
                <Card className="bg-white border-slate-100 shadow-sm">
                  <CardHeader>
                    <CardTitle className="text-lg text-slate-800">Thông tin nhanh</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                      <p className="text-xs text-muted-foreground font-medium">Phiên bản hệ thống</p>
                      <p className="text-sm font-bold text-slate-800">WiFiLink v1.5.0</p>
                    </div>
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                      <p className="text-xs text-muted-foreground font-medium">Giao dịch chờ xử lý</p>
                      <p className="text-sm font-bold text-amber-600">{stats.pendingTx} đơn hàng</p>
                    </div>
                    <Button variant="outline" className="w-full text-xs h-9 border-slate-200 text-slate-600 hover:bg-slate-50" asChild>
                      <Link href="/">Quay lại Trang chủ</Link>
                    </Button>
                  </CardContent>
                </Card>
              </div>
            </div>
          )}

          {activeTab === 'users' && <UserManagement />}
          {activeTab === 'router-users' && <MikroTikUsers />}
          {activeTab === 'payments' && <TransactionHistory />}
          {activeTab === 'mikrotik' && <MikroTikConfig />}
          {activeTab === 'profiles' && <HotspotProfiles />}
          {activeTab === 'assistant' && <RouterAssistant />}
          {activeTab === 'plans' && <PlanManagement />}
          {activeTab === 'settings' && <SystemSettings />}
        </div>
      </main>
    </div>
  );
}