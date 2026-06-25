"use client";

import { useState, useEffect } from 'react';
import { Package, Plus, Save, Trash2, Edit3, Zap, Clock, DollarSign, Tag, Loader2, X, Palette, Check, Smartphone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { useFirestore, useUser, errorEmitter, FirestorePermissionError } from '@/firebase';
import { collection, doc, setDoc, deleteDoc, onSnapshot, query, serverTimestamp } from 'firebase/firestore';
import { cn } from '@/lib/utils';

const COLORS = [
  { name: 'Xanh chuyên nghiệp', value: 'blue', class: 'bg-blue-500' },
  { name: 'Lục bảo', value: 'emerald', class: 'bg-emerald-500' },
  { name: 'Cam rực rỡ', value: 'orange', class: 'bg-orange-500' },
  { name: 'Tím tinh tế', value: 'purple', class: 'bg-purple-500' },
  { name: 'Hồng lãng mạn', value: 'rose', class: 'bg-rose-500' },
  { name: 'Xám sang trọng', value: 'slate', class: 'bg-slate-700' },
];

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
    color: 'blue',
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
    setForm({ ...initialForm, ...p });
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

  const getBorderColor = (colorName: string) => {
    switch (colorName) {
      case 'emerald': return 'border-emerald-500/20 hover:border-emerald-500/40';
      case 'orange': return 'border-orange-500/20 hover:border-orange-500/40';
      case 'purple': return 'border-purple-500/20 hover:border-purple-500/40';
      case 'rose': return 'border-rose-500/20 hover:border-rose-500/40';
      case 'slate': return 'border-slate-500/20 hover:border-slate-500/40';
      default: return 'border-blue-500/20 hover:border-blue-500/40';
    }
  };

  const getTextColor = (colorName: string) => {
    switch (colorName) {
      case 'emerald': return 'text-emerald-600';
      case 'orange': return 'text-orange-600';
      case 'purple': return 'text-purple-600';
      case 'rose': return 'text-rose-600';
      case 'slate': return 'text-slate-700';
      default: return 'text-blue-600';
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500 pb-20">
      <div className="flex flex-col sm:flex-row justify-between items-center text-center sm:text-left gap-4">
        <div className="w-full">
          <h2 className="text-3xl font-bold font-headline text-slate-800">Tạo gói dịch vụ trên web</h2>
          <p className="text-muted-foreground text-sm">Tùy chỉnh các gói hiển thị cho khách hàng</p>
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
          <Card className="bg-white border-slate-100 h-fit sticky top-4 shadow-xl rounded-3xl overflow-hidden">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 border-b border-slate-50">
              <div className="space-y-1 w-full">
                <CardTitle className="flex items-center justify-center sm:justify-start gap-2 text-primary">
                  <Package className="w-5 h-5" /> {form.id ? 'Chỉnh Sửa Gói' : 'Thêm Gói Cước Mới'}
                </CardTitle>
                <CardDescription className="text-center sm:text-left text-xs">Cấu hình thông số kỹ thuật và màu sắc hiển thị</CardDescription>
              </div>
              <Button variant="ghost" size="icon" onClick={handleCancel} className="rounded-full">
                <X className="w-4 h-4" />
              </Button>
            </CardHeader>
            <CardContent className="space-y-6 pt-6">
              <div className="space-y-2">
                <Label htmlFor="name" className="text-xs font-bold uppercase text-slate-500">Tên Gói Cước</Label>
                <Input id="name" value={form.name} onChange={handleInputChange} placeholder="Tên hiển thị cho khách" className="h-11 rounded-xl" />
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="price" className="text-xs font-bold uppercase text-slate-500">Giá Tiền (VNĐ)</Label>
                  <div className="relative">
                    <DollarSign className="absolute left-3 top-3.5 w-4 h-4 text-muted-foreground" />
                    <Input id="price" value={form.price} onChange={handleInputChange} className="pl-10 h-11 rounded-xl" placeholder="10.000" />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="mikrotikProfile" className="text-xs font-bold uppercase text-slate-500">MikroTik Profile</Label>
                  <div className="relative">
                    <Tag className="absolute left-3 top-3.5 w-4 h-4 text-muted-foreground" />
                    <Input id="mikrotikProfile" value={form.mikrotikProfile} onChange={handleInputChange} className="pl-10 h-11 rounded-xl" placeholder="7day_profile" />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="duration" className="text-xs font-bold uppercase text-slate-500">Thời hạn</Label>
                  <div className="relative">
                    <Clock className="absolute left-3 top-3.5 w-4 h-4 text-muted-foreground" />
                    <Input id="duration" value={form.duration} onChange={handleInputChange} className="pl-10 h-11 rounded-xl" placeholder="24 Giờ" />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="speed" className="text-xs font-bold uppercase text-slate-500">Tốc độ</Label>
                  <div className="relative">
                    <Zap className="absolute left-3 top-3.5 w-4 h-4 text-muted-foreground" />
                    <Input id="speed" value={form.speed} onChange={handleInputChange} className="pl-10 h-11 rounded-xl" placeholder="20 Mbps" />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="devices" className="text-xs font-bold uppercase text-slate-500">Thiết bị</Label>
                  <div className="relative">
                    <Smartphone className="absolute left-3 top-3.5 w-4 h-4 text-muted-foreground" />
                    <Input id="devices" value={form.devices} onChange={handleInputChange} className="pl-10 h-11 rounded-xl" placeholder="1 Thiết bị" />
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="description" className="text-xs font-bold uppercase text-slate-500">Mô tả ngắn</Label>
                <Textarea id="description" value={form.description} onChange={handleInputChange} className="min-h-[80px] rounded-xl" placeholder="Gói cước dành cho..." />
              </div>

              <div className="space-y-3">
                <Label className="text-xs font-bold uppercase text-slate-500 flex items-center gap-2">
                  <Palette className="w-3.5 h-3.5" /> Chọn màu sắc cho thẻ
                </Label>
                <div className="flex flex-wrap gap-3">
                  {COLORS.map((c) => (
                    <button
                      key={c.value}
                      type="button"
                      onClick={() => setForm(f => ({ ...f, color: c.value }))}
                      className={cn(
                        "w-8 h-8 rounded-full transition-all flex items-center justify-center ring-offset-2",
                        c.class,
                        form.color === c.value ? "ring-2 ring-primary scale-110" : "opacity-80 hover:opacity-100 hover:scale-105"
                      )}
                      title={c.name}
                    >
                      {form.color === c.value && <Check className="w-4 h-4 text-white" />}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center space-x-2 pt-2 bg-slate-50 p-4 rounded-xl border border-slate-100">
                <Switch id="popular" checked={form.popular} onCheckedChange={(val) => setForm(f => ({...f, popular: val}))} />
                <Label htmlFor="popular" className="cursor-pointer font-bold text-slate-700">Đánh dấu là gói Phổ Biến</Label>
              </div>
            </CardContent>
            <CardFooter className="flex flex-col sm:flex-row gap-2 border-t border-slate-50 pt-6">
              <Button className="flex-1 h-12 gap-2 w-full shadow-lg rounded-xl font-bold" onClick={handleSave} disabled={isSaving}>
                <Save className="w-4 h-4" /> {isSaving ? "Đang lưu..." : "Lưu Thay Đổi"}
              </Button>
              <Button variant="outline" className="w-full sm:w-auto h-12 rounded-xl px-8" onClick={handleCancel}>Hủy</Button>
            </CardFooter>
          </Card>
        )}

        {/* List Card */}
        <Card className={cn("bg-white border-slate-100 h-fit shadow-sm rounded-3xl", !showForm && "max-w-4xl mx-auto")}>
          <CardHeader>
            <CardTitle className="text-center sm:text-left text-lg">Danh Sách Gói Cước & Giao Diện</CardTitle>
            <CardDescription className="text-center sm:text-left text-xs">Các gói này đang hiển thị tại trang chủ</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="flex justify-center p-8"><Loader2 className="animate-spin text-primary" /></div>
            ) : plans.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground border border-dashed rounded-3xl">
                Chưa có gói cước nào. Hãy tạo gói đầu tiên của bạn.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {plans.map((p) => (
                  <div 
                    key={p.id} 
                    className={cn(
                      "flex flex-col p-6 rounded-2xl border transition-all group gap-2",
                      getBorderColor(p.color || 'blue'),
                      "bg-slate-50/30"
                    )}
                  >
                    <div className="flex justify-between items-start">
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <h4 className={cn("font-black", getTextColor(p.color || 'blue'))}>{p.name}</h4>
                          {p.popular && <Badge className="bg-primary text-white text-[10px] h-4">HOT</Badge>}
                        </div>
                        <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{p.description}</p>
                        <div className="flex flex-wrap gap-2 mt-4">
                          <Badge variant="outline" className={cn("text-[10px] font-bold border-emerald-100 bg-emerald-50 text-emerald-600")}>{p.price} VNĐ</Badge>
                          <Badge variant="outline" className="text-[10px] text-slate-500 border-slate-200 bg-white">{p.duration}</Badge>
                          <Badge variant="outline" className="text-[10px] text-slate-500 border-slate-200 bg-white">{p.devices || '1 TB'}</Badge>
                        </div>
                      </div>
                      <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <Button variant="ghost" size="icon" onClick={() => handleEdit(p)} className="hover:text-primary h-8 w-8">
                          <Edit3 className="w-4 h-4" />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => handleDelete(p.id)} className="hover:text-red-500 h-8 w-8">
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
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
