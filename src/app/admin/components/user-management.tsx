"use client";

import { useState, useEffect } from 'react';
import { Users, Search, Filter, MoreHorizontal, UserX, UserCheck, Trash2, Loader2, Calendar } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useFirestore, useUser, errorEmitter, FirestorePermissionError } from '@/firebase';
import { collection, onSnapshot, query, orderBy, deleteDoc, doc, updateDoc } from 'firebase/firestore';
import { format } from 'date-fns';
import { vi } from 'date-fns/locale';

export default function UserManagement() {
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
    if (!db || !user || !confirm('Xóa người dùng này khỏi hệ thống?')) return;
    const docRef = doc(db, 'admins', user.uid, 'hotspot_users', id);
    deleteDoc(docRef).catch(e => {
       errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: docRef.path,
        operation: 'delete',
      }));
    });
  };

  const filteredUsers = hotspotUsers.filter(u => 
    u.username?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    u.planName?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex flex-col sm:flex-row justify-between items-center sm:items-center gap-4 text-center sm:text-left">
        <div>
          <h2 className="text-3xl font-bold font-headline">Người dùng Hotspot</h2>
          <p className="text-muted-foreground">Quản lý các tài khoản đã đăng ký và trạng thái truy cập</p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-muted-foreground" />
          <Input 
            placeholder="Tìm theo tên hoặc gói cước..." 
            className="pl-10 bg-white/5 border-white/10 h-10" 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      <Card className="bg-card/40 border-white/5">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="border-white/5 hover:bg-transparent">
                <TableHead>Tên tài khoản</TableHead>
                <TableHead>Gói cước</TableHead>
                <TableHead>Địa điểm</TableHead>
                <TableHead>Ngày đăng ký</TableHead>
                <TableHead>Trạng thái</TableHead>
                <TableHead className="text-right">Thao tác</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-48 text-center"><Loader2 className="animate-spin inline-block mr-2" /> Đang tải...</TableCell>
                </TableRow>
              ) : filteredUsers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-48 text-center text-muted-foreground">Không tìm thấy người dùng nào.</TableCell>
                </TableRow>
              ) : (
                filteredUsers.map((u) => (
                  <TableRow key={u.id} className="border-white/5 hover:bg-white/5">
                    <TableCell className="font-medium">{u.username}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="bg-primary/5 border-primary/20 text-primary text-[10px]">{u.planName}</Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{u.routerName}</TableCell>
                    <TableCell className="text-xs">
                      {u.createdAt?.toDate ? format(u.createdAt.toDate(), 'dd/MM/yyyy HH:mm', { locale: vi }) : '---'}
                    </TableCell>
                    <TableCell>
                      <Badge className={u.status === 'active' ? 'bg-green-500/20 text-green-400 border-none' : 'bg-red-500/20 text-red-400 border-none'}>
                        {u.status === 'active' ? 'Hoạt động' : 'Hết hạn'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon" className="hover:text-red-400" onClick={() => handleDeleteUser(u.id)}>
                        <Trash2 className="w-4 h-4" />
                      </Button>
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
