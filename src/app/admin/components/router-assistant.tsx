
"use client";

import { useState } from 'react';
import { MessageSquareCode, Send, Copy, Sparkles, Terminal, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { generateRouterOSCommands } from '@/ai/flows/generate-routeros-commands';
import { useToast } from '@/hooks/use-toast';

export default function RouterAssistant() {
  const { toast } = useToast();
  const [prompt, setPrompt] = useState('');
  const [result, setResult] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleGenerate = async () => {
    if (!prompt.trim()) return;
    
    setIsLoading(true);
    try {
      const { commands } = await generateRouterOSCommands({ description: prompt });
      setResult(commands);
    } catch (error) {
      toast({
        title: "Generation Error",
        description: "Failed to generate commands. Please try again.",
        variant: "destructive"
      });
    } finally {
      setIsLoading(false);
    }
  };

  const copyToClipboard = () => {
    navigator.clipboard.writeText(result);
    toast({
      title: "Copied!",
      description: "Commands copied to clipboard.",
    });
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500">
      <div className="flex justify-between items-end">
        <div>
          <h2 className="text-3xl font-bold font-headline flex items-center gap-3">
            <Sparkles className="w-8 h-8 text-accent fill-accent/20" /> AI RouterOS Assistant
          </h2>
          <p className="text-muted-foreground">Generate expert MikroTik commands using natural language</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="space-y-6">
          <Card className="bg-card/40 border-white/5">
            <CardHeader>
              <CardTitle className="text-lg">What do you want to configure?</CardTitle>
              <CardDescription>Describe your network goal in plain English or Vietnamese</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Textarea 
                placeholder="Example: Create a new bridge named 'LAN-BRIDGE' and add ports ether2 to ether5 to it..." 
                className="min-h-[200px] bg-white/5 border-white/10 text-white placeholder:text-muted-foreground focus:ring-accent"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
              />
              <Button 
                className="w-full h-12 gap-2 bg-accent text-accent-foreground hover:bg-accent/90" 
                onClick={handleGenerate}
                disabled={isLoading || !prompt.trim()}
              >
                {isLoading ? (
                  <>Processing AI Intelligence...</>
                ) : (
                  <>
                    <Send className="w-4 h-4" /> Generate Commands
                  </>
                )}
              </Button>
            </CardContent>
          </Card>

          <Card className="bg-white/5 border-dashed border-white/10">
            <CardContent className="p-6">
              <h4 className="text-sm font-bold mb-3 flex items-center gap-2">
                <ChevronRight className="w-4 h-4 text-accent" /> Try these prompts:
              </h4>
              <ul className="space-y-2 text-sm text-muted-foreground">
                <li className="p-2 hover:bg-white/5 rounded-lg cursor-pointer transition-colors border border-transparent hover:border-white/10" onClick={() => setPrompt("Limit user 'john' to 10M/10M speed")}>
                  • Limit user 'john' to 10M/10M speed
                </li>
                <li className="p-2 hover:bg-white/5 rounded-lg cursor-pointer transition-colors border border-transparent hover:border-white/10" onClick={() => setPrompt("Setup a basic firewall to block ping requests from WAN")}>
                  • Setup a basic firewall to block ping requests from WAN
                </li>
                <li className="p-2 hover:bg-white/5 rounded-lg cursor-pointer transition-colors border border-transparent hover:border-white/10" onClick={() => setPrompt("Create a VLAN 10 on interface sfp-sfpplus1 with name 'VLAN-STAFF'")}>
                  • Create a VLAN 10 on interface sfp-sfpplus1 with name 'VLAN-STAFF'
                </li>
              </ul>
            </CardContent>
          </Card>
        </div>

        <Card className="bg-[#0f1115] border-white/10 flex flex-col">
          <CardHeader className="border-b border-white/5 bg-black/40">
            <div className="flex justify-between items-center">
              <div className="flex items-center gap-2">
                <Terminal className="w-4 h-4 text-muted-foreground" />
                <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Generated RouterOS Output</span>
              </div>
              {result && (
                <Button variant="ghost" size="sm" className="h-8 gap-2" onClick={copyToClipboard}>
                  <Copy className="w-3.5 h-3.5" /> Copy Code
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="flex-1 p-0 flex flex-col">
            {result ? (
              <pre className="p-6 overflow-auto text-sm text-primary font-code leading-relaxed h-full">
                <code>{result}</code>
              </pre>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-10 opacity-30">
                <MessageSquareCode className="w-16 h-16 mb-4" />
                <p className="text-sm font-code">Waiting for AI generation...</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
