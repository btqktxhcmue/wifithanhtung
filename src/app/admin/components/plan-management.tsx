"use client";

import { useState, useEffect } from 'react';
import { Package, Plus, Save, Trash2, Edit3, Zap, Clock, DollarSign, Tag, Info, Loader2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { useFirestore, useUser, errorEmitter, FirestorePermissionError } from '@/firebase';
import { collection, doc, setDoc, deleteDoc, onSnapshot, query, serverTimestamp } from 'firebase/firestore';
import { cn } from '@/lib/utils';

export default function PlanManagement() {
  const { toast } = useToast();
  const { db } = useFirestore();
  const { user } = useUser();
  
  const [plans, setPlans] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);

  const initialForm = {
    id: '',
    name: '',
    price: '',
    duration: '24 Giờ',
    speed: '20 Mbps',
    devices: '1 Thiết bị',
    description: '',
    mikrotikProfile: 'default',
    popular: false,
  };

  const [form, setForm] = useState(initialForm);

  useEffect(() => {
    if (!db || !user) return;

    const plansRef = collection(db, 'admins', user.uid, 'plans');
    const q = query(plansRef);

    const unsubscribe = onSnapshot(
      q, 
      (snapshot) => {
        const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setPlans(docs);
        setIsLoading(false);
      },
      async (serverError) => {
        const permissionError = new FirestorePermissionError({
          path: plansRef.path,
          operation: 'list',
        });
        errorEmitter.emit('permission-error', permissionError);
      }
    );

    return () => unsubscribe();
  }, [db, user]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { id, value } = e.target;
    setForm(prev => ({ ...prev, [id]: value }));
  };

  const handleAddNew = () => {
    setForm(initialForm);
    setShowForm(true);
  };

  const handleEdit = (p: any) => {
    setForm(p);
    setShowForm(true);
  };

  const handleCancel = () => {
    setShowForm(false);
    setForm(initialForm);
  };

  const handleSave = async () => {
    if (!db || !user) return;
    if (!form.name || !form.price || !form.mikrotikProfile) {
      toast({ variant: "destructive", title: "Thiếu thông tin", description: "Vui lòng điền tên, giá và profile MikroTik." });
      return;
    }

    setIsSaving(true);
    const planId = form.id || doc(collection(db, 'unused')).id;
    const planRef = doc(db, 'admins', user.uid, 'plans', planId);
    
    const { id, ...formData } = form;
    const data = {
      ...formData,
      updatedAt: serverTimestamp(),
    };
    
    setDoc(planRef, data, { merge: true })
      .then(() => {
        toast({ title: "Thành công", description: `Đã lưu gói cước ${form.name}.` });
        setShowForm(false);
        setForm(initialForm);
      })
      .catch(async (serverError) => {
        const permissionError = new FirestorePermissionError({
          path: planRef.path,
          operation: 'write',
          requestResourceData: data,
        });
        errorEmitter.emit('permission-error', permissionError);
      })
      .finally(() => setIsSaving(false));
  };

  const handleDelete = async (id: string) => {
    if (!db || !user || !confirm('Xóa gói cước này?')) return;
    const planRef = doc(db, 'admins', user.uid, 'plans', id);
    deleteDoc(planRef)
      .then(() => toast({ title: "Đã xóa", description: "Gói cước đã được gỡ bỏ." }))
      .catch(async (serverError) => {
        const permissionError = new FirestorePermissionError({
          path: planRef.path,
          operation: 'delete',
        });
        errorEmitter.emit('permission-error', permissionError);
      });
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500 pb-20">
      <div className="flex flex-col sm:flex-row justify-between items-center text-center sm:text-left gap-4">
        <div className="w-full">
          <h2 className="text-3xl font-bold font-headline">Quản Lý Gói Cước</h2>
          <p className="text-muted-foreground text-sm">Tùy chỉnh các gói hiển thị cho khách và profile MikroTik tương ứng</p>
        </div>
        {!showForm && (
          <Button onClick={handleAddNew} className="gap-2 shadow-lg shadow-primary/20 w-full sm:w-auto">
            <Plus className="w-4 h-4" /> Tạo Gói Mới
          </Button>
        )}
      </div>

      <div className={cn("grid gap-8", showForm ? "grid-cols-1 lg:grid-cols-2" : "grid-cols-1")}>
        {/* Form Card */}
        {showForm && (
          <Card className="bg-card/40 border-white/5 h-fit sticky top-4">
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div className="space-y-1 w-full">
                <CardTitle className="flex items-center justify-center sm:justify-start gap-2">
                  <Package className="w-5 h-5 text-primary" /> {form.id ? 'Chỉnh Sửa Gói' : 'Thêm Gói Cước Mới'}
                </CardTitle>
                <CardDescription className="text-center sm:text-left">Cấu hình thông số kỹ thuật và giá cả</CardDescription>
              </div>
              <Button variant="ghost" size="icon" onClick={handleCancel}>
                <X className="w-4 h-4" />
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="name">Tên Gói Cước (Ví dụ: Gói Tuần Pro)</Label>
                <Input id="name" value={form.name} onChange={handleInputChange} className="bg-white/5 border-white/10" placeholder="Tên hiển thị cho khách" />
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="price">Giá Tiền (VNĐ)</Label>
                  <div className="relative">
                    <DollarSign className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                    <Input id="price" value={form.price} onChange={handleInputChange} className="pl-10 bg-white/5 border-white/10" placeholder="10.000" />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="mikrotikProfile">MikroTik Profile (Quan trọng)</Label>
                  <div className="relative">
                    <Tag className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                    <Input id="mikrotikProfile" value={form.mikrotikProfile} onChange={handleInputChange} className="pl-10 bg-white/5 border-white/10" placeholder="7day_profile" />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="duration">Thời hạn hiển thị</Label>
                  <div className="relative">
                    <Clock className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                    <Input id="duration" value={form.duration} onChange={handleInputChange} className="pl-10 bg-white/5 border-white/10" placeholder="24 Giờ" />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="speed">Tốc độ hiển thị</Label>
                  <div className="relative">
                    <Zap className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                    <Input id="speed" value={form.speed} onChange={handleInputChange} className="pl-10 bg-white/5 border-white/10" placeholder="20 Mbps" />
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="description">Mô tả ngắn</Label>
                <Textarea id="description" value={form.description} onChange={handleInputChange} className="bg-white/5 border-white/10 min-h-[100px]" placeholder="Gói cước dành cho..." />
              </div>

              <div className="flex items-center space-x-2 pt-2">
                <Switch id="popular" checked={form.popular} onCheckedChange={(val) => setForm(f => ({...f, popular: val}))} />
                <Label htmlFor="popular">Đánh dấu là gói Phổ Biến</Label>
              </div>
            </CardContent>
            <CardFooter className="flex flex-col sm:flex-row gap-2">
              <Button className="flex-1 gap-2 w-full" onClick={handleSave} disabled={isSaving}>
                <Save className="w-4 h-4" /> {isSaving ? "Đang lưu..." : "Lưu Gói Cước"}
              </Button>
              <Button variant="outline" className="w-full sm:w-auto" onClick={handleCancel}>Hủy</Button>
            </CardFooter>
          </Card>
        )}

        {/* List Card */}
        <Card className={cn("bg-card/40 border-white/5 h-fit", !showForm && "max-w-4xl mx-auto")}>
          <CardHeader>
            <CardTitle className="text-center sm:text-left">Gói Cước Hiện Tại</CardTitle>
            <CardDescription className="text-center sm:text-left">Danh sách các gói đang được hiển thị ở trang chủ</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="flex justify-center p-8"><Loader2 className="animate-spin text-primary" /></div>
            ) : plans.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground border border-dashed rounded-lg">
                Chưa có gói cước nào. Hãy tạo gói đầu tiên của bạn.
              </div>
            ) : (
              <div className="space-y-4">
                {plans.map((p) => (
                  <div key={p.id} className="flex flex-col sm:flex-row items-center justify-between p-4 rounded-xl bg-white/5 border border-white/5 hover:border-primary/20 transition-all group gap-4">
                    <div className="flex items-center gap-4 w-full">
                      <div className={`p-2 rounded-lg ${p.popular ? 'bg-primary/20 text-primary' : 'bg-secondary text-muted-foreground'}`}>
                        <Package className="w-5 h-5" />
                      </div>
                      <div className="flex-1 text-center sm:text-left">
                        <h4 className="font-bold flex items-center justify-center sm:justify-start gap-2">
                          {p.name} {p.popular && <span className="text-[10px] bg-primary/20 px-1 rounded uppercase tracking-wider text-primary">Hot</span>}
                        </h4>
                        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 text-xs text-muted-foreground">
                          <span className="text-accent font-semibold">{p.price} VNĐ</span>
                          <span>•</span>
                          <span>{p.duration}</span>
                          <span>•</span>
                          <span>{p.mikrotikProfile}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-2 w-full sm:w-auto justify-end sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                      <Button variant="ghost" size="icon" onClick={() => handleEdit(p)} className="hover:text-primary h-8 w-8">
                        <Edit3 className="w-4 h-4" />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => handleDelete(p.id)} className="hover:text-red-400 h-8 w-8">
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
