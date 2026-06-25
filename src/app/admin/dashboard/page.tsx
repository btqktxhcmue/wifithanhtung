
"use client";

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { 
  LayoutDashboard, 
  Settings, 
  Users, 
  CreditCard, 
  Activity, 
  LogOut, 
  Menu,
  TrendingUp,
  Cpu,
  Package,
  Layers,
  UserCheck,
  CalendarDays,
  HardDrive,
  RefreshCw,
  Server,
  Zap,
  CheckCircle2,
  XCircle as XCircleIcon,
  Sparkles,
  Terminal,
  Globe,
  Home,
  ArrowDown,
  ArrowUp
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Sheet, SheetContent, SheetTrigger, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { ScrollArea } from '@/components/ui/scroll-area';
import MikroTikConfig from '@/app/admin/components/mikrotik-config';
import PlanManagement from '@/app/admin/components/plan-management';
import UserManagement from '@/app/admin/components/user-management';
import TransactionHistory from '@/app/admin/components/transaction-history';
import SystemSettings from '@/app/admin/components/system-settings';
import HotspotProfiles from '@/app/admin/components/hotspot-profiles';
import MikroTikUsers from '@/app/admin/components/mikrotik-users';
import WebhookLogs from '@/app/admin/components/webhook-logs';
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
          onLoginOk: false,
          systemScriptOk: false,
          schedulerOk: false,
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
            if (Array.isArray(interfaces)) {
              interfaces.forEach((int: any) => {
                currentTotalRxBytes += parseInt(int['rx-byte'] || '0');
                currentTotalTxBytes += parseInt(int['tx-byte'] || '0');
              });
            }

            const now = Date.now();
            const prev = prevTrafficMapRef.current[r.id] || { rx: 0, tx: 0, time: now };
            const timeDiff = (now - prev.time) / 1000;
            
            let rxRateMbps = 0;
            let txRateMbps = 0;

            if (prev.rx > 0 && timeDiff > 0) {
              rxRateMbps = ((currentTotalRxBytes - prev.rx) * 8) / timeDiff / (1024 * 1024);
              txRateMbps = ((currentTotalTxBytes - prev.tx) * 8) / timeDiff / (1024 * 1024);
            }

            prevTrafficMapRef.current[r.id] = { rx: currentTotalRxBytes, tx: currentTotalTxBytes, time: now };

            const checkOnLogin = (profiles: any[]) => {
              if (!profiles || profiles.length === 0) return false;
              return profiles.some((p: any) => 
                p.name !== 'default' && 
                (p['on-login'] || '').toLowerCase().includes('scheduler') && 
                (p['on-login'] || '').toLowerCase().includes('next-run')
              );
            };

            const systemScriptOk = Array.isArray(scripts) && scripts.some((s: any) => 
              s.name === 'KiemTraHetHan' && 
              (s.source || '').toLowerCase().includes('curdatenum')
            );
            
            const schedulerOk = Array.isArray(schedulers) && schedulers.some((s: any) => 
              s.name === 'Lich_Quet_Hang_Ngay' && 
              (s['on-event'] || '').toLowerCase().includes('kiemtrahethan')
            );

            updatedHealth[r.id] = {
              id: r.id,
              name: identity?.name || r.name,
              cpu: cpuLoad.toString(),
              ram: ramUsage.toString(),
              rx: rxRateMbps.toFixed(2) + ' Mbps',
              tx: txRateMbps.toFixed(2) + ' Mbps',
              status: 'online',
              isLoading: false,
              onLoginOk: checkOnLogin(profiles),
              systemScriptOk: systemScriptOk,
              schedulerOk: schedulerOk,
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
      setStats(prev => ({ ...prev, totalUsers: snapshot.docs.length }));
    });

    const txRef = collection(db, 'admins', user.uid, 'transactions');
    const unsubTx = onSnapshot(txRef, (snapshot) => {
      const now = new Date();
      const currentMonth = now.getMonth();
      const currentYear = now.getFullYear();
      const all = snapshot.docs.map(d => ({ ...d.data(), amount: Number(d.data().amount || 0), createdAtDate: d.data().createdAt?.toDate ? d.data().createdAt.toDate() : new Date() }));
      const successTx = all.filter((t: any) => t.status === 'success');
      
      setStats(prev => ({
        ...prev,
        totalRevenue: successTx.reduce((acc: number, curr: any) => acc + curr.amount, 0),
        monthlyRevenue: successTx.filter((t: any) => t.createdAtDate.getMonth() === currentMonth && t.createdAtDate.getFullYear() === currentYear).reduce((acc: number, curr: any) => acc + curr.amount, 0),
        yearlyRevenue: successTx.filter((t: any) => t.createdAtDate.getFullYear() === currentYear).reduce((acc: number, curr: any) => acc + curr.amount, 0),
        pendingTx: all.filter((t: any) => t.status === 'pending').length
      }));
    });

    return () => { unsubUsers(); unsubTx(); };
  }, [db, user]);

  const handleUpdateScripts = async () => {
    if (routers.length === 0) return;
    setIsUpdatingScript(true);
    let successCount = 0;
    for (const r of routers) {
      const result = await syncMikroTikAutomation({ host: r.host, port: r.port, username: r.username, password: r.password }, {
        onLoginScript: ON_LOGIN_SCRIPT,
        systemScript: { name: 'KiemTraHetHan', source: SYSTEM_SCRIPT_CONTENT },
        scheduler: { name: 'Lich_Quet_Hang_Ngay', onEvent: 'KiemTraHetHan', interval: '1d 00:00:00' }
      });
      if (result.success) successCount++;
    }
    toast({ title: "Cập nhật Automation", description: `Đã cập nhật cho ${successCount}/${routers.length} thiết bị.` });
    setIsUpdatingScript(false);
  };

  const handleLogout = async () => {
    if (!auth) return;
    await signOut(auth);
    router.push('/admin/login');
  };

  const needsSync = routers.length > 0 && routers.some(r => {
    const h = routersHealth[r.id];
    return !h || h.status === 'offline' || !h.onLoginOk || !h.systemScriptOk || !h.schedulerOk;
  });

  const navItems = [
    { id: 'overview', icon: LayoutDashboard, label: 'Tổng quan' },
    { id: 'users', icon: Globe, label: 'Tài khoản trên Web' },
    { id: 'router-users', icon: UserCheck, label: 'Tài khoản trên MikroTik' },
    { id: 'payments', icon: CreditCard, label: 'Lịch sử Giao dịch' },
    { id: 'webhook-logs', icon: Terminal, label: 'Webhook Logs' },
    { id: 'plans', icon: Package, label: 'Tạo gói cước trên web' },
    { id: 'profiles', icon: Layers, label: 'Dịch vụ MikroTik' },
    { id: 'mikrotik', icon: Cpu, label: 'Cấu hình MikroTik' },
    { id: 'settings', icon: Settings, label: 'Cài đặt hệ thống' },
  ];

  const SidebarContent = () => (
    <div className="flex flex-col h-full bg-white">
      <div className="p-6">
        <div className="flex items-center gap-2 mb-8">
          <Activity className="w-5 h-5 text-primary" />
          <span className="text-lg font-bold font-headline">{siteName}</span>
        </div>
        <nav className="space-y-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => { setActiveTab(item.id); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all ${activeTab === item.id ? 'bg-primary text-primary-foreground font-semibold shadow-md shadow-primary/20' : 'text-muted-foreground hover:bg-slate-50 hover:text-primary'}`}
            >
              <item.icon className="w-4 h-4" /> {item.label}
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
          <Sheet open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="lg:hidden">
                <Menu className="w-6 h-6" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="p-0 w-64">
              <SheetHeader>
                <SheetTitle className="sr-only">Menu Điều Hướng</SheetTitle>
              </SheetHeader>
              <SidebarContent />
            </SheetContent>
          </Sheet>
          <div className="flex items-center gap-3">
            <div className="text-right hidden sm:block">
              <p className="text-xs font-semibold text-slate-800">{user?.displayName || 'Admin'}</p>
              <p className="text-[10px] text-muted-foreground">{user?.email}</p>
            </div>
            <Link 
              href="/" 
              className="w-10 h-10 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center hover:bg-primary hover:text-white transition-all shadow-sm group"
              title="Quay về trang chủ"
            >
              <Home className="w-5 h-5 group-hover:scale-110 transition-transform" />
            </Link>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-4 lg:p-8 custom-scrollbar">
          {activeTab === 'overview' && (
            <div className="space-y-6 lg:space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-6">
                {[
                  { label: 'Doanh Thu Tháng', value: `${stats.monthlyRevenue.toLocaleString()}đ`, icon: CalendarDays, color: 'text-emerald-500', bg: 'bg-emerald-50' },
                  { label: 'Doanh Thu Năm', value: `${stats.yearlyRevenue.toLocaleString()}đ`, icon: TrendingUp, color: 'text-amber-500', bg: 'bg-amber-50' },
                  { label: 'Tổng Doanh Thu', value: `${stats.totalRevenue.toLocaleString()}đ`, icon: CreditCard, color: 'text-indigo-500', bg: 'bg-indigo-50' },
                  { label: 'Người dùng Online', value: stats.activeUsers.toString(), icon: Users, color: 'text-primary', bg: 'bg-blue-50' },
                ].map((stat, idx) => (
                  <Card key={idx} className="bg-white border-slate-100 shadow-sm">
                    <CardContent className="p-4 flex flex-col items-center text-center">
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center mb-3 ${stat.bg} ${stat.color}`}>
                        <stat.icon className="w-4 h-4" />
                      </div>
                      <p className="text-xs text-muted-foreground truncate font-semibold uppercase tracking-wider">{stat.label}</p>
                      <h3 className="text-sm sm:text-lg lg:text-xl font-black mt-1 text-slate-800">{stat.value}</h3>
                    </CardContent>
                  </Card>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8">
                <Card className="lg:col-span-2 bg-white border-slate-100 shadow-sm">
                  <CardHeader><CardTitle className="text-lg text-center sm:text-left">Tình trạng hệ thống</CardTitle></CardHeader>
                  <CardContent>
                    <ScrollArea className="h-[450px] pr-4">
                      <div className="space-y-6">
                        {routers.length === 0 ? (
                          <div className="text-center py-20 text-muted-foreground">Chưa có router nào.</div>
                        ) : (
                          routers.map((r) => {
                            const h = routersHealth[r.id];
                            if (!h) return null;
                            return (
                              <div key={r.id} className="p-4 rounded-xl border border-slate-100 bg-slate-50/30 space-y-4">
                                <div className="flex justify-between items-center">
                                  <div className="flex items-center gap-2">
                                    <Server className="w-4 h-4 text-primary" />
                                    <span className="font-bold text-sm">{h.name}</span>
                                  </div>
                                  <Badge variant="outline" className={h.status === 'online' ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-red-50 text-red-600 border-red-100'}>
                                    {h.status === 'online' ? 'Online' : 'Offline'}
                                  </Badge>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                  <div className="space-y-2">
                                    <div className="flex justify-between text-[10px] font-bold uppercase">
                                      <span className="flex items-center gap-1"><Cpu className="w-3 h-3" /> CPU</span>
                                      <span>{h.cpu}%</span>
                                    </div>
                                    <Progress value={parseInt(h.cpu)} className="h-1.5" />
                                  </div>
                                  <div className="space-y-2">
                                    <div className="flex justify-between text-[10px] font-bold uppercase">
                                      <span className="flex items-center gap-1"><HardDrive className="w-3 h-3" /> RAM</span>
                                      <span>{h.ram}%</span>
                                    </div>
                                    <Progress value={parseInt(h.ram)} className="h-1.5" />
                                  </div>
                                </div>
                                
                                {/* Network Traffic Stats */}
                                <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                                  <div className="flex flex-col">
                                    <span className="text-[9px] uppercase font-bold text-muted-foreground flex items-center gap-1">
                                      <ArrowDown className="w-3 h-3 text-emerald-500" /> Tải xuống (Rx)
                                    </span>
                                    <span className="text-xs font-bold font-mono">{h.rx}</span>
                                  </div>
                                  <div className="flex flex-col">
                                    <span className="text-[9px] uppercase font-bold text-muted-foreground flex items-center gap-1">
                                      <ArrowUp className="w-3 h-3 text-blue-500" /> Tải lên (Tx)
                                    </span>
                                    <span className="text-xs font-bold font-mono">{h.tx}</span>
                                  </div>
                                </div>

                                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100">
                                  <div className="flex flex-col items-center gap-1">
                                    <span className="text-[9px] uppercase font-bold text-muted-foreground">On-login</span>
                                    {h.onLoginOk ? <CheckCircle2 className="w-4 h-4 text-emerald-500" /> : <XCircleIcon className="w-4 h-4 text-red-500" />}
                                  </div>
                                  <div className="flex flex-col items-center gap-1">
                                    <span className="text-[9px] uppercase font-bold text-muted-foreground">Exp-Script</span>
                                    {h.systemScriptOk ? <CheckCircle2 className="w-4 h-4 text-emerald-500" /> : <XCircleIcon className="w-4 h-4 text-red-500" />}
                                  </div>
                                  <div className="flex flex-col items-center gap-1">
                                    <span className="text-[9px] uppercase font-bold text-muted-foreground">Scheduler</span>
                                    {h.schedulerOk ? <CheckCircle2 className="w-4 h-4 text-emerald-500" /> : <XCircleIcon className="w-4 h-4 text-red-500" />}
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
                  <CardHeader><CardTitle className="text-lg text-center">Tự động hóa</CardTitle></CardHeader>
                  <CardContent className="space-y-6 text-center">
                    <div className="flex flex-col items-center gap-4">
                      <div className={`p-4 rounded-full ${!needsSync ? 'bg-emerald-100 text-emerald-600' : 'bg-amber-100 text-amber-600'}`}>
                        <Sparkles className="w-8 h-8" />
                      </div>
                      <p className="text-sm font-bold">Script & Scheduler</p>
                      <Button 
                        className="w-full h-11 gap-2" 
                        onClick={handleUpdateScripts} 
                        disabled={isUpdatingScript || !needsSync}
                      >
                        {isUpdatingScript ? <RefreshCw className="animate-spin" /> : <Zap />} 
                        {needsSync ? 'Cài đặt & Đồng bộ' : 'Hệ thống đã chuẩn'}
                      </Button>
                      <p className="text-[10px] text-muted-foreground italic">
                        {needsSync 
                          ? 'Phát hiện cấu hình chưa đồng bộ. Vui lòng nhấn để cập nhật.' 
                          : 'Mọi cấu hình trên Router đã khớp với tiêu chuẩn WiFiLink.'}
                      </p>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          )}
          {activeTab === 'users' && <UserManagement />}
          {activeTab === 'router-users' && <MikroTikUsers />}
          {activeTab === 'payments' && <TransactionHistory />}
          {activeTab === 'webhook-logs' && <WebhookLogs />}
          {activeTab === 'mikrotik' && <MikroTikConfig />}
          {activeTab === 'profiles' && <HotspotProfiles />}
          {activeTab === 'plans' && <PlanManagement />}
          {activeTab === 'settings' && <SystemSettings />}
        </div>
      </main>
    </div>
  );
}
