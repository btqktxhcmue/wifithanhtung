
"use client";

import { useState, useEffect, useRef, useCallback } from 'react';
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
  UserX,
  ShieldCheck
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
import ServerProfiles from '@/app/admin/components/server-profiles';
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
  configName: string;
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

// SCRIPT ON-LOGIN CHUẨN (Dùng để nạp)
const ON_LOGIN_SCRIPT = `:local u $user;
:local id [/ip hotspot user find where name=$u];
:local c [/ip hotspot user get $id comment];
:if ($c = "") do={
/system scheduler add name=("exp-" . $u) interval=30d start-date=[/system clock get date] start-time=[/system clock get time];
:local exp [/system scheduler get [find name=("exp-" . $u)] next-run];
/ip hotspot user set $id comment=[:pick $exp 0 10];
/system scheduler remove [find name=("exp-" . $u)];
}`;

// SCRIPT QUÉT HẾT HẠN CHUẨN (Dùng để nạp)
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

// HÀM CHUẨN HÓA ĐỂ SO SÁNH (Loại bỏ khoảng trắng, xuống dòng khác biệt)
function normalizeScript(str: string): string {
  if (!str) return "";
  return str
    .replace(/\r/g, "") // Loại bỏ carriage return
    .split('\n')
    .map(line => line.trim()) // Trim từng dòng
    .filter(line => line.length > 0 && !line.startsWith("#")) // Loại bỏ dòng trống và dòng comment
    .join('\n');
}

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
          if (!next[r.id]) next[r.id] = { id: r.id, name: r.name, configName: r.name, cpu: '0', ram: '0', rx: '0', tx: '0', status: 'online', isLoading: true, onLoginOk: false, systemScriptOk: false, schedulerOk: false, onlineCount: 0, totalCount: 0 };
        });
        return next;
      });
    });
  }, [db, user]);

  const fetchAllHealth = useCallback(async () => {
    if (routers.length === 0) return;
    
    const results = await Promise.all(routers.map(async (r) => {
      try {
        const result = await getMikroTikSystemStats({ host: r.host, port: r.port, username: r.username, password: r.password });
        if (result.success) {
          const now = Date.now();
          const prev = prevTrafficMapRef.current[r.id] || { rx: 0, tx: 0, time: now };
          let rxBytes = 0, txBytes = 0;
          if (Array.isArray(result.interfaces)) result.interfaces.forEach((i: any) => { rxBytes += parseInt(i['rx-byte'] || '0'); txBytes += parseInt(i['tx-byte'] || '0'); });
          const timeDiff = (now - prev.time) / 1000;
          const rxMbps = timeDiff > 0 ? ((rxBytes - prev.rx) * 8) / timeDiff / (1024 * 1024) : 0;
          const txMbps = timeDiff > 0 ? ((txBytes - prev.tx) * 8) / timeDiff / (1024 * 1024) : 0;
          prevTrafficMapRef.current[r.id] = { rx: rxBytes, tx: txBytes, time: now };
          
          // 1. KIỂM TRA ON-LOGIN (Chuẩn hóa trước khi so sánh)
          const expectedOnLoginNormalized = normalizeScript(ON_LOGIN_SCRIPT);
          const nonDefaultProfiles = result.profiles?.filter((p: any) => p.name !== 'default') || [];
          const allOnLoginMatch = nonDefaultProfiles.length > 0 && nonDefaultProfiles.every((p: any) => {
             const currentOnLoginNormalized = normalizeScript(p['on-login'] || '');
             return currentOnLoginNormalized.includes(expectedOnLoginNormalized) || currentOnLoginNormalized === expectedOnLoginNormalized;
          });

          // 2. KIỂM TRA SYSTEM SCRIPT (Chuẩn hóa trước khi so sánh)
          const expectedSystemScriptNormalized = normalizeScript(SYSTEM_SCRIPT_CONTENT);
          const targetScript = result.scripts?.find((s: any) => s.name === 'KiemTraHetHan');
          const currentSystemScriptNormalized = normalizeScript(targetScript?.source || '');
          const systemScriptOk = !!targetScript && (currentSystemScriptNormalized === expectedSystemScriptNormalized || currentSystemScriptNormalized.includes("curDateNum"));

          // 3. KIỂM TRA SCHEDULER (Linh hoạt interval)
          const targetScheduler = result.schedulers?.find((s: any) => s.name === 'Lich_Quet_Hang_Ngay');
          const interval = (targetScheduler?.['interval'] || '').toString();
          // Chấp nhận: 1d 00:00:00, 24:00:00, 1d
          const intervalOk = interval.includes('1d') || interval === '24:00:00' || interval === '1d 00:00:00';
          const schedulerOk = !!targetScheduler && 
                              (targetScheduler['on-event'] === 'KiemTraHetHan') && 
                              intervalOk;

          return {
            id: r.id, 
            name: r.name,
            configName: r.name,
            cpu: result.resource['cpu-load'] || '0',
            ram: Math.round(((parseInt(result.resource['total-memory']) - parseInt(result.resource['free-memory'])) / parseInt(result.resource['total-memory'])) * 100).toString(),
            rx: Math.max(0, rxMbps).toFixed(2) + ' Mbps', tx: Math.max(0, txMbps).toFixed(2) + ' Mbps',
            status: 'online' as const, isLoading: false,
            onLoginOk: allOnLoginMatch,
            systemScriptOk: !!systemScriptOk,
            schedulerOk: !!schedulerOk,
            onlineCount: result.activeOnlineCount || 0,
            totalCount: result.totalUserCount || 0
          };
        }
        return { id: r.id, name: r.name, configName: r.name, status: 'offline' as const, isLoading: false };
      } catch (e) { return { id: r.id, name: r.name, configName: r.name, status: 'offline' as const, isLoading: false }; }
    }));

    setRoutersHealth(prev => {
      const next = { ...prev };
      results.forEach(res => { next[res.id] = { ...next[res.id], ...res }; });
      return next;
    });
  }, [routers]);

  useEffect(() => {
    if (activeTab !== 'overview') return;
    fetchAllHealth();
    const interval = setInterval(fetchAllHealth, 5000);
    return () => clearInterval(interval);
  }, [activeTab, fetchAllHealth]);

  useEffect(() => {
    if (!db || !user) return;
    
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
    
    // YÊU CẦU KIỂM TRA LẠI TỨC THÌ
    await fetchAllHealth();
    setIsUpdatingScript(false);
  };

  const navItems = [
    { id: 'overview', icon: LayoutDashboard, label: 'Tổng quan' },
    { id: 'users', icon: Globe, label: 'Tài khoản Web' },
    { id: 'router-users', icon: UserCheck, label: 'Tài khoản MikroTik' },
    { id: 'payments', icon: CreditCard, label: 'Giao dịch' },
    { id: 'webhook-logs', icon: Terminal, label: 'Nhật ký' },
    { id: 'plans', icon: Package, label: 'Gói cước Web' },
    { id: 'server-profiles', icon: ShieldCheck, label: 'Server Profile' },
    { id: 'profiles', icon: Layers, label: 'Profile MikroTik' },
    { id: 'mikrotik', icon: Cpu, label: 'Cấu hình' },
    { id: 'settings', icon: Settings, label: 'Cài đặt' },
  ];

  // Logic xác định xem có bất kỳ Router nào chưa chuẩn script không
  const needsSync = routers.some(r => { 
    const h = routersHealth[r.id]; 
    return h && h.status === 'online' && (!h.onLoginOk || !h.systemScriptOk || !h.schedulerOk); 
  });

  return (
    <div className="flex h-screen bg-slate-50 overflow-hidden">
      {/* Sidebar */}
      <aside className="hidden lg:flex w-64 border-r bg-slate-900 flex-col text-white">
        <div className="p-6 font-bold flex items-center gap-2 text-primary mb-4">
          <Activity className="w-5 h-5" /> 
          <span className="text-white uppercase tracking-wider">{siteName}</span>
        </div>
        <nav className="flex-1 px-3 space-y-1">
          {navItems.map(item => (
            <button 
              key={item.id} 
              onClick={() => setActiveTab(item.id)} 
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-all ${
                activeTab === item.id 
                  ? 'bg-primary text-white shadow-lg shadow-primary/20' 
                  : 'text-slate-400 hover:bg-white/10 hover:text-white'
              }`}
            >
              <item.icon className="w-4 h-4" /> {item.label}
            </button>
          ))}
        </nav>
        <div className="p-6 border-t border-white/5">
          <Button 
            variant="ghost" 
            className="w-full justify-start text-red-400 hover:text-red-300 hover:bg-red-500/10" 
            onClick={() => signOut(auth!)}
          >
            <LogOut className="w-4 h-4 mr-2" /> Thoát
          </Button>
        </div>
      </aside>

      <main className="flex-1 flex flex-col overflow-hidden">
        <header className="h-16 border-b flex items-center justify-between px-6 bg-white shrink-0 shadow-sm z-10">
          <Sheet open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}>
            <SheetTrigger asChild><Button variant="ghost" size="icon" className="lg:hidden"><Menu /></Button></SheetTrigger>
            <SheetContent side="left" className="p-0 w-64 bg-slate-900 border-none text-white">
               <SheetHeader className="p-6 border-b border-white/5 text-left space-y-0">
                 <SheetTitle className="font-bold text-lg flex items-center gap-2 text-primary">
                   <Activity className="w-5 h-5" /> <span className="text-white">{siteName}</span>
                 </SheetTitle>
               </SheetHeader>
               <nav className="p-3 space-y-1">
                 {navItems.map(item => (
                   <button 
                     key={item.id} 
                     onClick={() => { setActiveTab(item.id); setIsMobileMenuOpen(false); }} 
                     className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-all ${
                       activeTab === item.id 
                         ? 'bg-primary text-white shadow-lg' 
                         : 'text-slate-400 hover:bg-white/10 hover:text-white'
                     }`}
                   >
                     <item.icon className="w-4 h-4" /> {item.label}
                   </button>
                 ))}
               </nav>
            </SheetContent>
          </Sheet>
          <div className="flex items-center gap-4">
            <div className="text-right hidden sm:block">
              <p className="text-xs font-bold text-slate-800">{user?.displayName}</p>
              <p className="text-[10px] text-muted-foreground">{user?.email}</p>
            </div>
            <Link href="/" className="w-10 h-10 bg-slate-100 rounded-xl flex items-center justify-center hover:bg-primary hover:text-white transition-all shadow-inner">
              <Home className="w-4 h-4" />
            </Link>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto overflow-x-hidden p-2 sm:p-6 bg-slate-50/50">
          <div className="max-w-full">
            {activeTab === 'overview' && (
              <div className="space-y-6">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  {[ 
                    {l: 'Tháng này', v: stats.monthlyRevenue, i: CalendarDays, c: 'text-emerald-500'}, 
                    {l: 'Doanh thu Năm', v: stats.yearlyRevenue, i: TrendingUp, c: 'text-orange-500'},
                    {l: 'Tổng doanh thu', v: stats.totalRevenue, i: CreditCard, c: 'text-indigo-500'}, 
                    {l: 'GD Chờ (Pending)', v: stats.pendingTx, i: RefreshCw, c: 'text-amber-500'} 
                  ].map((s, idx) => (
                    <Card key={idx} className="overflow-hidden border-slate-100 shadow-sm"><CardContent className="p-4 flex flex-col items-center text-center"><div className={`p-2 rounded-lg bg-slate-50 ${s.c} mb-2`}><s.i className="w-4 h-4" /></div><p className="text-[10px] uppercase font-bold text-muted-foreground truncate w-full">{s.l}</p><h3 className="text-sm sm:text-lg font-black tabular-nums truncate w-full">{isMounted ? s.v.toLocaleString() : "..."}</h3></CardContent></Card>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-4">
                   <Card className="bg-gradient-to-br from-blue-600 to-indigo-700 text-white border-none overflow-hidden shadow-lg shadow-blue-200"><CardContent className="p-6 flex items-center justify-between"><div className="min-w-0"><p className="text-[10px] sm:text-xs font-bold uppercase opacity-80 mb-1 truncate">Tổng Tài khoản Web</p><h3 className="text-2xl sm:text-3xl font-black tabular-nums">{isMounted ? stats.totalUsers.toLocaleString() : "..."}</h3></div><div className="p-3 sm:p-4 bg-white/10 rounded-2xl backdrop-blur-sm shrink-0"><Globe className="w-6 h-6 sm:w-8 sm:h-8" /></div></CardContent></Card>
                   <Card className="bg-gradient-to-br from-rose-500 to-red-600 text-white border-none overflow-hidden shadow-lg shadow-red-200"><CardContent className="p-6 flex items-center justify-between"><div className="min-w-0"><p className="text-[10px] sm:text-xs font-bold uppercase opacity-80 mb-1 truncate">Tài khoản Hết hạn</p><h3 className="text-2xl sm:text-3xl font-black tabular-nums">{isMounted ? stats.expiredUsers.toLocaleString() : "..."}</h3></div><div className="p-3 sm:p-4 bg-white/10 rounded-2xl backdrop-blur-sm shrink-0"><UserX className="w-6 h-6 sm:w-8 sm:h-8" /></div></CardContent></Card>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  <Card className="lg:col-span-2 border-slate-100 shadow-sm">
                    <CardHeader className="text-center"><CardTitle className="text-sm uppercase tracking-[0.2em] font-black flex items-center justify-center gap-3 text-slate-800"><Activity className="w-5 h-5 text-primary" /> GIÁM SÁT THIẾT BỊ</CardTitle></CardHeader>
                    <CardContent className="space-y-4">
                      {routers.map(r => { const h = routersHealth[r.id]; if(!h) return null; return (
                        <div key={r.id} className="p-4 sm:p-5 border rounded-2xl bg-white space-y-4 shadow-sm hover:border-primary/20 transition-all">
                          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                            <div className="flex items-center gap-3"><div className="p-2 bg-primary/5 rounded-xl"><Server className="w-5 h-5 text-primary" /></div><div className="flex flex-col min-w-0"><span className="font-black text-slate-800 text-base leading-tight uppercase truncate">{h.configName}</span><span className="text-[9px] text-muted-foreground font-bold tracking-wider">THIẾT BỊ MIKROTIK</span></div></div>
                            <div className="flex items-center justify-between w-full sm:w-auto gap-4 bg-slate-50/80 p-2 sm:p-0 sm:bg-transparent rounded-xl"><div className="flex flex-col items-end px-2"><p className="text-[8px] font-black text-slate-400 uppercase tracking-tighter">ONLINE / TỔNG USER</p><p className="text-sm font-black text-primary tabular-nums whitespace-nowrap">{h.onlineCount.toLocaleString()} <span className="text-slate-300 mx-1">/</span> {h.totalCount.toLocaleString()}</p></div><Badge className={h.status === 'online' ? 'bg-emerald-500 text-white border-none px-3 shrink-0' : 'bg-red-500 text-white border-none px-3 shrink-0'}>{h.status.toUpperCase()}</Badge></div>
                          </div>
                          <div className="grid grid-cols-2 gap-6 text-[10px] font-bold px-1"><div className="space-y-1.5"><div className="flex justify-between items-center"><span className="text-slate-500">CPU LOAD</span><span>{h.cpu}%</span></div><Progress value={parseInt(h.cpu)} className="h-1.5 bg-slate-100" /></div><div className="space-y-1.5"><div className="flex justify-between items-center"><span className="text-slate-500">RAM USAGE</span><span>{h.ram}%</span></div><Progress value={parseInt(h.ram)} className="h-1.5 bg-slate-100" /></div></div>
                          <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-50 text-[10px]"><div className="flex items-center gap-2 font-bold text-emerald-600 bg-emerald-50/50 p-2 rounded-lg truncate"><ArrowDown className="w-3.5 h-3.5" /> <span className="text-slate-400 uppercase text-[8px] mr-1">Tải về:</span> {h.rx}</div><div className="flex items-center gap-2 font-bold text-blue-600 bg-blue-50/50 p-2 rounded-lg truncate"><ArrowUp className="w-3.5 h-3.5" /> <span className="text-slate-400 uppercase text-[8px] mr-1">Tải lên:</span> {h.tx}</div></div>
                          
                          <div className="flex justify-around pt-2 text-[9px] font-bold uppercase text-muted-foreground bg-slate-50/30 p-2 rounded-xl border border-dashed">
                            <div className="flex flex-col items-center gap-1">
                              <span>On-Login</span>
                              {h.onLoginOk ? <CheckCircle2 className="w-4 h-4 text-emerald-500" /> : <XCircleIcon className="w-4 h-4 text-red-500" />}
                            </div>
                            <div className="flex flex-col items-center gap-1">
                              <span>System Script</span>
                              {h.systemScriptOk ? <CheckCircle2 className="w-4 h-4 text-emerald-500" /> : <XCircleIcon className="w-4 h-4 text-red-500" />}
                            </div>
                            <div className="flex flex-col items-center gap-1">
                              <span>Scheduler</span>
                              {h.schedulerOk ? <CheckCircle2 className="w-4 h-4 text-emerald-500" /> : <XCircleIcon className="w-4 h-4 text-red-500" />}
                            </div>
                            <div className="flex flex-col items-center gap-1">
                              <span>Trạng thái</span>
                              <span className="text-primary font-black text-[11px] tabular-nums">{h.onlineCount} Online</span>
                            </div>
                          </div>
                        </div>
                      ); })}
                    </CardContent>
                  </Card>
                  <Card className="border-slate-100 shadow-sm">
                    <CardHeader className="text-center">
                      <CardTitle className="text-sm font-bold uppercase tracking-wider">Hệ thống Tự động</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4 text-center">
                      {needsSync ? (
                        <div className="space-y-4 animate-in fade-in zoom-in duration-300">
                          <div className="p-4 bg-primary/5 rounded-full w-16 h-16 mx-auto flex items-center justify-center text-primary shadow-inner border border-primary/10">
                            <Sparkles className={isUpdatingScript ? 'animate-pulse' : ''} />
                          </div>
                          <div className="space-y-2">
                            <p className="text-xs text-slate-700 font-medium">Phát hiện cấu hình trên Router chưa khớp với hệ thống.</p>
                            <p className="text-[10px] text-muted-foreground italic px-4">Nhấn nút bên dưới để tự động ghi đè On-login và Script chuẩn.</p>
                          </div>
                          <Button 
                            className="w-full h-12 shadow-lg shadow-primary/10 rounded-xl font-bold transition-all active:scale-95" 
                            onClick={handleUpdateScripts} 
                            disabled={isUpdatingScript}
                          >
                            {isUpdatingScript ? <RefreshCw className="animate-spin mr-2" /> : <Zap className="mr-2" />} 
                            Cấu hình ngay
                          </Button>
                        </div>
                      ) : (
                        <div className="space-y-4 animate-in fade-in zoom-in duration-500">
                          <div className="p-4 bg-emerald-50 rounded-full w-16 h-16 mx-auto flex items-center justify-center text-emerald-500 shadow-inner border border-emerald-100">
                            <CheckCircle2 className="w-8 h-8" />
                          </div>
                          <div className="space-y-1">
                            <p className="text-xs text-emerald-700 font-black uppercase tracking-wider">Hệ thống tối ưu</p>
                            <p className="text-[10px] text-muted-foreground italic px-4">Tất cả kịch bản tự động hóa đang hoạt động chuẩn xác.</p>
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
            {activeTab === 'webhook-logs' && <WebhookLogs />}
            {activeTab === 'mikrotik' && <MikroTikConfig />}
            {activeTab === 'server-profiles' && <ServerProfiles />}
            {activeTab === 'profiles' && <HotspotProfiles />}
            {activeTab === 'plans' && <PlanManagement />}
            {activeTab === 'settings' && <SystemSettings />}
          </div>
        </div>
      </main>
    </div>
  );
}
