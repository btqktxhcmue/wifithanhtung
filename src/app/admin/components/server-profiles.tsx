
"use client";

import { useState, useEffect } from 'react';
import { Server, RefreshCw, Loader2, Info, CheckCircle2, ShieldCheck, HelpCircle, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Checkbox } from '@/components/ui/checkbox';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { useToast } from '@/hooks/use-toast';
import { getMikroTikServerProfiles, updateMikroTikServerProfile } from '@/actions/mikrotik';
import { useFirestore, useUser } from '@/firebase';
import { collection, onSnapshot, query } from 'firebase/firestore';

const LOGIN_METHODS = [
  { id: 'mac', label: 'MAC' },
  { id: 'cookie', label: 'Cookie' },
  { id: 'http-chap', label: 'HTTP CHAP' },
  { id: 'https', label: 'HTTPS' },
  { id: 'http-pap', label: 'HTTP PAP' },
  { id: 'trial', label: 'Trial' },
  { id: 'mac-cookie', label: 'MAC Cookie' },
];

export default function ServerProfiles() {
  const { toast } = useToast();
  const { db } = useFirestore();
  const { user } = useUser();
  
  const [routers, setRouters] = useState<any[]>([]);
  const [selectedRouterId, setSelectedRouterId] = useState<string>('');
  const [serverProfiles, setServerProfiles] = useState<any[]>([]);
  const [isLoadingRouters, setIsLoadingRouters] = useState(true);
  const [isFetching, setIsFetching] = useState(false);
  const [isUpdating, setIsUpdating] = useState<string | null>(null);

  // Load Routers from Firestore
  useEffect(() => {
    if (!db || !user) return;
    const routersRef = collection(db, 'admins', user.uid, 'routers');
    const unsubscribe = onSnapshot(query(routersRef), (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setRouters(docs);
      if (docs.length > 0 && !selectedRouterId) {
        setSelectedRouterId(docs[0].id);
      }
      setIsLoadingRouters(false);
    });
    return () => unsubscribe();
  }, [db, user, selectedRouterId]);

  const fetchProfiles = async () => {
    const router = routers.find(r => r.id === selectedRouterId);
    if (!router) return;

    setIsFetching(true);
    try {
      const result = await getMikroTikServerProfiles({
        host: router.host,
        port: router.port,
        username: router.username,
        password: router.password
      });

      if (result.success) {
        setServerProfiles(result.data);
      } else {
        toast({ variant: "destructive", title: "Lỗi kết nối", description: result.message });
        setServerProfiles([]);
      }
    } catch (error) {
      toast({ variant: "destructive", title: "Lỗi", description: "Không thể kết nối tới Router." });
    } finally {
      setIsFetching(false);
    }
  };

  useEffect(() => {
    if (selectedRouterId && routers.length > 0) {
      fetchProfiles();
    }
  }, [selectedRouterId, routers]);

  const handleToggleLoginBy = async (profile: any, methodId: string, checked: boolean) => {
    const router = routers.find(r => r.id === selectedRouterId);
    if (!router) return;

    // Chuẩn bị chuỗi login-by mới
    let currentMethods = (profile['login-by'] || '').split(',');
    if (checked) {
      if (!currentMethods.includes(methodId)) currentMethods.push(methodId);
    } else {
      currentMethods = currentMethods.filter((m: string) => m !== methodId);
    }
    const newLoginBy = currentMethods.filter((m: string) => m !== '').join(',');

    setIsUpdating(profile['.id']);
    try {
      const result = await updateMikroTikServerProfile({
        host: router.host,
        port: router.port,
        username: router.username,
        password: router.password
      }, profile['.id'], newLoginBy);

      if (result.success) {
        toast({ title: "Thành công", description: `Đã cập nhật phương thức đăng nhập cho ${profile.name}.` });
        fetchProfiles();
      } else {
        toast({ variant: "destructive", title: "Lỗi Router", description: result.message });
      }
    } catch (error: any) {
      toast({ variant: "destructive", title: "Lỗi hệ thống", description: error.message });
    } finally {
      setIsUpdating(null);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-20 px-1 sm:px-0">
      <div className="flex flex-col sm:flex-row justify-between items-center gap-4 text-center sm:text-left">
        <div className="w-full sm:w-auto">
          <h2 className="text-2xl sm:text-3xl font-bold font-headline text-slate-800">Server Profiles</h2>
          <p className="text-muted-foreground text-sm">Quản lý cơ chế xác thực trang chào (Hotspot)</p>
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Select value={selectedRouterId} onValueChange={setSelectedRouterId}>
            <SelectTrigger className="w-full sm:w-[200px] bg-white h-11 rounded-xl shadow-sm border-slate-200">
              <Server className="w-4 h-4 mr-2 text-primary" />
              <SelectValue placeholder="Chọn Router" />
            </SelectTrigger>
            <SelectContent className="rounded-xl">
              {routers.map(r => (
                <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" size="icon" onClick={fetchProfiles} disabled={isFetching || !selectedRouterId} className="flex-shrink-0 h-11 w-11 rounded-xl border-slate-200">
            <RefreshCw className={`w-4 h-4 ${isFetching ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      <Alert className="bg-blue-50 border-blue-100 rounded-[1.5rem] shadow-sm animate-in slide-in-from-top-2 duration-700">
        <div className="flex items-center gap-2 text-blue-700 font-bold mb-1">
          <HelpCircle className="h-5 w-5" />
          <AlertTitle className="text-sm">Hướng dẫn cấu hình tự động kết nối</AlertTitle>
        </div>
        <AlertDescription className="text-xs text-blue-600 leading-relaxed">
          Nếu bạn muốn khách <strong>tự động kết nối lần sau không phải đăng nhập lại</strong> hãy tích vào: 
          <span className="bg-white px-2 py-0.5 rounded mx-1 font-black">MAC cookie</span>, 
          <span className="bg-white px-2 py-0.5 rounded mx-1 font-black">HTTP PAP</span>, 
          <span className="bg-white px-2 py-0.5 rounded mx-1 font-black">HTTP CHAP</span>, 
          <span className="bg-white px-2 py-0.5 rounded mx-1 font-black">Cookie</span>, 
          <span className="bg-white px-2 py-0.5 rounded mx-1 font-black">MAC</span>.
        </AlertDescription>
      </Alert>

      <Card className="bg-white border-slate-100 shadow-sm rounded-2xl overflow-hidden">
        <CardHeader className="bg-slate-50/50 border-b border-slate-100 p-4">
          <CardTitle className="text-lg flex items-center justify-center sm:justify-start gap-2">
            <ShieldCheck className="w-5 h-5 text-primary" /> Cấu hình Login Method
          </CardTitle>
          <CardDescription className="text-center sm:text-left text-[11px]">Chọn các phương thức đăng nhập được phép cho từng máy chủ Hotspot</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto custom-scrollbar">
            <div className="min-w-[1000px]">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/50 hover:bg-transparent">
                    <TableHead className="px-6 font-bold text-slate-700 w-48">Tên Server</TableHead>
                    {LOGIN_METHODS.map(m => (
                      <TableHead key={m.id} className="text-center font-bold text-slate-700 px-2">{m.label}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isFetching ? (
                    <TableRow>
                      <TableCell colSpan={8} className="h-48 text-center"><Loader2 className="animate-spin inline-block mr-2" /> Đang tải dữ liệu từ Router...</TableCell>
                    </TableRow>
                  ) : serverProfiles.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="h-48 text-center text-muted-foreground text-xs">
                        {!selectedRouterId ? "Vui lòng chọn Router để xem cấu hình." : "Không tìm thấy hồ sơ nào."}
                      </TableCell>
                    </TableRow>
                  ) : (
                    serverProfiles.map((p, idx) => (
                      <TableRow key={idx} className="hover:bg-slate-50/30 transition-colors group relative">
                        <TableCell className="px-6 font-bold text-primary whitespace-nowrap text-sm">
                          {p.name}
                          {isUpdating === p['.id'] && <Loader2 className="w-3 h-3 animate-spin inline-block ml-2 opacity-50" />}
                        </TableCell>
                        {LOGIN_METHODS.map(m => {
                          const isChecked = (p['login-by'] || '').split(',').includes(m.id);
                          return (
                            <TableCell key={m.id} className="text-center px-2">
                              <div className="flex justify-center">
                                <Checkbox 
                                  checked={isChecked} 
                                  disabled={isUpdating === p['.id']}
                                  onCheckedChange={(checked) => handleToggleLoginBy(p, m.id, !!checked)}
                                  className="h-5 w-5 rounded-md data-[state=checked]:bg-primary shadow-sm transition-all active:scale-90"
                                />
                              </div>
                            </TableCell>
                          );
                        })}
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </CardContent>
      </Card>
      
      <div className="flex items-center gap-3 p-4 bg-emerald-50 border border-emerald-100 rounded-2xl">
        <div className="p-2 bg-emerald-500 rounded-xl text-white shadow-lg shadow-emerald-500/20">
          <Info className="w-5 h-5" />
        </div>
        <div>
          <p className="text-sm font-black text-emerald-800 uppercase tracking-tight">Ghi chú vận hành</p>
          <p className="text-[11px] text-emerald-600 font-medium italic">Sau khi cập nhật, cài đặt sẽ có hiệu lực ngay lập tức trên Router MikroTik.</p>
        </div>
      </div>
    </div>
  );
}
