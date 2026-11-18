import { once } from "node:events";
import { createServer } from "node:http";

const CHUNK_BYTES = 512 * 1024;

type Source = { url: string; headers?: Record<string, string> };

async function fetchRange(source: Source, start: number, end: number, signal?: AbortSignal) {
  const response = await fetch(source.url, {
    headers: { ...source.headers, range: `bytes=${start}-${end}`, "accept-encoding": "identity" },
    redirect: "error",
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15_000)]) : AbortSignal.timeout(15_000),
  });
  const range = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(response.headers.get("content-range") ?? "");
  const size = Number(range?.[3]);
  if (response.status !== 206 || Number(range?.[1]) !== start || Number(range?.[2]) !== end ||
    !Number.isSafeInteger(size) || size <= end) {
    await response.body?.cancel();
    throw new Error("Source did not return the requested byte range");
  }
  const bytes = Buffer.allocUnsafe(end - start + 1);
  let offset = 0;
  if (!response.body) throw new Error("Missing byte range");
  const reader = response.body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (offset + value.length > bytes.length) {
        await reader.cancel();
        throw new Error("Oversized byte range");
      }
      bytes.set(value, offset);
      offset += value.length;
    }
  } finally {
    reader.releaseLock();
  }
  if (offset !== bytes.length) throw new Error("Incomplete byte range");
  return { bytes, size };
}

/** Serve a seekable input to FFmpeg, fetching several chunks ahead per input. */
export async function openRangeInputs(sources: Source[], connections: number) {
  const inputs = await Promise.all(sources.map(async (source) => {
    const { size } = await fetchRange(source, 0, 0);
    let active = 0;
    const waiting: (() => void)[] = [];
    return {
      size,
      async read(start: number, end: number, signal: AbortSignal) {
        if (active === connections) {
          await new Promise<void>((resolve) => waiting.push(resolve));
        } else {
          active++;
        }
        try {
          signal.throwIfAborted();
          return await fetchRange(source, start, end, signal);
        } finally {
          const next = waiting.shift();
          if (next) next();
          else active--;
        }
      },
    };
  }));
  let failed = false;
  const server = createServer(async (req, res) => {
    const index = req.url === "/0" ? 0 : req.url === "/1" ? 1 : -1;
    const input = inputs[index];
    if (!input) {
      res.writeHead(404).end();
      return;
    }
    const { size } = input;
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? "");
    const start = range ? Number(range[1]) : 0;
    const end = range?.[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (!Number.isSafeInteger(start) || start > end || (req.headers.range && !range)) {
      res.writeHead(416, { "Content-Range": `bytes */${size}` }).end();
      return;
    }

    const controller = new AbortController();
    res.on("close", () => controller.abort());
    const pending = [];
    let cursor = start;
    function prefetch() {
      const offset = cursor;
      const last = Math.min(end, offset + CHUNK_BYTES - 1);
      cursor = last + 1;
      // Handle out-of-order rejections immediately while still writing in byte order.
      return input.read(offset, last, controller.signal).then(
        (result) => result,
        () => null,
      );
    }

    try {
      res.writeHead(range ? 206 : 200, {
        "Accept-Ranges": "bytes",
        "Content-Length": end - start + 1,
        ...(range && { "Content-Range": `bytes ${start}-${end}/${size}` }),
      });
      if (req.method === "HEAD") {
        res.end();
        return;
      }
      while (cursor <= end && pending.length < connections) pending.push(prefetch());
      while (pending.length > 0) {
        const chunk = await pending.shift();
        if (!chunk || chunk.size !== size) throw new Error("Media range changed or failed");
        if (!res.write(chunk.bytes)) await once(res, "drain", { signal: controller.signal });
        if (cursor <= end) pending.push(prefetch());
      }
      res.end();
    } catch {
      if (!controller.signal.aborted) failed = true;
      controller.abort();
      res.destroy();
    }
  });

  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Could not open media input");
  return {
    urls: sources.map((_, index) => `http://127.0.0.1:${address.port}/${index}`),
    get failed() { return failed; },
    close() {
      server.close();
      server.closeAllConnections();
    },
  };
}
