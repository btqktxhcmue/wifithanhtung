
"use client";

import { useState, useEffect } from 'react';
import { Globe, Search, Trash2, Loader2, Calendar, User, Shield, Activity } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useFirestore, useUser, errorEmitter, FirestorePermissionError } from '@/firebase';
import { collection, onSnapshot, query, orderBy, deleteDoc, doc, updateDoc } from 'firebase/firestore';
import { format } from 'date-fns';
import { vi } from 'date-fns/locale';
import { useToast } from '@/hooks/use-toast';

export default function UserManagement() {
  const { toast } = useToast();
  const { db } = useFirestore();
  const { user } = useUser();
  const [hotspotUsers, setHotspotUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    if (!db || !user) return;

    const usersRef = collection(db, 'admins', user.uid, 'hotspot_users');
    const q = query(usersRef, orderBy('createdAt', 'desc'));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        setHotspotUsers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
        setLoading(false);
      },
      (error) => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: usersRef.path,
          operation: 'list',
        }));
      }
    );

    return () => unsubscribe();
  }, [db, user]);

  const handleDeleteUser = async (id: string) => {
    if (!db || !user || !confirm('Xóa tài khoản này khỏi hệ thống Cloud?')) return;
    const docRef = doc(db, 'admins', user.uid, 'hotspot_users', id);
    deleteDoc(docRef)
      .then(() => toast({ title: "Đã xóa", description: "Dữ liệu người dùng đã được gỡ bỏ." }))
      .catch(e => {
       errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: docRef.path,
        operation: 'delete',
      }));
    });
  };

  const filteredUsers = hotspotUsers.filter(u => 
    u.username?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    u.fullName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    u.planName?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-20">
      <div className="flex flex-col sm:flex-row justify-between items-center sm:items-center gap-4 text-center sm:text-left">
        <div>
          <h2 className="text-3xl font-bold font-headline">Tài khoản trên Web</h2>
          <p className="text-muted-foreground">Danh sách khách hàng đã đăng ký qua trang chủ</p>
        </div>
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-muted-foreground" />
          <Input 
            placeholder="Tìm tên khách hoặc tài khoản..." 
            className="pl-10 bg-white border-slate-200 h-10 shadow-sm" 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      <Card className="bg-white border-slate-100 shadow-sm overflow-hidden">
        <CardHeader className="pb-2">
          <CardTitle className="text-lg flex items-center gap-2">
            <Globe className="w-5 h-5 text-primary" /> Cơ sở dữ liệu Cloud
          </CardTitle>
          <CardDescription>Thông tin lưu trữ phục vụ việc tra cứu và gia hạn của khách hàng</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50/50 hover:bg-transparent">
                <TableHead>Khách hàng</TableHead>
                <TableHead>Tên tài khoản</TableHead>
                <TableHead>Gói cước</TableHead>
                <TableHead>Ngày hết hạn</TableHead>
                <TableHead>Trạng thái</TableHead>
                <TableHead className="text-right">Thao tác</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-48 text-center"><Loader2 className="animate-spin inline-block mr-2" /> Đang tải dữ liệu...</TableCell>
                </TableRow>
              ) : filteredUsers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-48 text-center text-muted-foreground">
                    {searchTerm ? "Không tìm thấy kết quả phù hợp." : "Chưa có tài khoản nào đăng ký trên web."}
                  </TableCell>
                </TableRow>
              ) : (
                filteredUsers.map((u) => (
                  <TableRow key={u.id} className="hover:bg-slate-50/50 transition-colors group">
                    <TableCell className="font-bold text-slate-900">
                      <div className="flex flex-col">
                        <span>{u.fullName || 'Chưa cập nhật'}</span>
                        <span className="text-[10px] text-muted-foreground font-normal uppercase tracking-wider">Router: {u.routerName || 'Mặc định'}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2 text-sm text-slate-600">
                        <User className="w-3.5 h-3.5" />
                        {u.username}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="bg-blue-50 border-blue-100 text-blue-600 text-[10px]">
                        {u.planName}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs">
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <Calendar className="w-3.5 h-3.5" />
                        {u.expiredAt?.toDate ? format(u.expiredAt.toDate(), 'dd/MM/yyyy', { locale: vi }) : 'Chưa có'}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge className={u.status === 'active' ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-red-50 text-red-600 border-red-100'}>
                        {u.status === 'active' ? 'Hoạt động' : 'Hết hạn'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          className="h-8 w-8 text-slate-400 hover:text-red-500 hover:bg-red-50" 
                          onClick={() => handleDeleteUser(u.id)}
                          title="Xóa tài khoản"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
