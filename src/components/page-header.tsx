import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function PageHeader({ eyebrow, title, description, actions, className }: {
  eyebrow: string; title: string; description: ReactNode; actions?: ReactNode; className?: string;
}) {
  return <header className={cn("page-header", className)}>
    <div className="min-w-0">
      <p className="eyebrow mb-3">{eyebrow}</p>
      <h1 className="workspace-title">{title}</h1>
      <div className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">{description}</div>
    </div>
    {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
  </header>;
}

export function EmptyState({ icon, title, description, action }: { icon: ReactNode; title: string; description: ReactNode; action?: ReactNode }) {
  return <div className="empty-state">
    <div className="mb-5 flex size-14 items-center justify-center rounded-2xl border border-primary/20 bg-primary/8 text-primary [&_svg]:size-6" aria-hidden>{icon}</div>
    <h2 className="text-base font-semibold tracking-tight">{title}</h2>
    <div className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">{description}</div>
    {action && <div className="mt-6">{action}</div>}
  </div>;
}
