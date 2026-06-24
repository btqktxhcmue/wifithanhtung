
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
  TrendingUp,
  Cpu,
  Package,
  Menu,
  Layers,
  UserCheck,
  CalendarDays,
  HardDrive,
  Download,
  Upload,
  RefreshCw,
  Server,
  Code,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Zap,
  XCircle as LucideXCircle
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Sheet, SheetContent, SheetTrigger, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { ScrollArea } from '@/components/ui/scroll-area';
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
import { collection, onSnapshot, doc, getDoc } from 'firebase/firestore';
import { getMikroTikSystemStats, syncMikroTikAutomation } from '@/actions/mikrotik';
import { useToast } from '@/hooks/use-toast';

interface RouterHealth {
  id: string;
  name: string;
  cpu: string;
  ram: string;
  rx: string;
  tx: string;
  status: 'online' | 'offline';
  isLoading: boolean;
  onLoginOk: boolean;
  systemScriptOk: boolean;
  schedulerOk: boolean;
  onlineCount: number;
}

const ON_LOGIN_SCRIPT = `:local u $user;
:local id [/ip hotspot user find where name=$u];
:local c [/ip hotspot user get $id comment];
:if ($c = "") do={
/system scheduler add name=("exp-" . $u) interval=30d start-date=[/system clock get date] start-time=[/system clock get time];
:local exp [/system scheduler get [find name=("exp-" . $u)] next-run];
/ip hotspot user set $id comment=[:pick $exp 0 10];
/system scheduler remove [find name=("exp-" . $u)];
}`;

const SYSTEM_SCRIPT_CONTENT = `:local today [/system clock get date]
:local yy; :local mm; :local dd;

# Kiem tra neu ngay co dang mmm/dd/yyyy (kieu cu feb/27/2026)
:if ($today ~ ".../../....") do={
    :local months "janfebmaraprmayjunjulaugsepoctnovdec"
    :local m [:pick $today 0 3]
    :set mm ([:find $months $m] / 3 + 1)
    :if ($mm <= 9) do={ :set mm ("0" . $mm) }
    :set dd [:pick $today 4 6]
    :set yy [:pick $today 7 11]
} else={
    # Kiem tra neu ngay co dang yyyy-mm-dd (kieu moi 2026-02-27)
    :set yy [:pick $today 0 4]
    :set mm [:pick $today 5 7]
    :set dd [:pick $today 8 10]
}

:local curDateNum [:tonum ($yy . $mm . $dd)]
:log info "MAY QUET: Hom nay la $yy-$mm-$dd (So: $curDateNum)"

# --- XU LY HOTSPOT ---
/ip hotspot user {
    :foreach i in=[find where comment~"^[0-9]"] do={
        :local uCom [get $i comment]
        :if ([:len $uCom] >= 10) do={
            :local eY [:pick $uCom 0 4]; :local eM [:pick $uCom 5 7]; :local eD [:pick $uCom 8 10]
            :local expDateNum [:tonum ($eY . $eM . $eD)]
            
            # Xoa neu ngay het han NHO HON HOAC BANG ngay hom nay
            :if ($expDateNum <= $curDateNum) do={
                :local uName [get $i name]
                /ip hotspot active remove [find where user=$uName]
                /ip hotspot cookie remove [find where user=$uName]
                remove $i
                :log warn "DA XOA HOTSPOT: $uName (Het han $uCom)"
            }
        }
    }
}

# --- XU LY PPPOE ---
/ppp secret {
    :foreach i in=[find where comment~"^[0-9]"] do={
        :local uCom [get $i comment]
        :if ([:len $uCom] >= 10) do={
            :local eY [:pick $uCom 0 4]; :local eM [:pick $uCom 5 7]; :local eD [:pick $uCom 8 10]
            :local expDateNum [:tonum ($eY . $eM . $eD)]
            
            :if ($expDateNum <= $curDateNum) do={
                :local uName [get $i name]
                /ppp active remove [find where name=$uName]
                remove $i
                :log warn "DA XOA PPPOE: $uName (Het han $uCom)"
            }
        }
    }
}`;

