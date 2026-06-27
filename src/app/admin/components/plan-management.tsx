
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
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: plansRef.path,
          operation: 'list',
        }));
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
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleEdit = (p: any) => {
    setForm({ ...initialForm, ...p });
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: planRef.path,
          operation: 'write',
          requestResourceData: data,
        }));
      })
      .finally(() => setIsSaving(false));
  };

  const handleDelete = async (id: string) => {
    if (!db || !user || !confirm('Xóa gói cước này khỏi hệ thống web?')) return;
    const planRef = doc(db, 'admins', user.uid, 'plans', id);
    deleteDoc(planRef)
      .then(() => toast({ title: "Đã xóa", description: "Gói cước đã được gỡ bỏ." }))
      .catch(async (serverError) => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: planRef.path,
          operation: 'delete',
        }));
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

  const getBgColor = (colorName: string) => {
    switch (colorName) {
      case 'emerald': return 'bg-emerald-50/50';
      case 'orange': return 'bg-orange-50/50';
      case 'purple': return 'bg-purple-50/50';
      case 'rose': return 'bg-rose-50/50';
      case 'slate': return 'bg-slate-50';
      default: return 'bg-blue-50/50';
    }
  };

  return (
    <div className="space-y-6 sm:space-y-8 animate-in fade-in duration-500 pb-20 px-1 sm:px-0">
      <div className="flex flex-col sm:flex-row justify-between items-center text-center sm:text-left gap-4">
        <div className="w-full">
          <h2 className="text-2xl sm:text-3xl font-bold font-headline text-slate-800 uppercase tracking-tight">Gói cước trên Web</h2>
          <p className="text-muted-foreground text-sm">Tùy chỉnh các gói hiển thị cho khách hàng</p>
        </div>
        {!showForm && (
          <Button onClick={handleAddNew} className="gap-2 h-11 px-6 shadow-lg shadow-primary/20 w-full sm:w-auto rounded-xl font-bold transition-all active:scale-95">
            <Plus className="w-5 h-5" /> Tạo Gói Mới
          </Button>
        )}
      </div>

      <div className={cn("grid gap-6 sm:gap-8", showForm ? "grid-cols-1 lg:grid-cols-2" : "grid-cols-1")}>
        {/* Form Card */}
        {showForm && (
          <Card className="bg-white border-slate-100 h-fit sticky top-4 shadow-xl rounded-3xl overflow-hidden animate-in slide-in-from-left duration-300">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 border-b border-slate-50 p-6">
              <div className="space-y-1 w-full">
                <CardTitle className="flex items-center justify-center sm:justify-start gap-2 text-primary font-bold text-lg">
                  <Package className="w-5 h-5" /> {form.id ? 'Chỉnh Sửa Gói' : 'Thêm Gói Cước Mới'}
                </CardTitle>
                <CardDescription className="text-center sm:text-left text-xs">Cấu hình thông số và giao diện cho khách hàng</CardDescription>
              </div>
              <Button variant="ghost" size="icon" onClick={handleCancel} className="rounded-full h-8 w-8 text-slate-400 hover:bg-slate-100">
                <X className="w-4 h-4" />
              </Button>
            </CardHeader>
            <CardContent className="space-y-6 p-6">
              <div className="space-y-2">
                <Label htmlFor="name" className="text-[10px] font-black uppercase text-slate-400 tracking-widest px-1">Tên Gói Cước (Hiển thị khách)</Label>
                <Input id="name" value={form.name} onChange={handleInputChange} placeholder="Ví dụ: Gói Cơ Bản - 1 Tháng" className="h-12 rounded-xl border-slate-200 focus:ring-primary shadow-sm" />
              </div>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="price" className="text-[10px] font-black uppercase text-slate-400 tracking-widest px-1">Giá Tiền (VNĐ)</Label>
                  <div className="relative">
                    <DollarSign className="absolute left-3.5 top-4 w-4 h-4 text-slate-400" />
                    <Input id="price" value={form.price} onChange={handleInputChange} className="pl-10 h-12 rounded-xl border-slate-200 shadow-sm" placeholder="10.000" />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="mikrotikProfile" className="text-[10px] font-black uppercase text-slate-400 tracking-widest px-1">MikroTik User Profile</Label>
                  <div className="relative">
                    <Tag className="absolute left-3.5 top-4 w-4 h-4 text-slate-400" />
                    <Input id="mikrotikProfile" value={form.mikrotikProfile} onChange={handleInputChange} className="pl-10 h-12 rounded-xl border-slate-200 shadow-sm" placeholder="Nhập đúng tên Profile trên Router" />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 sm:gap-4">
                <div className="space-y-2">
                  <Label htmlFor="duration" className="text-[10px] font-black uppercase text-slate-400 tracking-widest px-1">Thời hạn</Label>
                  <Input id="duration" value={form.duration} onChange={handleInputChange} className="h-12 rounded-xl border-slate-200 shadow-sm text-xs sm:text-sm text-center" placeholder="30 Ngày" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="speed" className="text-[10px] font-black uppercase text-slate-400 tracking-widest px-1">Tốc độ</Label>
                  <Input id="speed" value={form.speed} onChange={handleInputChange} className="h-12 rounded-xl border-slate-200 shadow-sm text-xs sm:text-sm text-center" placeholder="10 Mbps" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="devices" className="text-[10px] font-black uppercase text-slate-400 tracking-widest px-1">Thiết bị</Label>
                  <Input id="devices" value={form.devices} onChange={handleInputChange} className="h-12 rounded-xl border-slate-200 shadow-sm text-xs sm:text-sm text-center" placeholder="1 TB" />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="description" className="text-[10px] font-black uppercase text-slate-400 tracking-widest px-1">Mô tả ngắn</Label>
                <Textarea id="description" value={form.description} onChange={handleInputChange} className="min-h-[80px] rounded-xl border-slate-200 focus:ring-primary shadow-sm text-sm" placeholder="Gói cước tốc độ cao dành cho sinh viên..." />
              </div>

              <div className="space-y-3">
                <Label className="text-[10px] font-black uppercase text-slate-400 tracking-widest px-1 flex items-center gap-2">
                  <Palette className="w-3.5 h-3.5" /> Chọn màu sắc hiển thị
                </Label>
                <div className="flex flex-wrap gap-4 px-2">
                  {COLORS.map((c) => (
                    <button
                      key={c.value}
                      type="button"
                      onClick={() => setForm(f => ({ ...f, color: c.value }))}
                      className={cn(
                        "w-9 h-9 rounded-full transition-all flex items-center justify-center ring-offset-4",
                        c.class,
                        form.color === c.value ? "ring-2 ring-primary scale-110 shadow-lg shadow-black/10" : "opacity-80 hover:opacity-100 hover:scale-105"
                      )}
                      title={c.name}
                    >
                      {form.color === c.value && <Check className="w-5 h-5 text-white" />}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center space-x-2 pt-2 bg-slate-50 p-4 rounded-2xl border border-slate-100">
                <Switch id="popular" checked={form.popular} onCheckedChange={(val) => setForm(f => ({...f, popular: val}))} className="data-[state=checked]:bg-primary" />
                <Label htmlFor="popular" className="cursor-pointer font-bold text-slate-700 text-sm">Đánh dấu là gói BÁN CHẠY (Nổi bật)</Label>
              </div>
            </CardContent>
            <CardFooter className="flex flex-col sm:flex-row gap-3 border-t border-slate-50 p-6">
              <Button className="flex-1 h-14 gap-2 w-full shadow-xl shadow-primary/20 rounded-2xl font-black text-lg transition-all active:scale-95" onClick={handleSave} disabled={isSaving}>
                {isSaving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />} {isSaving ? "Đang lưu..." : "Lưu Thay Đổi"}
              </Button>
              <Button variant="outline" className="w-full sm:w-auto h-14 rounded-2xl px-8 font-bold border-slate-200 hover:bg-slate-50" onClick={handleCancel}>Hủy</Button>
            </CardFooter>
          </Card>
        )}

        {/* List Card */}
        <Card className={cn("bg-white border-slate-100 h-fit shadow-sm rounded-3xl overflow-hidden", !showForm && "max-w-5xl mx-auto")}>
          <CardHeader className="bg-slate-50/50 border-b border-slate-100 p-6">
            <CardTitle className="text-center sm:text-left text-lg font-bold text-slate-800">Danh Sách Gói Đang Hiển Thị</CardTitle>
            <CardDescription className="text-center sm:text-left text-xs">Các thay đổi tại đây sẽ cập nhật ngay lập tức lên trang chủ</CardDescription>
          </CardHeader>
          <CardContent className="p-4 sm:p-6">
            {isLoading ? (
              <div className="flex flex-col items-center justify-center p-20 gap-4">
                <Loader2 className="animate-spin text-primary w-10 h-10" />
                <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest">Đang tải dữ liệu...</p>
              </div>
            ) : plans.length === 0 ? (
              <div className="text-center py-20 text-muted-foreground border-2 border-dashed rounded-[2rem] bg-slate-50/50">
                <Package className="w-12 h-12 mx-auto mb-4 opacity-20" />
                <p className="font-bold text-slate-400">Chưa có gói cước nào được tạo.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {plans.map((p) => (
                  <div 
                    key={p.id} 
                    className={cn(
                      "flex flex-col p-5 rounded-[2rem] border transition-all group gap-4 relative",
                      getBorderColor(p.color || 'blue'),
                      getBgColor(p.color || 'blue')
                    )}
                  >
                    <div className="flex justify-between items-start">
                      <div className="flex-1 space-y-3">
                        <div className="flex items-center gap-2">
                          <h4 className={cn("font-black text-base sm:text-lg uppercase leading-tight", getTextColor(p.color || 'blue'))}>{p.name}</h4>
                          {p.popular && <Badge className="bg-primary text-white text-[9px] h-4 font-black shadow-sm">HOT</Badge>}
                        </div>
                        
                        <div className="grid grid-cols-2 gap-2">
                           <div className="flex items-center gap-2 bg-white/60 p-2 rounded-xl border border-white">
                              <Zap className={cn("w-3.5 h-3.5 shrink-0", getTextColor(p.color || 'blue'))} />
                              <span className="text-[10px] font-bold text-slate-600 truncate">{p.speed || 'Tốc độ cao'}</span>
                           </div>
                           <div className="flex items-center gap-2 bg-white/60 p-2 rounded-xl border border-white">
                              <Clock className={cn("w-3.5 h-3.5 shrink-0", getTextColor(p.color || 'blue'))} />
                              <span className="text-[10px] font-bold text-slate-600 truncate">{p.duration || 'N/A'}</span>
                           </div>
                        </div>

                        <div className="flex flex-wrap gap-2 pt-1">
                          <Badge variant="outline" className={cn("text-[10px] font-black border-none bg-white shadow-sm px-3", getTextColor(p.color || 'blue'))}>{p.price} VNĐ</Badge>
                          <Badge variant="outline" className="text-[10px] font-bold text-slate-400 border-none bg-white shadow-sm px-3">{p.devices || '1 TB'}</Badge>
                          <Badge variant="outline" className="text-[10px] font-mono text-slate-400 border-none bg-white shadow-sm px-3">Profile: {p.mikrotikProfile}</Badge>
                        </div>
                      </div>
                      
                      <div className="flex flex-col gap-1 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                        <Button variant="ghost" size="icon" onClick={() => handleEdit(p)} className="hover:bg-white hover:text-primary h-9 w-9 rounded-xl shadow-sm bg-white/40">
                          <Edit3 className="w-4 h-4" />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => handleDelete(p.id)} className="hover:bg-red-50 hover:text-red-500 h-9 w-9 rounded-xl shadow-sm bg-white/40">
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
          <CardFooter className="bg-slate-50/50 p-4 border-t border-slate-100 text-center">
             <p className="text-[10px] text-muted-foreground font-medium italic w-full">Thứ tự hiển thị: Gói mới nhất sẽ xuất hiện đầu danh sách.</p>
          </CardFooter>
        </Card>
      </div>
    </div>
  );
}
