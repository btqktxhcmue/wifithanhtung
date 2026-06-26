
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
  ArrowUp,
  UserX
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Sheet, SheetContent, SheetTrigger, SheetHeader, SheetTitle } from '@/components/ui/sheet';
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
  totalCount: number;
}

const ON_LOGIN_SCRIPT = `:local u $user; :local id [/ip hotspot user find where name=$u]; :local c [/ip hotspot user get $id comment]; :if ($c = "") do={ /system scheduler add name=("exp-" . $u) interval=30d start-date=[/system clock get date] start-time=[/system clock get time]; :local exp [/system scheduler get [find name=("exp-" . $u)] next-run]; /ip hotspot user set $id comment=[:pick $exp 0 10]; /system scheduler remove [find name=("exp-" . $u)]; }`;

const SYSTEM_SCRIPT_CONTENT = `:local today [/system clock get date]; :local yy; :local mm; :local dd; :if ($today ~ ".../../....") do={ :local months "janfebmaraprmayjunjulaugsepoctnovdec"; :local m [:pick $today 0 3]; :set mm ([:find $months $m] / 3 + 1); :if ($mm <= 9) do={ :set mm ("0" . $mm) }; :set dd [:pick $today 4 6]; :set yy [:pick $today 7 11]; } else={ :set yy [:pick $today 0 4]; :set mm [:pick $today 5 7]; :set dd [:pick $today 8 10]; }; :local curDateNum [:tonum ($yy . $mm . $dd)]; /ip hotspot user { :foreach i in=[find where comment~"^[0-9]"] do={ :local uCom [get $i comment]; :if ([:len $uCom] >= 10) do={ :local eY [:pick $uCom 0 4]; :local eM [:pick $uCom 5 7]; :local eD [:pick $uCom 8 10]; :local expDateNum [:tonum ($eY . $eM . $eD)]; :if ($expDateNum <= $curDateNum) do={ :local uName [get $i name]; /ip hotspot active remove [find where user=$uName]; /ip hotspot cookie remove [find where user=$uName]; remove $i; } } } }`;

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
  const [isMounted, setIsMounted] = useState(false);
  
  const [stats, setStats] = useState({
    totalUsers: 0, 
    activeUsers: 0, 
    expiredUsers: 0,
    totalRevenue: 0, 
    monthlyRevenue: 0, 
    yearlyRevenue: 0, 
    pendingTx: 0
  });

  const [routers, setRouters] = useState<any[]>([]);
  const [routersHealth, setRoutersHealth] = useState<Record<string, RouterHealth>>({});
  const prevTrafficMapRef = useRef<Record<string, { rx: number; tx: number; time: number }>>({});

  useEffect(() => {
    setIsMounted(true);
    if (!loading && !user) router.push('/admin/login');
  }, [user, loading, router]);

  useEffect(() => {
    if (!db || !user) return;
    getDoc(doc(db, 'admins', user.uid, 'settings', 'system')).then(snap => {
      if (snap.exists()) setSiteName(snap.data().siteName || 'Hotspot Admin');
    });
    return onSnapshot(collection(db, 'admins', user.uid, 'routers'), (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setRouters(docs);
      setRoutersHealth(prev => {
        const next = { ...prev };
        docs.forEach(r => {
          if (!next[r.id]) next[r.id] = { id: r.id, name: r.name, cpu: '0', ram: '0', rx: '0', tx: '0', status: 'online', isLoading: true, onLoginOk: false, systemScriptOk: false, schedulerOk: false, onlineCount: 0, totalCount: 0 };
        });
        return next;
      });
    });
  }, [db, user]);

  useEffect(() => {
    if (routers.length === 0 || activeTab !== 'overview') return;
    const fetchAllHealth = async () => {
      let totalOnline = 0;
      const results = await Promise.all(routers.map(async (r) => {
        try {
          const result = await getMikroTikSystemStats({ host: r.host, port: r.port, username: r.username, password: r.password });
          if (result.success) {
            totalOnline += (result.activeOnlineCount || 0);
            const now = Date.now();
            const prev = prevTrafficMapRef.current[r.id] || { rx: 0, tx: 0, time: now };
            let rxBytes = 0, txBytes = 0;
            if (Array.isArray(result.interfaces)) result.interfaces.forEach((i: any) => { rxBytes += parseInt(i['rx-byte'] || '0'); txBytes += parseInt(i['tx-byte'] || '0'); });
            const timeDiff = (now - prev.time) / 1000;
            const rxMbps = timeDiff > 0 ? ((rxBytes - prev.rx) * 8) / timeDiff / (1024 * 1024) : 0;
            const txMbps = timeDiff > 0 ? ((txBytes - prev.tx) * 8) / timeDiff / (1024 * 1024) : 0;
            prevTrafficMapRef.current[r.id] = { rx: rxBytes, tx: txBytes, time: now };
            return {
              id: r.id, name: result.identity?.name || r.name, cpu: result.resource['cpu-load'] || '0',
              ram: Math.round(((parseInt(result.resource['total-memory']) - parseInt(result.resource['free-memory'])) / parseInt(result.resource['total-memory'])) * 100).toString(),
              rx: Math.max(0, rxMbps).toFixed(2) + ' Mbps', tx: Math.max(0, txMbps).toFixed(2) + ' Mbps',
              status: 'online' as const, isLoading: false,
              onLoginOk: result.profiles?.some((p: any) => p.name !== 'default' && (p['on-login'] || '').includes('comment')),
              systemScriptOk: result.scripts?.some((s: any) => s.name === 'KiemTraHetHan'),
              schedulerOk: result.schedulers?.some((s: any) => s.name === 'Lich_Quet_Hang_Ngay'),
              onlineCount: result.activeOnlineCount || 0,
              totalCount: result.totalUserCount || 0
            };
          }
          return { id: r.id, name: r.name, status: 'offline' as const, isLoading: false };
        } catch (e) { return { id: r.id, name: r.name, status: 'offline' as const, isLoading: false }; }
      }));
      setRoutersHealth(prev => {
        const next = { ...prev };
        results.forEach(res => { next[res.id] = { ...next[res.id], ...res }; });
        return next;
      });
      setStats(prev => ({ ...prev, activeUsers: totalOnline }));
    };
    fetchAllHealth();
    const interval = setInterval(fetchAllHealth, 5000);
    return () => clearInterval(interval);
  }, [routers, activeTab]);

  useEffect(() => {
    if (!db || !user) return;
    
    // Thống kê tài khoản Web
    const unsubUsers = onSnapshot(collection(db, 'admins', user.uid, 'hotspot_users'), snap => {
      const now = new Date();
      const docs = snap.docs.map(d => d.data());
      const expiredCount = docs.filter(u => {
        if (u.status === 'expired') return true;
        if (u.expiredAt?.toDate) return u.expiredAt.toDate() < now;
        return false;
      }).length;
      
      setStats(s => ({
        ...s, 
        totalUsers: snap.size,
        expiredUsers: expiredCount
      }));
    });

    // Thống kê giao dịch và doanh thu
    const unsubTx = onSnapshot(collection(db, 'admins', user.uid, 'transactions'), snap => {
      const now = new Date();
      const currentMonth = now.getMonth();
      const currentYear = now.getFullYear();
      
      const docs = snap.docs.map(d => ({ 
        ...d.data(), 
        amount: Number(d.data().amount || 0), 
        date: d.data().createdAt?.toDate() || new Date() 
      }));
      
      const success = docs.filter((t: any) => t.status === 'success');
      
      setStats(s => ({
        ...s,
        totalRevenue: success.reduce((a, c: any) => a + c.amount, 0),
        monthlyRevenue: success.filter((t: any) => t.date.getMonth() === currentMonth && t.date.getFullYear() === currentYear).reduce((a, c: any) => a + c.amount, 0),
        yearlyRevenue: success.filter((t: any) => t.date.getFullYear() === currentYear).reduce((a, c: any) => a + c.amount, 0),
        pendingTx: docs.filter((t: any) => t.status === 'pending').length
      }));
    });
    
    return () => { unsubUsers(); unsubTx(); };
  }, [db, user]);

  const handleUpdateScripts = async () => {
    setIsUpdatingScript(true);
    for (const r of routers) {
      await syncMikroTikAutomation({ host: r.host, port: r.port, username: r.username, password: r.password }, {
        onLoginScript: ON_LOGIN_SCRIPT,
        systemScript: { name: 'KiemTraHetHan', source: SYSTEM_SCRIPT_CONTENT },
        scheduler: { name: 'Lich_Quet_Hang_Ngay', onEvent: 'KiemTraHetHan', interval: '1d 00:00:00' }
      });
    }
    toast({ title: "Đã đồng bộ tập lệnh tự động hóa." });
    setIsUpdatingScript(false);
  };

  const navItems = [
    { id: 'overview', icon: LayoutDashboard, label: 'Tổng quan' },
    { id: 'users', icon: Globe, label: 'Tài khoản Web' },
    { id: 'router-users', icon: UserCheck, label: 'Tài khoản MikroTik' },
    { id: 'payments', icon: CreditCard, label: 'Giao dịch' },
    { id: 'webhook-logs', icon: Terminal, label: 'Nhật ký' },
    { id: 'plans', icon: Package, label: 'Gói cước Web' },
    { id: 'profiles', icon: Layers, label: 'Profile MikroTik' },
    { id: 'mikrotik', icon: Cpu, label: 'Cấu hình' },
    { id: 'settings', icon: Settings, label: 'Cài đặt' },
  ];

  const needsSync = routers.some(r => { const h = routersHealth[r.id]; return h && h.status === 'online' && (!h.onLoginOk || !h.systemScriptOk || !h.schedulerOk); });

  return (
    <div className="flex h-screen bg-slate-50 overflow-hidden">
      <aside className="hidden lg:flex w-64 border-r bg-white flex-col">
        <div className="p-6 font-bold flex items-center gap-2 text-primary mb-4"><Activity className="w-5 h-5" /> {siteName}</div>
        <nav className="flex-1 px-3 space-y-1">
          {navItems.map(item => (
            <button key={item.id} onClick={() => setActiveTab(item.id)} className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all ${activeTab === item.id ? 'bg-primary text-white shadow-lg' : 'text-slate-500 hover:bg-slate-50'}`}>
              <item.icon className="w-4 h-4" /> {item.label}
            </button>
          ))}
        </nav>
        <div className="p-6 border-t"><Button variant="ghost" className="w-full justify-start text-red-500" onClick={() => signOut(auth!)}><LogOut className="w-4 h-4 mr-2" /> Thoát</Button></div>
      </aside>
      <main className="flex-1 flex flex-col overflow-hidden">
        <header className="h-16 border-b flex items-center justify-between px-6 bg-white shrink-0">
          <Sheet open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}>
            <SheetTrigger asChild><Button variant="ghost" size="icon" className="lg:hidden"><Menu /></Button></SheetTrigger>
            <SheetContent side="left" className="p-0 w-64">
               <SheetHeader className="p-6 border-b text-left space-y-0">
                 <SheetTitle className="font-bold text-lg flex items-center gap-2 text-primary">
                   <Activity className="w-5 h-5" /> {siteName}
                 </SheetTitle>
               </SheetHeader>
               <nav className="p-3 space-y-1">
                 {navItems.map(item => (
                   <button 
                     key={item.id} 
                     onClick={() => { setActiveTab(item.id); setIsMobileMenuOpen(false); }} 
                     className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all ${activeTab === item.id ? 'bg-primary text-white shadow-lg' : 'text-slate-500 hover:bg-slate-50'}`}
                   >
                     <item.icon className="w-4 h-4" /> {item.label}
                   </button>
                 ))}
               </nav>
            </SheetContent>
          </Sheet>
          <div className="flex items-center gap-4"><div className="text-right hidden sm:block"><p className="text-xs font-bold">{user?.displayName}</p><p className="text-[10px] text-muted-foreground">{user?.email}</p></div><Link href="/" className="w-9 h-9 bg-slate-100 rounded-lg flex items-center justify-center hover:bg-primary hover:text-white transition-all"><Home className="w-4 h-4" /></Link></div>
        </header>
        
        <div className="flex-1 overflow-y-auto overflow-x-hidden p-2 sm:p-6 bg-slate-50/50">
          <div className="max-w-full">
            {activeTab === 'overview' && (
              <div className="space-y-6">
                {/* Revenue & Transaction Stats */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  {[ 
                    {l: 'Tháng này', v: stats.monthlyRevenue, i: CalendarDays, c: 'text-emerald-500'}, 
                    {l: 'Doanh thu Năm', v: stats.yearlyRevenue, i: TrendingUp, c: 'text-orange-500'},
                    {l: 'Tổng doanh thu', v: stats.totalRevenue, i: CreditCard, c: 'text-indigo-500'}, 
                    {l: 'GD Chờ (Pending)', v: stats.pendingTx, i: RefreshCw, c: 'text-amber-500'} 
                  ].map((s, idx) => (
                    <Card key={idx}><CardContent className="p-4 flex flex-col items-center text-center"><div className={`p-2 rounded-lg bg-slate-50 ${s.c} mb-2`}><s.i className="w-4 h-4" /></div><p className="text-[10px] uppercase font-bold text-muted-foreground">{s.l}</p><h3 className="text-lg font-black">{isMounted ? s.v.toLocaleString() : "..."}</h3></CardContent></Card>
                  ))}
                </div>

                {/* Web User Stats */}
                <div className="grid grid-cols-2 gap-4">
                   <Card className="bg-gradient-to-br from-blue-500 to-indigo-600 text-white border-none">
                     <CardContent className="p-6 flex items-center justify-between">
                       <div>
                         <p className="text-xs font-bold uppercase opacity-80 mb-1">Tổng Tài khoản Web</p>
                         <h3 className="text-3xl font-black">{isMounted ? stats.totalUsers : "..."}</h3>
                       </div>
                       <div className="p-4 bg-white/10 rounded-2xl backdrop-blur-sm"><Globe className="w-8 h-8" /></div>
                     </CardContent>
                   </Card>
                   <Card className="bg-gradient-to-br from-rose-500 to-red-600 text-white border-none">
                     <CardContent className="p-6 flex items-center justify-between">
                       <div>
                         <p className="text-xs font-bold uppercase opacity-80 mb-1">Tài khoản Hết hạn</p>
                         <h3 className="text-3xl font-black">{isMounted ? stats.expiredUsers : "..."}</h3>
                       </div>
                       <div className="p-4 bg-white/10 rounded-2xl backdrop-blur-sm"><UserX className="w-8 h-8" /></div>
                     </CardContent>
                   </Card>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  <Card className="lg:col-span-2">
                    <CardHeader>
                      <CardTitle className="text-sm uppercase tracking-widest flex items-center gap-2">
                        <Activity className="w-4 h-4 text-primary" /> Router Monitor
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      {routers.map(r => { const h = routersHealth[r.id]; if(!h) return null; return (
                        <div key={r.id} className="p-4 border rounded-xl bg-white space-y-3 shadow-sm hover:border-primary/20 transition-all">
                          <div className="flex justify-between items-center">
                            <div className="flex items-center gap-2">
                              <Server className="w-4 h-4 text-primary" />
                              <span className="font-bold text-sm">{h.name}</span>
                            </div>
                            <div className="flex items-center gap-2">
                               <div className="flex flex-col items-end mr-2">
                                 <p className="text-[10px] font-bold text-slate-500">TÀI KHOẢN</p>
                                 <p className="text-xs font-black text-primary">{h.onlineCount} / {h.totalCount}</p>
                               </div>
                               <Badge variant={h.status === 'online' ? 'default' : 'destructive'}>{h.status}</Badge>
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-4 text-[10px] font-bold">
                            <div>CPU: {h.cpu}% <Progress value={parseInt(h.cpu)} className="h-1 mt-1" /></div>
                            <div>RAM: {h.ram}% <Progress value={parseInt(h.ram)} className="h-1 mt-1" /></div>
                          </div>
                          <div className="grid grid-cols-2 gap-2 pt-2 border-t text-[10px]">
                             <div className="flex items-center gap-1 font-bold text-emerald-600">
                               <ArrowDown className="w-3 h-3" /> Rx: {h.rx}
                             </div>
                             <div className="flex items-center gap-1 font-bold text-blue-600">
                               <ArrowUp className="w-3 h-3" /> Tx: {h.tx}
                             </div>
                          </div>
                          <div className="flex justify-around pt-2 border-t text-[9px] font-bold uppercase text-muted-foreground">
                            <div className="flex flex-col items-center">Script {h.systemScriptOk ? <CheckCircle2 className="text-emerald-500 mt-1" /> : <XCircleIcon className="text-red-500 mt-1" />}</div>
                            <div className="flex flex-col items-center">Sched {h.schedulerOk ? <CheckCircle2 className="text-emerald-500 mt-1" /> : <XCircleIcon className="text-red-500 mt-1" />}</div>
                            <div className="flex flex-col items-center">Online <span className="text-primary mt-1">{h.onlineCount} User</span></div>
                          </div>
                        </div>
                      ); })}
                    </CardContent>
                  </Card>
                  
                  <Card>
                    <CardHeader><CardTitle className="text-sm">Hệ thống Tự động</CardTitle></CardHeader>
                    <CardContent className="space-y-4 text-center">
                      <div className="p-4 bg-primary/5 rounded-full w-16 h-16 mx-auto flex items-center justify-center text-primary shadow-inner">
                        <Sparkles className={isUpdatingScript ? 'animate-pulse' : ''} />
                      </div>
                      <div className="space-y-2">
                        <p className="text-xs text-slate-700 font-medium">Đồng bộ tập lệnh quét hết hạn và On-login script cho MikroTik.</p>
                        <p className="text-[10px] text-muted-foreground italic">Giúp hệ thống tự động ngắt kết nối khi user hết hạn ngay trên thiết bị.</p>
                      </div>
                      <Button 
                        className="w-full h-12 shadow-lg shadow-primary/10 rounded-xl" 
                        onClick={handleUpdateScripts} 
                        disabled={isUpdatingScript || !needsSync}
                      >
                        {isUpdatingScript ? <RefreshCw className="animate-spin mr-2" /> : <Zap className="mr-2" />} 
                        {needsSync ? 'Cấu hình ngay' : 'Đã tối ưu hóa'}
                      </Button>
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
        </div>
      </main>
    </div>
  );
}
