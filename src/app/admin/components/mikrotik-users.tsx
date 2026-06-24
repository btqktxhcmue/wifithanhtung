"use client";

import { useState, useEffect } from 'react';
import { Users, Loader2, RefreshCw, Server, User, Calendar, Shield, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { getMikroTikUsers } from '@/actions/mikrotik';
import { useFirestore, useUser } from '@/firebase';
import { collection, onSnapshot, query } from 'firebase/firestore';

export default function MikroTikUsers() {
  const { toast } = useToast();
  const { db } = useFirestore();
  const { user } = useUser();
  
  const [routers, setRouters] = useState<any[]>([]);
  const [selectedRouterId, setSelectedRouterId] = useState<string>('');
  const [mtUsers, setMtUsers] = useState<any[]>([]);
  const [isLoadingRouters, setIsLoadingRouters] = useState(true);
  const [isFetchingUsers, setIsFetchingUsers] = useState(false);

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

  const fetchUsers = async () => {
    const router = routers.find(r => r.id === selectedRouterId);
    if (!router) return;

    setIsFetchingUsers(true);
    try {
      const result = await getMikroTikUsers({
        host: router.host,
        port: router.port,
        username: router.username,
        password: router.password
      });

      if (result.success) {
        setMtUsers(result.data);
        toast({ title: "Thành công", description: `Đã tải ${result.data.length} tài khoản từ ${router.name}.` });
      } else {
        toast({ variant: "destructive", title: "Lỗi kết nối", description: result.message });
        setMtUsers([]);
      }
    } catch (error) {
      toast({ variant: "destructive", title: "Lỗi", description: "Không thể kết nối tới Router." });
    } finally {
      setIsFetchingUsers(false);
    }
  };

  useEffect(() => {
    if (selectedRouterId && routers.length > 0) {
      fetchUsers();
    }
  }, [selectedRouterId, routers]);

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-3xl font-bold font-headline">Tài khoản Router</h2>
          <p className="text-muted-foreground">Xem các tài khoản Hotspot thực tế đang có trên MikroTik</p>
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Select value={selectedRouterId} onValueChange={setSelectedRouterId}>
            <SelectTrigger className="w-full sm:w-[200px] bg-white">
              <Server className="w-4 h-4 mr-2 text-primary" />
              <SelectValue placeholder="Chọn Router" />
            </SelectTrigger>
            <SelectContent>
              {routers.map(r => (
                <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" size="icon" onClick={fetchUsers} disabled={isFetchingUsers || !selectedRouterId}>
            <RefreshCw className={`w-4 h-4 ${isFetchingUsers ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      <Card className="bg-white border-border shadow-sm">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Users className="w-5 h-5 text-primary" /> Danh sách Tài khoản trên Router
          </CardTitle>
          <CardDescription>Dữ liệu thời gian thực đồng bộ từ thiết bị</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50/50 hover:bg-slate-50/50">
                <TableHead>Tên tài khoản</TableHead>
                <TableHead>Profile</TableHead>
                <TableHead>Ngày hết hạn (Comment)</TableHead>
                <TableHead>Trạng thái</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isFetchingUsers ? (
                <TableRow>
                  <TableCell colSpan={4} className="h-48 text-center"><Loader2 className="animate-spin inline-block mr-2" /> Đang truy vấn MikroTik...</TableCell>
                </TableRow>
              ) : mtUsers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="h-48 text-center text-muted-foreground">
                    {!selectedRouterId ? "Vui lòng chọn Router để xem tài khoản." : "Không tìm thấy tài khoản nào hoặc lỗi kết nối."}
                  </TableCell>
                </TableRow>
              ) : (
                mtUsers.map((u, idx) => (
                  <TableRow key={idx} className="hover:bg-slate-50/50 transition-colors">
                    <TableCell className="font-bold text-slate-800">
                      <div className="flex items-center gap-2">
                        <User className="w-3.5 h-3.5 text-muted-foreground" />
                        {u.name}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="bg-blue-50 text-blue-600 border-blue-100">
                        {u.profile}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm">
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <Calendar className="w-3.5 h-3.5" />
                        {u.comment || 'Không có ghi chú'}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className={u.disabled === "true" ? "bg-red-50 text-red-600 border-red-200" : "bg-green-50 text-green-600 border-green-200"}>
                        {u.disabled === "true" ? "Đã khóa" : "Hoạt động"}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <div className="p-4 bg-amber-50 border border-amber-100 rounded-xl">
        <p className="text-xs text-amber-700 leading-relaxed">
          <strong>Thông tin:</strong> Danh sách này bao gồm tất cả các tài khoản đang tồn tại trong phần <code>/ip hotspot user</code> của MikroTik. 
          Các tài khoản được tạo từ hệ thống WiFiLink sẽ có phần <strong>Ngày hết hạn</strong> hiển thị ở cột <strong>Comment</strong>.
        </p>
      </div>
    </div>
  );
}
