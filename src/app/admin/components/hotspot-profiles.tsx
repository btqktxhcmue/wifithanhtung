"use client";

import { useState, useEffect } from 'react';
import { Layers, Loader2, RefreshCw, Server, Zap, Clock, Shield } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { getMikroTikProfiles } from '@/actions/mikrotik';
import { useFirestore, useUser } from '@/firebase';
import { collection, onSnapshot, query } from 'firebase/firestore';

export default function HotspotProfiles() {
  const { toast } = useToast();
  const { db } = useFirestore();
  const { user } = useUser();
  
  const [routers, setRouters] = useState<any[]>([]);
  const [selectedRouterId, setSelectedRouterId] = useState<string>('');
  const [profiles, setProfiles] = useState<any[]>([]);
  const [isLoadingRouters, setIsLoadingRouters] = useState(true);
  const [isFetchingProfiles, setIsFetchingProfiles] = useState(false);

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
  }, [db, user]);

  const fetchProfiles = async () => {
    const router = routers.find(r => r.id === selectedRouterId);
    if (!router) return;

    setIsFetchingProfiles(true);
    try {
      const result = await getMikroTikProfiles({
        host: router.host,
        port: router.port,
        username: router.username,
        password: router.password
      });

      if (result.success) {
        setProfiles(result.data);
        toast({ title: "Thành công", description: `Đã tải ${result.data.length} profile từ ${router.name}.` });
      } else {
        toast({ variant: "destructive", title: "Lỗi kết nối", description: result.message });
        setProfiles([]);
      }
    } catch (error) {
      toast({ variant: "destructive", title: "Lỗi", description: "Không thể kết nối tới Router." });
    } finally {
      setIsFetchingProfiles(false);
    }
  };

  useEffect(() => {
    if (selectedRouterId && routers.length > 0) {
      fetchProfiles();
    }
  }, [selectedRouterId, routers]);

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-3xl font-bold font-headline">Dịch vụ MikroTik</h2>
          <p className="text-muted-foreground">Xem các Hotspot Profiles thực tế trên Router của bạn</p>
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Select value={selectedRouterId} onValueChange={setSelectedRouterId}>
            <SelectTrigger className="w-full sm:w-[200px] bg-white border-border">
              <Server className="w-4 h-4 mr-2 text-primary" />
              <SelectValue placeholder="Chọn Router" />
            </SelectTrigger>
            <SelectContent>
              {routers.map(r => (
                <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" size="icon" onClick={fetchProfiles} disabled={isFetchingProfiles || !selectedRouterId}>
            <RefreshCw className={`w-4 h-4 ${isFetchingProfiles ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      <Card className="bg-white border-border shadow-sm">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Layers className="w-5 h-5 text-primary" /> Danh sách User Profiles
          </CardTitle>
          <CardDescription>Các cấu hình gói cước đang có sẵn trên MikroTik</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50/50 hover:bg-slate-50/50">
                <TableHead>Tên Profile</TableHead>
                <TableHead>Giới hạn Tốc độ</TableHead>
                <TableHead>Shared Users</TableHead>
                <TableHead>Keepalive</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isFetchingProfiles ? (
                <TableRow>
                  <TableCell colSpan={5} className="h-48 text-center"><Loader2 className="animate-spin inline-block mr-2" /> Đang truy vấn MikroTik...</TableCell>
                </TableRow>
              ) : profiles.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="h-48 text-center text-muted-foreground">
                    {!selectedRouterId ? "Vui lòng chọn Router để xem dịch vụ." : "Không tìm thấy profile nào hoặc lỗi kết nối."}
                  </TableCell>
                </TableRow>
              ) : (
                profiles.map((p, idx) => (
                  <TableRow key={idx} className="hover:bg-slate-50/50 transition-colors">
                    <TableCell className="font-bold text-primary">{p.name}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Zap className="w-3 h-3 text-orange-400" />
                        <span className="text-xs">{p['rate-limit'] || 'Không giới hạn'}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Shield className="w-3 h-3 text-blue-400" />
                        <span className="text-xs">{p['shared-users'] || '1'}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <Clock className="w-3 h-3" />
                        <span className="text-xs">{p['keepalive-timeout'] || 'Mặc định'}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="bg-green-50 text-green-600 border-green-200">Hoạt động</Badge>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <div className="p-4 bg-blue-50 border border-blue-100 rounded-xl">
        <p className="text-xs text-blue-600 leading-relaxed">
          <strong>Lưu ý:</strong> Đây là dữ liệu thực tế được đồng bộ trực tiếp từ thiết bị MikroTik của bạn. 
          Để sử dụng các profile này cho khách hàng, hãy đảm bảo bạn đã gán đúng <strong>Tên Profile</strong> 
          vào mục <strong>Quản lý Gói cước</strong> trong hệ thống.
        </p>
      </div>
    </div>
  );
}
