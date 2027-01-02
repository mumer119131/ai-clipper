"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { ChevronDown, FolderOpen, Plus, Settings, SlidersHorizontal, ShieldCheck, ChartNoAxesCombined, MoreHorizontal, Upload, ArrowUpRight, Loader2, ChartColumnIncreasing, ChartBar, Globe2, Ruler, Trophy, ArrowUpDown, Swords, Layers3 } from "lucide-react";
import { switchCreatorChannel } from "@/app/channel-actions";
import { cn } from "@/lib/utils";
import { Brand } from "./brand";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "./ui/dialog";

const navItems = [
  { href: "/", label: "Create clips", icon: Plus, group: "Workspace" },
  { href: "/library", label: "Library", icon: FolderOpen, group: "Workspace" },
  { href: "/review", label: "Quality review", icon: ShieldCheck, group: "Workspace" },
  { href: "/performance", label: "Results", icon: ChartNoAxesCombined, group: "Workspace" },
  { href: "/stats", label: "Stats shorts", icon: ChartColumnIncreasing, group: "Studio" },
  { href: "/stats-over-time", label: "Stats over time", icon: ChartBar, group: "Studio" },
  { href: "/higher-lower", label: "Higher or Lower", icon: ArrowUpDown, group: "Studio" },
  { href: "/true-scale", label: "True Scale", icon: Ruler, group: "Studio" },
  { href: "/elimination", label: "Elimination Battle", icon: Trophy, group: "Studio" },
  { href: "/conflict-map", label: "Conflict Map", icon: Globe2, group: "Studio" },
  { href: "/battles", label: "Head-to-head", icon: Swords, group: "Studio" },
  { href: "/reuploader", label: "Reuploader", icon: Upload, group: "Studio" },
  { href: "/presets", label: "Presets", icon: SlidersHorizontal, group: "Studio" },
  { href: "/settings", label: "Settings", icon: Settings, group: "Studio" },
];

type Channel = { id: string; name: string };

function ChannelSwitcher({ channels, active, mobile }: { channels: Channel[]; active: Channel; mobile?: boolean }) {
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const id = useId();
  return <div className="min-w-0">
    <label htmlFor={id} className={mobile ? "sr-only" : "mb-2.5 block text-[10px] font-semibold uppercase tracking-[0.15em] text-muted-foreground"}>Creator channel</label>
    <div className="relative">
      <span className="pointer-events-none absolute left-2.5 top-2.5 flex size-7 items-center justify-center rounded-lg border border-border bg-secondary text-xs font-semibold text-primary" aria-hidden>{Array.from(active.name.trim())[0]?.toUpperCase()}</span>
      <select id={id} value={active.id} disabled={pending} className="h-12 w-full min-w-0 cursor-pointer appearance-none truncate rounded-xl border border-border bg-card pr-9 pl-12 text-xs font-semibold text-foreground transition-colors hover:border-input focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
        onChange={(event) => { const selected = event.target.value; startTransition(() => switchCreatorChannel(selected, pathname)); }}>
        {channels.map((channel) => <option key={channel.id} value={channel.id}>{channel.name}</option>)}
      </select>
      {pending ? <Loader2 className="pointer-events-none absolute right-3 top-4 size-4 animate-spin text-primary" aria-hidden /> : <ChevronDown className="pointer-events-none absolute right-3 top-4 size-4 text-muted-foreground" aria-hidden />}
    </div>
  </div>;
}

export function AppSidebar({ channels, active }: { channels: Channel[]; active: Channel }) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const isActive = (href: string) => pathname === href || (href === "/library" && pathname.startsWith("/videos/"));
  return <>
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-sidebar-border bg-sidebar md:flex">
      <div className="px-6 pt-8 pb-8"><Brand /></div>
      <div className="px-5"><ChannelSwitcher channels={channels} active={active} /></div>
      <nav aria-label="Main navigation" className="mt-8 flex-1 space-y-7 overflow-y-auto px-3">
        {["Workspace", "Studio"].map((group) => <div key={group}>
          <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.17em] text-muted-foreground">{group}</p>
          <div className="space-y-1">{navItems.filter(item => item.group === group).map(({ href, label, icon: Icon }) => <Link key={href} href={href} aria-current={isActive(href) ? "page" : undefined}
            className={cn("sidebar-link", isActive(href) && "sidebar-link-active")}><Icon className="size-[18px] shrink-0" aria-hidden /><span>{label}</span>{isActive(href) && <span className="ml-auto size-1.5 rounded-full bg-primary" aria-hidden />}</Link>)}</div>
        </div>)}
      </nav>
      <div className="m-4 rounded-xl border border-border bg-card p-4">
        <Layers3 className="mb-3 size-5 text-primary" aria-hidden />
        <p className="text-xs font-semibold">A consistent look, every clip.</p>
        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">Save your captions, voice, and layout in a preset.</p>
        <Link href="/presets" className="mt-2 inline-flex min-h-11 items-center gap-2 text-xs font-semibold text-primary hover:underline">Explore presets <ArrowUpRight className="size-3.5" aria-hidden /></Link>
      </div>
      <div className="flex items-center justify-between border-t border-border px-6 py-4 text-[10px] text-muted-foreground"><span>AI CLIPPER STUDIO</span><span>Made for creators</span></div>
    </aside>

    <header className="fixed inset-x-0 top-0 z-30 grid h-16 grid-cols-[auto_minmax(0,1fr)] items-center gap-4 border-b border-border bg-sidebar px-4 md:hidden"><Brand compact /><ChannelSwitcher channels={channels} active={active} mobile /></header>
    <nav aria-label="Mobile navigation" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 gap-1 border-t border-border bg-sidebar px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:hidden">
      {navItems.filter(item => item.group === "Workspace").map(({ href, label, icon: Icon }) => <Link key={href} href={href} aria-current={isActive(href) ? "page" : undefined} className={cn("mobile-nav-link", isActive(href) && "bg-primary/10 text-primary")}><Icon className="size-[19px]" aria-hidden /><span>{label === "Quality review" ? "Review" : label === "Create clips" ? "Create" : label}</span></Link>)}
      <button type="button" aria-label="More navigation options" aria-expanded={moreOpen} onClick={() => setMoreOpen(true)} className={cn("mobile-nav-link", ["/presets", "/settings", "/reuploader", "/stats", "/stats-over-time", "/battles", "/higher-lower", "/conflict-map", "/elimination", "/true-scale"].includes(pathname) && "bg-primary/10 text-primary")}><MoreHorizontal className="size-[19px]" aria-hidden />More</button>
    </nav>
    <Dialog open={moreOpen} onOpenChange={setMoreOpen}><DialogContent className="sm:max-w-sm"><DialogHeader><DialogTitle>Your studio</DialogTitle><DialogDescription>Manage your presets, channels, and publishing accounts.</DialogDescription></DialogHeader><nav aria-label="Studio navigation" className="space-y-1">{navItems.filter(item => item.group === "Studio").map(({ href, label, icon: Icon }) => <Link key={href} href={href} onClick={() => setMoreOpen(false)} className="sidebar-link"><Icon className="size-5" aria-hidden />{label}<ArrowUpRight className="ml-auto size-4" aria-hidden /></Link>)}<Link href="/settings#channel-profile" onClick={() => setMoreOpen(false)} className="sidebar-link"><Layers3 className="size-5" aria-hidden />Manage channels</Link></nav></DialogContent></Dialog>
  </>;
}
