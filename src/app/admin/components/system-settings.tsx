
"use client";

import { useState, useEffect } from 'react';
import { User, Settings, Globe, Megaphone, Save, Loader2, Key, Image as ImageIcon, Upload, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { useFirestore, useUser, errorEmitter, FirestorePermissionError } from '@/firebase';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { updateProfile } from 'firebase/auth';
import Image from 'next/image';

export default function SystemSettings() {
  const { toast } = useToast();
  const { db } = useFirestore();
  const { user } = useUser();
  
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isSavingSystem, setIsSavingSystem] = useState(false);

  // Profile State
  const [profileForm, setProfileForm] = useState({
    displayName: '',
    email: '',
  });

  // System Config State
  const [systemForm, setSystemForm] = useState({
    siteName: 'WiFiLink Hotspot',
    welcomeMessage: 'Chào mừng bạn đến với mạng Wi-Fi tốc độ cao của chúng tôi!',
    redirectUrl: 'https://google.com',
    heroImageUrl: '',
  });

  useEffect(() => {
    if (user) {
      setProfileForm({
        displayName: user.displayName || '',
        email: user.email || '',
      });
    }

    if (!db || !user) return;

    // Load System Config
    const systemRef = doc(db, 'admins', user.uid, 'settings', 'system');
    getDoc(systemRef).then(snap => {
      if (snap.exists()) {
        const data = snap.data();
        setSystemForm(prev => ({ ...prev, ...data }));
      }
    });
  }, [db, user]);

  const handleSaveProfile = async () => {
    if (!user) return;
    setIsSavingProfile(true);
    try {
      await updateProfile(user, { displayName: profileForm.displayName });
      
      // Update in Firestore as well for consistency
      if (db) {
        const adminRef = doc(db, 'admins', user.uid);
        await setDoc(adminRef, { 
          displayName: profileForm.displayName,
          updatedAt: serverTimestamp() 
        }, { merge: true });
      }
      
      toast({ title: "Thành công", description: "Đã cập nhật hồ sơ cá nhân." });
    } catch (error) {
      toast({ variant: "destructive", title: "Lỗi", description: "Không thể cập nhật hồ sơ." });
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleSaveSystem = async () => {
    if (!db || !user) return;
    setIsSavingSystem(true);
    
    const systemRef = doc(db, 'admins', user.uid, 'settings', 'system');
    const data = { ...systemForm, updatedAt: serverTimestamp() };
    
    setDoc(systemRef, data, { merge: true })
      .then(() => {
        toast({ title: "Thành công", description: "Đã cập nhật cấu hình hệ thống." });
      })
      .catch(async (serverError) => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: systemRef.path,
          operation: 'write',
          requestResourceData: data,
        }));
      })
      .finally(() => setIsSavingSystem(false));
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) { // 2MB limit
        toast({ variant: "destructive", title: "Ảnh quá lớn", description: "Vui lòng chọn ảnh dưới 2MB." });
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        setSystemForm(prev => ({ ...prev, heroImageUrl: reader.result as string }));
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500 pb-20">
      <div className="text-center sm:text-left">
        <h2 className="text-3xl font-bold font-headline">Cài Đặt Hệ Thống</h2>
        <p className="text-muted-foreground">Quản lý hồ sơ cá nhân và các thiết lập Hotspot chung</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Profile Settings */}
        <Card className="bg-white border-slate-100 h-fit shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center justify-center sm:justify-start gap-2 text-primary">
              <User className="w-5 h-5" /> Hồ Sơ Quản Trị
            </CardTitle>
            <CardDescription className="text-center sm:text-left">Thông tin hiển thị trên bảng điều khiển</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="displayName">Tên hiển thị</Label>
              <Input 
                id="displayName" 
                value={profileForm.displayName} 
                onChange={(e) => setProfileForm({...profileForm, displayName: e.target.value})}
                className="bg-white border-slate-200" 
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Email (Chỉ đọc)</Label>
              <Input 
                id="email" 
                value={profileForm.email} 
                disabled
                className="bg-slate-50 border-slate-200 opacity-50" 
              />
            </div>
          </CardContent>
          <CardFooter>
            <Button className="w-full gap-2 shadow-sm" onClick={handleSaveProfile} disabled={isSavingProfile}>
              {isSavingProfile ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Lưu Hồ Sơ
            </Button>
          </CardFooter>
        </Card>

        {/* Global Hotspot Settings */}
        <Card className="bg-white border-slate-100 h-fit shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center justify-center sm:justify-start gap-2 text-primary">
              <Settings className="w-5 h-5" /> Cấu Hình Hotspot Chung
            </CardTitle>
            <CardDescription className="text-center sm:text-left">Các thiết lập áp dụng cho toàn bộ các địa điểm</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Ảnh nền chính (Hero Image)</Label>
              <div className="flex flex-col items-center gap-4 p-4 border-2 border-dashed rounded-2xl bg-slate-50/50 hover:bg-slate-50 transition-colors">
                {systemForm.heroImageUrl ? (
                  <div className="relative w-full aspect-video rounded-xl overflow-hidden shadow-md">
                    <Image src={systemForm.heroImageUrl} alt="Hero Preview" fill className="object-cover" />
                    <Button 
                      variant="destructive" 
                      size="icon" 
                      className="absolute top-2 right-2 h-8 w-8 rounded-full"
                      onClick={() => setSystemForm({...systemForm, heroImageUrl: ''})}
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-6 text-muted-foreground">
                    <ImageIcon className="w-12 h-12 mb-2 opacity-20" />
                    <p className="text-xs text-center">Tải ảnh đại diện cho phần giới thiệu tại trang chủ</p>
                  </div>
                )}
                <div className="w-full">
                  <Label htmlFor="hero-upload" className="cursor-pointer">
                    <div className="flex items-center justify-center gap-2 w-full py-2 bg-white border rounded-lg text-sm font-medium hover:bg-slate-50">
                      <Upload className="w-4 h-4" /> Chọn ảnh từ máy tính
                    </div>
                  </Label>
                  <input id="hero-upload" type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="siteName">Tên Thương Hiệu (Site Name)</Label>
              <div className="relative">
                <Globe className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                <Input 
                  id="siteName" 
                  value={systemForm.siteName} 
                  onChange={(e) => setSystemForm({...systemForm, siteName: e.target.value})}
                  className="pl-10 bg-white border-slate-200" 
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="welcomeMessage">Lời chào khách hàng</Label>
              <div className="relative">
                <Megaphone className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                <Input 
                  id="welcomeMessage" 
                  value={systemForm.welcomeMessage} 
                  onChange={(e) => setSystemForm({...systemForm, welcomeMessage: e.target.value})}
                  className="pl-10 bg-white border-slate-200" 
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="redirectUrl">Trang chuyển hướng sau khi đăng nhập</Label>
              <div className="relative">
                <Globe className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                <Input 
                  id="redirectUrl" 
                  value={systemForm.redirectUrl} 
                  onChange={(e) => setSystemForm({...systemForm, redirectUrl: e.target.value})}
                  className="pl-10 bg-white border-slate-200" 
                  placeholder="https://google.com"
                />
              </div>
            </div>
          </CardContent>
          <CardFooter>
            <Button className="w-full gap-2 shadow-sm" onClick={handleSaveSystem} disabled={isSavingSystem}>
              {isSavingSystem ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Lưu Cấu Hình Hệ Thống
            </Button>
          </CardFooter>
        </Card>
      </div>
    </div>
  );
}
