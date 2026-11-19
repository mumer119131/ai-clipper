export default function Loading() {
  return <div className="workspace-page" role="status" aria-label="Loading workspace">
    <span className="sr-only">Loading your workspace…</span>
    <div aria-hidden="true" className="space-y-8 motion-safe:animate-pulse">
      <div className="space-y-4"><div className="h-3 w-36 rounded bg-muted" /><div className="h-10 w-3/4 max-w-lg rounded-lg bg-muted" /><div className="h-4 w-2/3 max-w-md rounded bg-muted" /></div>
      <div className="grid grid-cols-3 gap-3">{[1, 2, 3].map(item => <div key={item} className="h-24 rounded-2xl border border-border bg-card" />)}</div>
      <div className="h-80 rounded-3xl border border-border bg-card" />
    </div>
  </div>;
}
