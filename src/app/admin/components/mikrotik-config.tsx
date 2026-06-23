
"use client";

import { useState } from 'react';
import { Cpu, Server, Shield, Key, Landmark, User, CreditCard, Save, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';

export default function MikroTikConfig() {
  const [isSaving, setIsSaving] = useState(false);

  const handleSave = () => {
    setIsSaving(true);
    setTimeout(() => setIsSaving(false), 1500);
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500">
      <div>
        <h2 className="text-3xl font-bold font-headline">Connection Settings</h2>
        <p className="text-muted-foreground">Securely manage your MikroTik API and payment credentials</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* MikroTik API Settings */}
        <Card className="bg-card/40 border-white/5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Cpu className="w-5 h-5 text-primary" /> MikroTik RouterOS API
            </CardTitle>
            <CardDescription>Configure the connection to your router</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="host">Host / IP Address</Label>
                <div className="relative">
                  <Server className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                  <Input id="host" defaultValue="192.168.88.1" className="pl-10" />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="port">API Port</Label>
                <Input id="port" defaultValue="8728" />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="api_user">API Username</Label>
              <div className="relative">
                <Shield className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                <Input id="api_user" defaultValue="admin" className="pl-10" />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="api_pass">API Password</Label>
              <div className="relative">
                <Key className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                <Input id="api_pass" type="password" defaultValue="••••••••" className="pl-10" />
              </div>
            </div>
            <div className="flex items-center justify-between pt-4">
              <div className="space-y-0.5">
                <Label>Use SSL (API-SSL)</Label>
                <p className="text-xs text-muted-foreground">Enable encrypted connection (Port 8729)</p>
              </div>
              <Switch />
            </div>
          </CardContent>
          <CardFooter className="border-t border-white/5 pt-6">
            <Button variant="outline" className="w-full gap-2">
              <RefreshCw className="w-4 h-4" /> Test Connection
            </Button>
          </CardFooter>
        </Card>

        {/* Banking Settings */}
        <Card className="bg-card/40 border-white/5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Landmark className="w-5 h-5 text-accent" /> Payment Configuration
            </CardTitle>
            <CardDescription>Settings for generating VietQR codes</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="bank">Beneficiary Bank</Label>
              <div className="relative">
                <Landmark className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                <Input id="bank" defaultValue="Vietcombank (VCB)" className="pl-10" />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="account_no">Account Number</Label>
              <div className="relative">
                <CreditCard className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                <Input id="account_no" defaultValue="123456789" className="pl-10" />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="account_name">Account Holder Name</Label>
              <div className="relative">
                <User className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                <Input id="account_name" defaultValue="WIFILINK MANAGER" className="pl-10" />
              </div>
            </div>
            <div className="space-y-2 pt-2">
              <Label>Auto-Activation Webhook</Label>
              <div className="p-3 bg-white/5 rounded-lg border border-dashed border-white/10">
                <p className="text-[10px] text-muted-foreground break-all">
                  https://api.wifilink.net/webhook/payment/verify?token=pk_live_51...
                </p>
              </div>
            </div>
          </CardContent>
          <CardFooter className="border-t border-white/5 pt-6">
            <Button className="w-full gap-2" onClick={handleSave} disabled={isSaving}>
              <Save className="w-4 h-4" /> {isSaving ? "Saving..." : "Save Configuration"}
            </Button>
          </CardFooter>
        </Card>
      </div>

      <Card className="bg-primary/5 border-primary/20">
        <CardContent className="p-6">
          <div className="flex items-start gap-4">
            <div className="p-3 bg-primary/20 rounded-2xl">
              <Shield className="w-6 h-6 text-primary" />
            </div>
            <div>
              <h4 className="font-bold mb-1">Security Recommendation</h4>
              <p className="text-sm text-muted-foreground">
                We recommend using a dedicated API user on your MikroTik device with limited permissions (hotspot, read, write) 
                instead of the main 'admin' account for enhanced security.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
