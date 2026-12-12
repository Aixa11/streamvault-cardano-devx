import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { extname, join } from "node:path";
const root = join(process.cwd(), "frontend");
const port = Number(process.env.PORT || 4173);
const mime = { ".html": "text/html; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".css": "text/css; charset=utf-8" };
createServer((req, res) => { const cleanPath = (req.url || "/").split("?")[0]; const filePath = join(root, cleanPath === "/" ? "index.html" : cleanPath); if (!existsSync(filePath)) { res.writeHead(404); res.end("Not found"); return; } res.writeHead(200, { "Content-Type": mime[extname(filePath)] || "application/octet-stream" }); res.end(readFileSync(filePath)); }).listen(port, "127.0.0.1", () => { console.log(`StreamVault Preprod UI running at http://127.0.0.1:${port}`); });
