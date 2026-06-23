
import Link from 'next/link';
import Image from 'next/image';
import { Wifi, ShieldCheck, Zap, Globe, ArrowRight, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { PlaceHolderImages } from '@/app/lib/placeholder-images';

const PLANS = [
  {
    id: 'plan-daily',
    name: 'Daily Pass',
    price: '10.000',
    duration: '24 Hours',
    speed: 'Up to 20 Mbps',
    devices: '1 Device',
    description: 'Perfect for visitors needing a quick connection.',
    popular: false,
  },
  {
    id: 'plan-weekly',
    name: 'Weekly Elite',
    price: '50.000',
    duration: '7 Days',
    speed: 'Up to 50 Mbps',
    devices: '2 Devices',
    description: 'Best for business travelers or short stays.',
    popular: true,
  },
  {
    id: 'plan-monthly',
    name: 'Monthly Pro',
    price: '180.000',
    duration: '30 Days',
    speed: 'Up to 100 Mbps',
    devices: '5 Devices',
    description: 'The ultimate plan for residents and heavy users.',
    popular: false,
  },
];

export default function LandingPage() {
  const heroImage = PlaceHolderImages.find(img => img.id === 'hero-wifi');

  return (
    <div className="flex flex-col min-h-screen">
      {/* Header */}
      <header className="fixed top-0 w-full z-50 bg-background/80 backdrop-blur-md border-b border-white/5">
        <div className="container mx-auto px-4 h-20 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-primary/20 rounded-xl">
              <Wifi className="w-6 h-6 text-primary" />
            </div>
            <span className="text-xl font-bold tracking-tight font-headline">WiFiLink <span className="text-accent">Manager</span></span>
          </div>
          <nav className="hidden md:flex items-center gap-8 text-sm font-medium">
            <Link href="#plans" className="hover:text-primary transition-colors">Plans</Link>
            <Link href="#how-it-works" className="hover:text-primary transition-colors">How it works</Link>
            <Link href="#support" className="hover:text-primary transition-colors">Support</Link>
          </nav>
          <div className="flex items-center gap-4">
            <Button variant="ghost" asChild>
              <Link href="/admin/login">Admin Access</Link>
            </Button>
            <Button variant="default" className="hidden sm:flex" asChild>
              <Link href="#plans">Get Connected</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-grow pt-20">
        {/* Hero Section */}
        <section className="relative overflow-hidden py-20 lg:py-32">
          <div className="container mx-auto px-4 relative z-10">
            <div className="max-w-3xl">
              <Badge variant="outline" className="mb-4 py-1 px-4 border-primary/30 text-primary bg-primary/5">
                Next-Gen Connectivity
              </Badge>
              <h1 className="text-5xl lg:text-7xl font-bold mb-6 leading-tight font-headline">
                High Speed Hotspot <br />
                <span className="text-primary">Anywhere You Go</span>
              </h1>
              <p className="text-xl text-muted-foreground mb-10 max-w-2xl">
                Experience seamless, secure, and blazing-fast internet access. 
                Choose a plan, pay instantly via VietQR, and get online in seconds.
              </p>
              <div className="flex flex-col sm:flex-row gap-4">
                <Button size="lg" className="h-14 px-8 text-lg font-semibold" asChild>
                  <Link href="#plans">Browse Plans <ArrowRight className="ml-2 w-5 h-5" /></Link>
                </Button>
                <div className="flex items-center gap-4 text-sm text-muted-foreground bg-white/5 p-4 rounded-xl">
                  <ShieldCheck className="w-5 h-5 text-accent" />
                  <span>Verified Secure Hotspot</span>
                </div>
              </div>
            </div>
          </div>
          
          <div className="absolute top-0 right-0 w-1/2 h-full opacity-20 pointer-events-none hidden lg:block">
            <div className="absolute inset-0 bg-gradient-to-l from-background to-transparent z-10" />
            {heroImage && (
              <Image 
                src={heroImage.imageUrl} 
                alt={heroImage.description} 
                fill 
                className="object-cover"
                data-ai-hint={heroImage.imageHint}
              />
            )}
          </div>
        </section>

        {/* Plans Section */}
        <section id="plans" className="py-24 bg-black/20">
          <div className="container mx-auto px-4">
            <div className="text-center mb-16">
              <h2 className="text-3xl lg:text-4xl font-bold mb-4 font-headline">Choose Your Internet Plan</h2>
              <p className="text-muted-foreground max-w-xl mx-auto">
                Simple, transparent pricing for every need. No hidden fees, just pure speed.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {PLANS.map((plan) => (
                <Card key={plan.id} className={`relative flex flex-col border-white/5 bg-card/50 transition-all hover:translate-y-[-8px] hover:border-primary/20 ${plan.popular ? 'ring-2 ring-primary border-primary/40' : ''}`}>
                  {plan.popular && (
                    <div className="absolute -top-4 left-1/2 -translate-x-1/2">
                      <Badge className="bg-primary text-primary-foreground font-bold py-1 px-4">MOST POPULAR</Badge>
                    </div>
                  )}
                  <CardHeader>
                    <CardTitle className="text-2xl font-bold font-headline">{plan.name}</CardTitle>
                    <CardDescription>{plan.description}</CardDescription>
                  </CardHeader>
                  <CardContent className="flex-grow">
                    <div className="mb-6 flex items-baseline gap-1">
                      <span className="text-4xl font-bold text-white">{plan.price}</span>
                      <span className="text-muted-foreground text-sm">VNĐ</span>
                    </div>
                    <ul className="space-y-4">
                      {[
                        { icon: Zap, text: plan.speed },
                        { icon: Globe, text: plan.duration },
                        { icon: ShieldCheck, text: plan.devices },
                      ].map((item, idx) => (
                        <li key={idx} className="flex items-center gap-3 text-sm text-muted-foreground">
                          <item.icon className="w-4 h-4 text-primary" />
                          <span>{item.text}</span>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                  <CardFooter>
                    <Button variant={plan.popular ? 'default' : 'outline'} className="w-full h-12 font-semibold" asChild>
                      <Link href={`/plans/signup?planId=${plan.id}`}>Get Started</Link>
                    </Button>
                  </CardFooter>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" className="py-24">
          <div className="container mx-auto px-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-20 items-center">
              <div>
                <h2 className="text-3xl lg:text-4xl font-bold mb-8 font-headline">Get Online in 3 Simple Steps</h2>
                <div className="space-y-8">
                  {[
                    { title: 'Select Your Plan', desc: 'Browse our range of high-speed plans designed for your needs.' },
                    { title: 'Instant VietQR Payment', desc: 'Scan the unique QR code with your mobile banking app for instant verification.' },
                    { title: 'Instant Activation', desc: 'Your hotspot account is created automatically. Simply log in and enjoy!' },
                  ].map((step, idx) => (
                    <div key={idx} className="flex gap-6">
                      <div className="flex-shrink-0 w-12 h-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center font-bold text-primary">
                        {idx + 1}
                      </div>
                      <div>
                        <h3 className="text-xl font-bold mb-2 font-headline">{step.title}</h3>
                        <p className="text-muted-foreground">{step.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="relative aspect-video rounded-3xl overflow-hidden border border-white/5 shadow-2xl shadow-primary/10">
                <Image 
                  src="https://picsum.photos/seed/setup/800/600" 
                  alt="How it works" 
                  fill 
                  className="object-cover"
                  data-ai-hint="network setup"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-background/80 to-transparent flex items-end p-8">
                  <div className="bg-background/80 backdrop-blur-md p-4 rounded-2xl border border-white/5">
                    <div className="flex items-center gap-3 mb-2">
                      <CheckCircle2 className="w-5 h-5 text-accent" />
                      <span className="font-semibold">Automated Provisioning</span>
                    </div>
                    <p className="text-xs text-muted-foreground">Real-time MikroTik API integration ensures instant access after payment.</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-black/40 border-t border-white/5 py-12">
        <div className="container mx-auto px-4">
          <div className="flex flex-col md:flex-row justify-between items-center gap-8">
            <div className="flex items-center gap-2">
              <Wifi className="w-6 h-6 text-primary" />
              <span className="text-xl font-bold tracking-tight font-headline">WiFiLink <span className="text-accent">Manager</span></span>
            </div>
            <div className="text-sm text-muted-foreground">
              © {new Date().getFullYear()} WiFiLink Manager. Powered by MikroTik RouterOS.
            </div>
            <div className="flex gap-6">
              <Link href="#" className="text-muted-foreground hover:text-white transition-colors">Privacy</Link>
              <Link href="#" className="text-muted-foreground hover:text-white transition-colors">Terms</Link>
              <Link href="#" className="text-muted-foreground hover:text-white transition-colors">Contact</Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
