"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId, useTransition } from "react";
import { ChevronDown, Clapperboard, FolderOpen, Plus, Settings, SlidersHorizontal, ShieldCheck, ChartNoAxesCombined } from "lucide-react";
import { switchCreatorChannel } from "@/app/channel-actions";
import { cn } from "@/lib/utils";

const navItems = [
  { href: "/", label: "Create clips", icon: Plus },
  { href: "/library", label: "Library", icon: FolderOpen },
  { href: "/presets", label: "Presets", icon: SlidersHorizontal },
  { href: "/review", label: "Quality review", icon: ShieldCheck },
  { href: "/performance", label: "Results", icon: ChartNoAxesCombined },
  { href: "/settings", label: "Settings", icon: Settings },
];

function NavLinks({ mobile = false }: { mobile?: boolean }) {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Main navigation"
      className={mobile ? "grid grid-cols-5 gap-1 px-2 py-1.5" : "flex flex-col gap-1.5 px-4"}
    >
      {navItems.filter((item) => !mobile || item.href !== "/presets").map(({ href, label, icon: Icon }) => {
        const exact = pathname === href;
        const active = exact || (href === "/library" && pathname.startsWith("/videos/"));
        return (
          <Link
            key={href}
            href={href}
            aria-current={exact ? "page" : active ? "location" : undefined}
            className={cn(
              "flex items-center rounded-xl font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
              mobile ? "min-h-12 flex-col justify-center gap-1 px-1 text-xs" : "h-11 gap-3 px-3 text-sm",
              active
                ? "bg-sidebar-accent text-sidebar-accent-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon className="size-[18px] shrink-0" aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

function Brand() {
  return (
    <Link
      href="/"
      className="flex w-fit items-center gap-2.5 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-primary text-primary-foreground">
        <Clapperboard className="size-[19px]" aria-hidden />
      </span>
      <span className="text-base font-semibold tracking-tight">AI Clipper</span>
    </Link>
  );
}

type Channel = { id: string; name: string };

function ChannelSwitcher({ channels, active, mobile }: { channels: Channel[]; active: Channel; mobile?: boolean }) {
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const id = useId();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className={mobile ? "sr-only" : "mb-2 block text-xs font-medium text-muted-foreground"}>Creator channel</label>
      <div className="relative">
        <span className="pointer-events-none absolute top-2 left-2 flex size-7 items-center justify-center rounded-md bg-primary/15 text-xs font-bold text-primary" aria-hidden>
          {Array.from(active.name.trim())[0]?.toUpperCase()}
        </span>
        <select id={id} value={active.id} disabled={pending}
          className="h-11 w-full min-w-0 cursor-pointer appearance-none truncate rounded-xl border border-sidebar-border bg-sidebar-accent pr-8 pl-11 text-sm font-semibold text-sidebar-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          onChange={(event) => { const selected = event.target.value; startTransition(() => switchCreatorChannel(selected, pathname)); }}>
          {channels.map((channel) => <option key={channel.id} value={channel.id}>{channel.name}</option>)}
        </select>
        <ChevronDown className="pointer-events-none absolute top-3.5 right-2.5 size-4 text-muted-foreground" aria-hidden />
      </div>
    </div>
  );
}

export function AppSidebar({ channels, active }: { channels: Channel[]; active: Channel }) {
  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-sidebar-border bg-sidebar md:flex">
        <div className="px-5 pt-7 pb-5"><Brand /></div>
        <div className="mx-4 mb-4 rounded-2xl border border-sidebar-border bg-background/40 p-3">
          <ChannelSwitcher channels={channels} active={active} />
          <Link href="/settings#channel" className="mt-1 inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-medium text-primary hover:underline">
            <Settings className="size-4" aria-hidden /> Manage channels
          </Link>
        </div>
        <NavLinks />
      </aside>

      <header className="fixed inset-x-0 top-0 z-30 grid h-16 grid-cols-[auto_minmax(0,1fr)] items-center gap-4 border-b border-sidebar-border bg-sidebar px-4 md:hidden">
        <Brand />
        <ChannelSwitcher channels={channels} active={active} mobile />
      </header>
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-sidebar-border bg-sidebar pb-[env(safe-area-inset-bottom)] md:hidden">
        <NavLinks mobile />
      </div>
    </>
  );
}
