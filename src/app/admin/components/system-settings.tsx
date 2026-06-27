
"use client";

import { useState, useEffect } from 'react';
import { User, Settings, Globe, Megaphone, Save, Loader2, Type, Phone, MessageCircle, Facebook } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { useFirestore, useUser, errorEmitter, FirestorePermissionError } from '@/firebase';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { updateProfile } from 'firebase/auth';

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
    heroHeadline: 'Kết Nối Tốc Độ Cao Chỉ Với Một Lần Quét',
    welcomeMessage: 'Chào mừng bạn đến với mạng Wi-Fi tốc độ cao của chúng tôi!',
    redirectUrl: 'https://google.com',
    contactPhone: '',
    zaloPhone: '',
    facebookUrl: '',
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
        setSystemForm({
          siteName: data.siteName || 'WiFiLink Hotspot',
          heroHeadline: data.heroHeadline || 'Kết Nối Tốc Độ Cao Chỉ Với Một Lần Quét',
          welcomeMessage: data.welcomeMessage || 'Chào mừng bạn đến với mạng Wi-Fi tốc độ cao của chúng tôi!',
          redirectUrl: data.redirectUrl || 'https://google.com',
          contactPhone: data.contactPhone || '',
          zaloPhone: data.zaloPhone || '',
          facebookUrl: data.facebookUrl || '',
        });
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

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-20">
      <div className="text-center sm:text-left">
        <h2 className="text-3xl font-bold font-headline">Cài Đặt Hệ Thống</h2>
        <p className="text-muted-foreground">Quản lý hồ sơ cá nhân và các thiết lập Hotspot chung</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Profile Settings */}
        <Card className="bg-white border-slate-100 h-fit shadow-sm rounded-2xl">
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
                className="bg-white border-slate-200 rounded-xl" 
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Email (Chỉ đọc)</Label>
              <Input 
                id="email" 
                value={profileForm.email} 
                disabled
                className="bg-slate-50 border-slate-200 opacity-50 rounded-xl" 
              />
            </div>
          </CardContent>
          <CardFooter>
            <Button className="w-full h-11 rounded-xl gap-2 font-bold" onClick={handleSaveProfile} disabled={isSavingProfile}>
              {isSavingProfile ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Lưu Hồ Sơ
            </Button>
          </CardFooter>
        </Card>

        {/* Global Hotspot Settings */}
        <Card className="bg-white border-slate-100 h-fit shadow-sm rounded-2xl">
          <CardHeader>
            <CardTitle className="flex items-center justify-center sm:justify-start gap-2 text-primary">
              <Settings className="w-5 h-5" /> Thông Tin Thương Hiệu & Liên Hệ
            </CardTitle>
            <CardDescription className="text-center sm:text-left">Dùng để hiển thị tại trang chủ khách hàng</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="siteName" className="text-[10px] font-black uppercase text-slate-400 tracking-widest px-1">Tên Thương Hiệu (Site Name)</Label>
                <div className="relative">
                  <Globe className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                  <Input 
                    id="siteName" 
                    value={systemForm.siteName} 
                    onChange={(e) => setSystemForm({...systemForm, siteName: e.target.value})}
                    className="pl-10 h-11 rounded-xl border-slate-200" 
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="heroHeadline" className="text-[10px] font-black uppercase text-slate-400 tracking-widest px-1">Tiêu đề biểu ngữ chính (Trang chủ)</Label>
                <div className="relative">
                  <Type className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                  <Input 
                    id="heroHeadline" 
                    value={systemForm.heroHeadline} 
                    onChange={(e) => setSystemForm({...systemForm, heroHeadline: e.target.value})}
                    className="pl-10 h-11 rounded-xl border-slate-200" 
                    placeholder="Kết Nối Tốc Độ Cao Chỉ Với Một Lần Quét"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="welcomeMessage" className="text-[10px] font-black uppercase text-slate-400 tracking-widest px-1">Thông điệp giới thiệu</Label>
                <div className="relative">
                  <Megaphone className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                  <Input 
                    id="welcomeMessage" 
                    value={systemForm.welcomeMessage} 
                    onChange={(e) => setSystemForm({...systemForm, welcomeMessage: e.target.value})}
                    className="pl-10 h-11 rounded-xl border-slate-200" 
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="redirectUrl" className="text-[10px] font-black uppercase text-slate-400 tracking-widest px-1">Trang chuyển hướng sau Login</Label>
                <div className="relative">
                  <Globe className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                  <Input 
                    id="redirectUrl" 
                    value={systemForm.redirectUrl} 
                    onChange={(e) => setSystemForm({...systemForm, redirectUrl: e.target.value})}
                    className="pl-10 h-11 rounded-xl border-slate-200" 
                    placeholder="https://google.com"
                  />
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 space-y-4">
              <h4 className="text-[10px] font-black uppercase text-primary tracking-widest px-1">Thông tin liên kết Footer</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="contactPhone" className="text-[10px] font-bold text-slate-500">Số điện thoại liên hệ</Label>
                  <div className="relative">
                    <Phone className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                    <Input 
                      id="contactPhone" 
                      value={systemForm.contactPhone} 
                      onChange={(e) => setSystemForm({...systemForm, contactPhone: e.target.value})}
                      className="pl-10 h-10 rounded-xl" 
                      placeholder="0987654321"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="zaloPhone" className="text-[10px] font-bold text-slate-500">Số Zalo</Label>
                  <div className="relative">
                    <MessageCircle className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                    <Input 
                      id="zaloPhone" 
                      value={systemForm.zaloPhone} 
                      onChange={(e) => setSystemForm({...systemForm, zaloPhone: e.target.value})}
                      className="pl-10 h-10 rounded-xl" 
                      placeholder="0373187286"
                    />
                  </div>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="facebookUrl" className="text-[10px] font-bold text-slate-500">Link Facebook</Label>
                <div className="relative">
                  <Facebook className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                  <Input 
                    id="facebookUrl" 
                    value={systemForm.facebookUrl} 
                    onChange={(e) => setSystemForm({...systemForm, facebookUrl: e.target.value})}
                    className="pl-10 h-10 rounded-xl" 
                    placeholder="https://facebook.com/yourpage"
                  />
                </div>
              </div>
            </div>
          </CardContent>
          <CardFooter>
            <Button className="w-full h-12 rounded-xl gap-2 font-bold shadow-lg shadow-primary/20" onClick={handleSaveSystem} disabled={isSavingSystem}>
              {isSavingSystem ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Lưu Cấu Hình Hệ Thống
            </Button>
          </CardFooter>
        </Card>
      </div>
    </div>
  );
}
