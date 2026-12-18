// Reticle all-in-one: serves the game page AND runs the multiplayer rooms.
// Run: npm install && npm start
const http = require("http"), fs = require("fs"), path = require("path");
const { WebSocketServer } = require("ws");

const srv = http.createServer((req, res) => {
  const u = req.url.split("?")[0];
  if (u === "/" || u === "/index.html") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(fs.readFileSync(path.join(__dirname, "index.html")));
  } else if (u === "/health") { res.writeHead(200); res.end("ok"); }
  else { res.writeHead(404); res.end("Not found"); }
});

const rooms = new Map();
let n = 0;
const wss = new WebSocketServer({ server: srv });
wss.on("connection", (ws, req) => {
  const code = new URL(req.url, "http://x").searchParams.get("room") || "";
  if (!/^[A-Z0-9]{3,12}$/.test(code)) return ws.close();
  ws.id = "p" + ++n; ws.pr = {};
  let r = rooms.get(code); if (!r) rooms.set(code, (r = new Set()));
  r.add(ws);
  let q = 0;
  const push = () => { if (q) return; q = setTimeout(() => { q = 0;
    const m = JSON.stringify({ t: "s", peers: [...r].map(c => ({ id: c.id, p: c.pr })) });
    r.forEach(c => c.readyState === 1 && c.send(m)); }, 33); };
  ws.send(JSON.stringify({ t: "hi", id: ws.id })); push();
  ws.on("message", d => { try {
    if (d.length > 6000) return;
    const m = JSON.parse(d);
    if (m.t === "p" && m.patch && typeof m.patch === "object") {
      Object.assign(ws.pr, m.patch);
      for (const k in ws.pr) if (ws.pr[k] === null) delete ws.pr[k];
      push();
    } else if (m.t === "r") {
      const line = JSON.stringify({ at: new Date().toISOString(), room: code, from: ws.id, report: m.o });
      console.log("REPORT", line); fs.appendFile("reports.log", line + "\n", () => {});
    }
  } catch {} });
  ws.on("close", () => { r.delete(ws); if (!r.size) rooms.delete(code); else push(); });
});
srv.listen(process.env.PORT || 8080, () => console.log("Reticle running on port", process.env.PORT || 8080));