export default function AdminDashboard() {
  const router = useRouter();
  const { toast } = useToast();
  const { auth } = useAuth();
  const { db } = useFirestore();
  const { user, loading } = useUser();
  const [activeTab, setActiveTab] = useState('overview');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [siteName, setSiteName] = useState('Hotspot Admin');
  const [isUpdatingScript, setIsUpdatingScript] = useState(false);
  
  const [stats, setStats] = useState({
    totalUsers: 0,
    activeUsers: 0,
    totalRevenue: 0,
    monthlyRevenue: 0,
    yearlyRevenue: 0,
    pendingTx: 0
  });

  const [routers, setRouters] = useState<any[]>([]);
  const [routersHealth, setRoutersHealth] = useState<Record<string, RouterHealth>>({});
  const prevTrafficMapRef = useRef<Record<string, { rx: number; tx: number; time: number }>>({});

  useEffect(() => {
    if (!loading && !user) {
      router.push('/admin/login');
    }
  }, [user, loading, router]);

  useEffect(() => {
    if (!db || !user) return;
    
    const systemRef = doc(db, 'admins', user.uid, 'settings', 'system');
    getDoc(systemRef).then(snap => {
      if (snap.exists()) {
        setSiteName(snap.data().siteName || 'Hotspot Admin');
      }
    });

    const routersRef = collection(db, 'admins', user.uid, 'routers');
    const unsubscribe = onSnapshot(routersRef, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setRouters(docs);
      
      const initialHealth: Record<string, RouterHealth> = {};
      docs.forEach(r => {
        initialHealth[r.id] = routersHealth[r.id] || {
          id: r.id,
          name: r.name,
          cpu: '0',
          ram: '0',
          rx: '0 Mbps',
          tx: '0 Mbps',
          status: 'online',
          isLoading: true,
          onLoginOk: true,
          systemScriptOk: true,
          schedulerOk: true,
          onlineCount: 0
        };
      });
      setRoutersHealth(initialHealth);
    });
    return () => unsubscribe();
  }, [db, user]);

  useEffect(() => {
    if (routers.length === 0 || activeTab !== 'overview') return;

    const fetchAllHealth = async () => {
      const updatedHealth = { ...routersHealth };
      let totalOnlineAcrossRouters = 0;

      const promises = routers.map(async (r) => {
        try {
          const result = await getMikroTikSystemStats({
            host: r.host,
            port: r.port,
            username: r.username,
            password: r.password
          });

          if (result.success) {
            const { identity, resource, interfaces, profiles, scripts, schedulers, activeOnlineCount } = result;
            const cpuLoad = resource['cpu-load'] || '0';
            const totalRam = parseInt(resource['total-memory'] || '1');
            const freeRam = parseInt(resource['free-memory'] || '0');
            const ramUsage = Math.round(((totalRam - freeRam) / totalRam) * 100);

            totalOnlineAcrossRouters += (activeOnlineCount || 0);

            let currentTotalRxBytes = 0;
            let currentTotalTxBytes = 0;
            interfaces.forEach((int: any) => {
              currentTotalRxBytes += parseInt(int['rx-byte'] || '0');
              currentTotalTxBytes += parseInt(int['tx-byte'] || '0');
            });

            const now = Date.now();
            const prev = prevTrafficMapRef.current[r.id] || { rx: 0, tx: 0, time: now };
            const timeDiff = (now - prev.time) / 1000;
            
            let rxRateMbps = 0;
            let txRateMbps = 0;

            if (prev.rx > 0 && timeDiff > 0) {
              rxRateMbps = ((currentTotalRxBytes - prev.rx) * 8) / timeDiff / (1024 * 1024);
              txRateMbps = ((currentTotalTxBytes - prev.tx) * 8) / timeDiff / (1024 * 1024);
            }

            prevTrafficMapRef.current[r.id] = { 
              rx: currentTotalRxBytes, 
              tx: currentTotalTxBytes, 
              time: now 
            };

            const normalize = (s: string) => (s || '').replace(/\r\n/g, '\n').trim();
            const normalizedOnLogin = normalize(ON_LOGIN_SCRIPT);
            const normalizedSystemScript = normalize(SYSTEM_SCRIPT_CONTENT);
            
            const onLoginOk = profiles.length > 0 && profiles.every((p: any) => 
              normalize(p['on-login']) === normalizedOnLogin
            );

            const targetScript = scripts.find((s: any) => s.name === 'KiemTraHetHan');
            const systemScriptOk = targetScript && normalize(targetScript.source) === normalizedSystemScript;

            const targetSched = schedulers.find((s: any) => s.name === 'Lich_Quet_Hang_Ngay');
            const schedulerOk = targetSched && 
              (targetSched['on-event'] || '').includes('KiemTraHetHan') && 
              ((targetSched.interval || '').includes('1d') || targetSched.interval === '24:00:00' || targetSched.interval === '1d 00:00:00') &&
              (targetSched['start-time'] || '').includes('23:59:59');

            updatedHealth[r.id] = {
              id: r.id,
              name: identity?.name || r.name,
              cpu: cpuLoad.toString(),
              ram: ramUsage.toString(),
              rx: rxRateMbps.toFixed(2) + ' Mbps',
              tx: txRateMbps.toFixed(2) + ' Mbps',
              status: 'online',
              isLoading: false,
              onLoginOk: !!onLoginOk,
              systemScriptOk: !!systemScriptOk,
              schedulerOk: !!schedulerOk,
              onlineCount: activeOnlineCount || 0
            };
          } else {
            updatedHealth[r.id] = { ...updatedHealth[r.id], status: 'offline', isLoading: false };
          }
        } catch (e) {
          updatedHealth[r.id] = { ...updatedHealth[r.id], status: 'offline', isLoading: false };
        }
      });

      await Promise.all(promises);
      setRoutersHealth(updatedHealth);
      setStats(prev => ({ ...prev, activeUsers: totalOnlineAcrossRouters }));
    };

    fetchAllHealth();
    const interval = setInterval(fetchAllHealth, 5000);
    return () => clearInterval(interval);
  }, [routers, activeTab]);

  useEffect(() => {
    if (!db || !user) return;

    const usersRef = collection(db, 'admins', user.uid, 'hotspot_users');
    const unsubUsers = onSnapshot(usersRef, (snapshot) => {
      const all = snapshot.docs.map(d => d.data());
      setStats(prev => ({
        ...prev,
        totalUsers: all.length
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

  const handleUpdateScripts = async () => {
    if (routers.length === 0) return;
    setIsUpdatingScript(true);
    let successCount = 0;

    for (const r of routers) {
      const result = await syncMikroTikAutomation({
        host: r.host,
        port: r.port,
        username: r.username,
        password: r.password
      }, {
        onLoginScript: ON_LOGIN_SCRIPT,
        systemScript: { name: 'KiemTraHetHan', source: SYSTEM_SCRIPT_CONTENT },
        scheduler: { name: 'Lich_Quet_Hang_Ngay', onEvent: 'KiemTraHetHan', interval: '1d 00:00:00' }
      });
      if (result.success) successCount++;
    }

    toast({
      title: "Cập nhật Automation",
      description: `Đã cập nhật script và scheduler cho ${successCount}/${routers.length} thiết bị.`
    });
    setIsUpdatingScript(false);
  };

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

  const automationIssues = Object.values(routersHealth).filter(h => 
    !h.isLoading && h.status === 'online' && (!h.onLoginOk || !h.systemScriptOk || !h.schedulerOk)
  );
  
  const allOk = Object.values(routersHealth).every(h => 
    h.isLoading || h.status === 'offline' || (h.onLoginOk && h.systemScriptOk && h.schedulerOk)
  );

  const SidebarContent = () => (
    <div className="flex flex-col h-full bg-white">
      <div className="p-6">
        <div className="flex items-center gap-2 mb-8">
          <div className="p-1.5 bg-primary/10 rounded-lg">
            <Activity className="w-5 h-5 text-primary" />
          </div>
          <span className="text-lg font-bold font-headline text-foreground">{siteName}</span>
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
      <aside className="hidden lg:flex w-64 border-r border-slate-100 bg-white flex-col">
        <SidebarContent />
      </aside>

      <main className="flex-1 flex flex-col overflow-hidden">
        <header className="h-16 border-b border-slate-100 flex items-center justify-between px-4 lg:px-8 bg-white/80 backdrop-blur-sm">
          <div className="flex items-center gap-4">
            <Sheet open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="lg:hidden text-slate-600">
                  <Menu className="w-6 h-6" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="p-0 w-64 bg-white border-r-slate-100">
                <SheetHeader className="sr-only">
                  <SheetTitle>{siteName} Menu</SheetTitle>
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
                <p className="text-xs font-semibold text-slate-800">{user?.displayName || 'Quản trị viên'}</p>
                <p className="text-[10px] text-muted-foreground">{user?.email}</p>
              </div>
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary to-blue-400 overflow-hidden shadow-sm">
                {user?.photoURL ? (
                  <img src={user.photoURL} alt="Avatar" className="w-full h-full object-cover" />
                ) : (
                   <div className="w-full h-full flex items-center justify-center bg-slate-100 text-primary text-[10px] font-bold">AD</div>
                )}
              </div>
            </div>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-4 lg:p-8 custom-scrollbar">
          {activeTab === 'overview' && (
            <div className="space-y-6 lg:space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500">
              <div className="flex justify-center sm:justify-between items-center sm:items-end">
                <div className="text-center w-full sm:w-auto">
                  <h2 className="text-2xl lg:text-3xl font-bold font-headline text-slate-800">Tổng quan</h2>
                  <p className="text-muted-foreground text-sm">Trạng thái thời gian thực của mạng hotspot</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-6">
                {[
                  { label: 'Doanh Thu Tháng', value: `${stats.monthlyRevenue.toLocaleString()}đ`, change: 'Tháng này', icon: CalendarDays, color: 'text-emerald-500', bg: 'bg-emerald-50' },
                  { label: 'Doanh Thu Năm', value: `${stats.yearlyRevenue.toLocaleString()}đ`, change: 'Năm nay', icon: TrendingUp, color: 'text-amber-500', bg: 'bg-amber-50' },
                  { label: 'Tổng Doanh Thu', value: `${stats.totalRevenue.toLocaleString()}đ`, change: 'Tất cả thời gian', icon: CreditCard, color: 'text-indigo-500', bg: 'bg-indigo-50' },
                  { label: 'Người dùng Online', value: stats.activeUsers.toString(), change: `Live từ MikroTik`, icon: Users, color: 'text-primary', bg: 'bg-blue-50' },
                ].map((stat, idx) => (
                  <Card key={idx} className="bg-white border-slate-100 shadow-sm">
                    <CardContent className="p-4 lg:p-6 text-center lg:text-left">
                      <div className="flex justify-between items-start mb-4">
                        <div className={`mx-auto lg:mx-0 p-2 rounded-lg ${stat.bg} ${stat.color}`}>
                          <stat.icon className="w-5 h-5" />
                        </div>
                        <Badge variant="outline" className="hidden lg:flex text-[10px] border-slate-100 bg-slate-50/50 text-slate-500">{stat.change}</Badge>
                      </div>
                      <p className="text-xs lg:text-sm text-muted-foreground">{stat.label}</p>
                      <h3 className="text-xl lg:text-2xl font-bold mt-1 font-headline text-slate-800">{stat.value}</h3>
                    </CardContent>
                  </Card>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8">
                <Card className="lg:col-span-2 bg-white border-slate-100 shadow-sm">
                  <CardHeader className="flex flex-col sm:flex-row items-center justify-between text-center sm:text-left gap-4">
                    <div className="w-full">
                      <CardTitle className="text-lg text-slate-800">Tình trạng hệ thống</CardTitle>
                      <CardDescription>Giám sát thời gian thực {routers.length} thiết bị</CardDescription>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse" />
                      <span className="text-[10px] text-muted-foreground uppercase tracking-widest">Live Poll</span>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <ScrollArea className="h-[400px] pr-4">
                      <div className="space-y-6">
                        {routers.length === 0 ? (
                          <div className="text-center py-20 text-muted-foreground">Chưa có router nào được cấu hình.</div>
                        ) : (
                          routers.map((r) => {
                            const h = routersHealth[r.id];
                            if (!h) return null;
                            return (
                              <div key={r.id} className="p-4 rounded-xl border border-slate-100 bg-slate-50/30 space-y-4">
                                <div className="flex flex-col sm:flex-row justify-between items-center gap-2 text-center sm:text-left">
                                  <div className="flex items-center gap-2 justify-center sm:justify-start">
                                    <Server className="w-4 h-4 text-primary" />
                                    <span className="font-bold text-slate-800 text-sm sm:text-base">Router: <span className="text-primary">{h.name}</span></span>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <Badge variant="outline" className="bg-blue-50 text-primary border-blue-100">
                                      {h.onlineCount} Online
                                    </Badge>
                                    <Badge variant="outline" className={h.status === 'online' ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-red-50 text-red-600 border-red-100'}>
                                      {h.status === 'online' ? 'Trực tuyến' : 'Ngoại tuyến'}
                                    </Badge>
                                  </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                  <div className="space-y-3">
                                    <div className="space-y-1">
                                      <div className="flex justify-between text-[10px] font-bold uppercase text-muted-foreground">
                                        <span className="flex items-center gap-1"><Cpu className="w-3 h-3" /> CPU</span>
                                        <span className={parseInt(h.cpu) > 80 ? 'text-red-500' : 'text-slate-700'}>{h.cpu}%</span>
                                      </div>
                                      <Progress value={parseInt(h.cpu)} className="h-1.5" />
                                    </div>
                                    <div className="space-y-1">
                                      <div className="flex justify-between text-[10px] font-bold uppercase text-muted-foreground">
                                        <span className="flex items-center gap-1"><HardDrive className="w-3 h-3" /> RAM</span>
                                        <span className={parseInt(h.ram) > 80 ? 'text-red-500' : 'text-slate-700'}>{h.ram}%</span>
                                      </div>
                                      <Progress value={parseInt(h.ram)} className="h-1.5" />
                                    </div>
                                  </div>

                                  <div className="grid grid-cols-2 gap-2">
                                    <div className="bg-white p-3 rounded-lg border border-slate-100 flex flex-col items-center justify-center gap-0.5 shadow-sm">
                                      <Download className="w-3.5 h-3.5 text-emerald-500" />
                                      <span className="text-[9px] uppercase text-muted-foreground font-bold">RX Speed</span>
                                      <span className="text-xs font-bold text-slate-800">{h.rx}</span>
                                    </div>
                                    <div className="bg-white p-3 rounded-lg border border-slate-100 flex flex-col items-center justify-center gap-0.5 shadow-sm">
                                      <Upload className="w-3.5 h-3.5 text-blue-500" />
                                      <span className="text-[9px] uppercase text-muted-foreground font-bold">TX Speed</span>
                                      <span className="text-xs font-bold text-slate-800">{h.tx}</span>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </ScrollArea>
                  </CardContent>
                </Card>

                <Card className="bg-white border-slate-100 shadow-sm h-fit">
                  <CardHeader className="text-center">
                    <CardTitle className="text-lg text-slate-800">Cấu hình script</CardTitle>
                    <CardDescription>Tự động hóa ngày hết hạn & Quét định kỳ</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <div className="p-5 rounded-2xl bg-slate-50 border border-slate-100 flex flex-col items-center text-center gap-4">
                      <div className={`p-3 rounded-full ${allOk ? 'bg-emerald-100 text-emerald-600' : 'bg-amber-100 text-amber-600'}`}>
                        {allOk ? <CheckCircle2 className="w-8 h-8" /> : <AlertCircle className="w-8 h-8" />}
                      </div>
                      <div className="space-y-2 text-center w-full">
                        <p className="text-sm font-bold text-slate-800">
                          {allOk ? 'Hệ thống đã sẵn sàng' : 'Phát hiện lỗi cấu hình'}
                        </p>
                        <div className="text-left space-y-2">
                          {automationIssues.length > 0 ? (
                            automationIssues.map(issue => (
                              <div key={issue.id} className="text-[11px] p-2 bg-white rounded border border-amber-100 shadow-sm">
                                <p className="font-bold text-amber-700 border-b border-amber-50 mb-1">{issue.name}:</p>
                                <ul className="space-y-0.5">
                                  {!issue.onLoginOk && <li className="flex items-center gap-1.5 text-red-500"><LucideXCircle className="w-3 h-3" /> Thiếu/Sai On-login Script</li>}
                                  {!issue.systemScriptOk && <li className="flex items-center gap-1.5 text-red-500"><LucideXCircle className="w-3 h-3" /> Thiếu/Sai Script KiemTraHetHan</li>}
                                  {!issue.schedulerOk && <li className="flex items-center gap-1.5 text-red-500"><LucideXCircle className="w-3 h-3" /> Thiếu/Sai Lịch Quét 23:59:59</li>}
                                </ul>
                              </div>
                            ))
                          ) : (
                            <p className="text-xs text-muted-foreground text-center">
                              {allOk 
                                ? 'Tất cả các script và scheduler đã được cài đặt chính xác.' 
                                : 'Hệ thống đang kiểm tra lại các thiết bị ngoại tuyến.'}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>

                    {!allOk && (
                      <Button 
                        className="w-full h-11 gap-2 bg-primary hover:bg-primary/90 shadow-lg shadow-primary/20" 
                        onClick={handleUpdateScripts}
                        disabled={isUpdatingScript || routers.length === 0}
                      >
                        {isUpdatingScript ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                        Cài đặt & Đồng bộ tất cả
                      </Button>
                    )}
                    
                    {allOk && (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between p-2 rounded-lg bg-emerald-50 border border-emerald-100">
                          <span className="text-[10px] font-bold text-emerald-700 uppercase">On-login Script</span>
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        </div>
                        <div className="flex items-center justify-between p-2 rounded-lg bg-emerald-50 border border-emerald-100">
                          <span className="text-[10px] font-bold text-emerald-700 uppercase">Script Quét Hết Hạn</span>
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        </div>
                        <div className="flex items-center justify-between p-2 rounded-lg bg-emerald-50 border border-emerald-100">
                          <span className="text-[10px] font-bold text-emerald-700 uppercase">Lịch Quét Hàng Ngày</span>
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        </div>
                      </div>
                    )}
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
