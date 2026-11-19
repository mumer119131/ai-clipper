import Link from "next/link";
import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return <svg viewBox="0 0 40 40" fill="none" aria-hidden="true" className={cn("size-10 shrink-0", className)}>
    <rect width="40" height="40" rx="12" fill="currentColor" />
    <path d="M10 11h7v4h-3v10h3v4h-7V11Zm11 0 11 9-11 9V11Z" fill="var(--primary-foreground)" />
  </svg>;
}

export function Brand({ compact = false }: { compact?: boolean }) {
  return <Link href="/" aria-label="AI Clipper Studio home" className="inline-flex min-h-11 w-fit items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
    <BrandMark className={compact ? "size-8 text-primary" : "text-primary"} />
    <span><span className="block text-[15px] sm:text-[17px] font-bold leading-tight tracking-[-0.04em]">AI Clipper</span>
      {!compact && <span className="mt-1 block text-[10px] font-semibold uppercase tracking-[0.24em] text-muted-foreground">Creator studio</span>}
    </span>
  </Link>;
}
