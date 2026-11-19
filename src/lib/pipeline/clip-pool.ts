/** Independent bounded download/render pools. A ready clip renders while other downloads continue. */
export async function runClipPool<T>(items: T[], downloads: number, renderers: number, handlers: {
  prepare: (item: T) => Promise<void>;
  render: (item: T, index: number) => Promise<void>;
  ready: (item: T) => void;
  failed: (item: T, error: unknown) => void;
}) {
  const ready: { item: T; index: number }[] = [];
  const waiters = new Set<() => void>();
  let next = 0;
  let finished = false;
  const wake = () => { for (const resolve of waiters) resolve(); waiters.clear(); };
  const producer = async () => {
    while (next < items.length) {
      const index = next++;
      const item = items[index];
      try { await handlers.prepare(item); handlers.ready(item); ready.push({ item, index }); wake(); }
      catch (error) { handlers.failed(item, error); }
    }
  };
  const consumer = async () => {
    for (;;) {
      const entry = ready.shift();
      if (entry) { try { await handlers.render(entry.item, entry.index); } catch (error) { handlers.failed(entry.item, error); } }
      else if (finished) return;
      else await new Promise<void>(resolve => waiters.add(resolve));
    }
  };
  const producing = Promise.all(Array.from({ length: Math.min(Math.max(1, downloads), items.length) }, producer))
    .finally(() => { finished = true; wake(); });
  await Promise.all([producing, ...Array.from({ length: Math.min(Math.max(1, renderers), items.length) }, consumer)]);
}
