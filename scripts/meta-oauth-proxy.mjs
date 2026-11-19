// ngrok must target this restricted proxy, not AI Clipper's private server.
// Example: node scripts/meta-oauth-proxy.mjs
// Then: ngrok http http://127.0.0.1:4318 --inspect=false
import http from "node:http";

const port = Number(process.env.META_PROXY_PORT || 4318);
const upstream = new URL(process.env.META_PROXY_UPSTREAM || "http://127.0.0.1:4300");
if (upstream.protocol !== "http:" || upstream.hostname !== "127.0.0.1" || upstream.username || upstream.password) {
  throw new Error("META_PROXY_UPSTREAM must be a local HTTP server at 127.0.0.1.");
}
const allowed = new Set(["/api/meta/auth", "/api/meta/callback"]);
http.createServer((req, res) => {
  let url;
  try { url = new URL(req.url, "http://127.0.0.1"); }
  catch { res.writeHead(400).end(); return; }
  if (req.method !== "GET" || !allowed.has(url.pathname) || !req.url.startsWith(url.pathname)) {
    res.writeHead(403, { "Content-Type": "text/plain", "Cache-Control": "no-store" }).end("This endpoint only serves Meta OAuth callbacks.");
    return;
  }
  const headers = { ...req.headers, host: upstream.host };
  delete headers.connection;
  const request = http.request(new URL(url.pathname + url.search, upstream), { method: "GET", headers, timeout: 60_000 }, (response) => {
    res.writeHead(response.statusCode || 502, { ...response.headers, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
    response.pipe(res);
  });
  request.on("timeout", () => request.destroy());
  request.on("error", () => {
    if (!res.headersSent) res.writeHead(502, { "Content-Type": "text/plain" });
    res.end("AI Clipper is unavailable. Check the private server and SSH tunnel.");
  });
  res.on("close", () => request.destroy());
  request.end();
}).listen(port, "127.0.0.1", () => {
  console.log(`Meta OAuth proxy listening on http://127.0.0.1:${port}; only /api/meta/auth and /api/meta/callback are forwarded.`);
});
