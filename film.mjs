// Films index.html frame by frame in headless Chrome and pipes it to ffmpeg.
//   node film.mjs              -> export/eiffel-tower.mp4
//   node film.mjs 3.5 12       -> stills
//   FRAMES=0:150 node film.mjs -> one segment (to render in parallel)
import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { extname, join } from "node:path";
import puppeteer from "puppeteer-core";

const HERE = new URL(".", import.meta.url).pathname;
const FPS = 30, SECONDS = 20;
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".ttf": "font/ttf", ".jpg": "image/jpeg", ".woff2": "font/woff2" };

const server = createServer(async (req, res) => {
  try {
    const path = join(HERE, decodeURIComponent(req.url.split("?")[0]));
    const body = await readFile(path);
    res.writeHead(200, { "content-type": TYPES[extname(path)] || "application/octet-stream" });
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
}).listen(0);
const url = `http://localhost:${server.address().port}/index.html`;

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || "/usr/bin/google-chrome",
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--no-sandbox"],
});
const page = await browser.newPage();
page.on("console", (m) => m.type() === "error" && console.error("page:", m.text()));
page.on("pageerror", (e) => console.error("page:", e.message));
await page.setViewport({ width: 1080, height: 1920 });
await page.goto(url);
await page.waitForFunction("window.ready === true", { timeout: 120000 });
const shot = async (t) => {
  await page.evaluate((t) => window.frame(t), t);
  return page.screenshot({ type: "jpeg", quality: 92, clip: { x: 0, y: 0, width: 1080, height: 1920 } });
};

const stills = process.argv.slice(2).map(Number);
if (stills.length) {
  for (const t of stills) await writeFile(join(HERE, `still_${t}.jpg`), await shot(t));
} else {
  await mkdir(join(HERE, "export"), { recursive: true });
  const seg = process.env.FRAMES;
  const [i0, i1] = seg ? seg.split(":").map(Number) : [0, FPS * SECONDS];
  const name = seg ? `part_${String(i0).padStart(4, "0")}.mp4` : "eiffel-tower.mp4";
  const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", `${FPS}`,
    "-i", "-", "-c:v", "libx264", "-crf", "17", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
    join(HERE, "export", name)], { stdio: ["pipe", "inherit", "inherit"] });
  for (let i = i0; i < i1; i++) {
    const jpg = await shot(i / FPS);
    if (!ff.stdin.write(jpg)) await new Promise((r) => ff.stdin.once("drain", r));
    if (i % 30 === 0) console.log(`frame ${i}`);
  }
  ff.stdin.end();
  await new Promise((r) => ff.on("close", r));
  console.log("saved export/" + name);
}
await browser.close();
server.close();
