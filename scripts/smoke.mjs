// Optional end-to-end smoke test. Not part of `npm test` (which is
// dependency-free). To run it:
//
//   npm i -D playwright
//   node test/smoke.mjs
//
// Set PW_CHROME to a Chromium/Chrome executable if Playwright's own download
// is unavailable (e.g. PW_CHROME=/opt/pw-browsers/chromium-*/chrome-linux/chrome).
//
// It boots a throwaway static server, drives all four calculators, and checks
// the acceptance-criteria numbers plus URL round-tripping.
import { chromium } from "playwright";
import { fileURLToPath } from "url";
import path from "path";
import http from "http";
import fs from "fs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const MIME = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
};

const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split("?")[0]);
  const file = path.join(root, rel === "/" ? "index.html" : rel);
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end("not found");
      return;
    }
    res.writeHead(200, { "content-type": MIME[path.extname(file)] || "text/plain" });
    res.end(data);
  });
});
await new Promise((r) => server.listen(0, r));
const base = `http://localhost:${server.address().port}`;

const launchOpts = process.env.PW_CHROME
  ? { executablePath: process.env.PW_CHROME }
  : {};
const browser = await chromium.launch(launchOpts);
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push("PAGEERROR: " + e.message));

let failures = 0;
const check = (label, cond, detail) => {
  console.log(`${cond ? "ok  " : "FAIL"}  ${label}${detail ? " — " + detail : ""}`);
  if (!cond) failures++;
};

await page.goto(base + "/index.html");
await page.waitForTimeout(200);

// AC1
await page.fill("#an_n1", "11451");
await page.fill("#an_x1", "2405");
await page.fill("#an_n2", "11187");
await page.fill("#an_x2", "2396");
await page.waitForTimeout(150);
const verdict = (await page.textContent("#an_results .verdict")).replace(/\s+/g, " ").trim();
check("AC1 inconclusive verdict", /No measurable difference/.test(verdict), verdict.slice(0, 70));
const ciSpan = await page.textContent("#an_results .emphasis .m-value");
check("AC1 CI spans zero", /−|-/.test(ciSpan) && /\+/.test(ciSpan), ciSpan.trim());

// AC2
await page.evaluate(() => (document.querySelector("#tab-analyze .options").open = true));
await page.fill("#an_start", "2026-01-01");
await page.fill("#an_end", "2026-01-03");
await page.waitForTimeout(150);
const warns = await page.textContent("#an_warnings");
check("AC2 under-one-week + not-whole-weeks", /Under one week/.test(warns) && /Not a whole number/.test(warns));

// AC4
await page.click('[data-tab="sensitivity"]');
await page.fill("#se_baseline", "21");
await page.fill("#se_n", "11000");
await page.waitForTimeout(150);
const sbs = await page.$$eval(".sbs-card .big", (n) => n.map((x) => x.textContent.trim()));
check("AC4 detection ~5.1%", sbs[0] === "5.1%", sbs[0]);
check("AC4 MDE@80% ~7.4%", sbs[1] === "7.4%", sbs[1]);
check("AC4 the two numbers differ", sbs[0] !== sbs[1]);

// AC3
await page.click('[data-tab="revenue"]');
await page.fill("#rv_n1", "11451");
await page.fill("#rv_n2", "11187");
await page.fill("#rv_rev1", "3402.80");
await page.fill("#rv_rev2", "3832.25");
await page.fill("#rv_aov", "96");
await page.waitForTimeout(150);
const headline = (await page.textContent("#rv_results .headline .m-value")).replace(/\s+/g, " ").trim();
check("AC3 ~4 extra transactions", /4 extra transactions/.test(headline), headline);
const rvP = parseFloat(await page.textContent("#rv_results .emphasis .m-value"));
check("AC3 revenue p ~0.5", rvP > 0.45 && rvP < 0.6, String(rvP));

// AC6 tooltips
await page.click('[data-tab="analyze"]');
await page.waitForTimeout(100);
const tips = await page.$$eval("#an_results .m-label .tip", (n) => n.length);
check("AC6 every metric has a tooltip", tips >= 6, tips + " chips");

// AC7 URL round-trip
const url = await page.evaluate(() => location.href);
const fresh = await browser.newPage();
await fresh.goto(url);
await fresh.waitForTimeout(200);
check("AC7 URL round-trips", (await fresh.inputValue("#an_n1")) === "11451");

// No trophy/badge state
const html = await page.content();
check("No WINNER badge / trophy / confetti", !/🏆|confetti/i.test(html) && !/class="[^"]*winner/i.test(html));

check("No console/page errors", errors.length === 0, errors.join("; "));

await browser.close();
server.close();
console.log(failures ? `\n${failures} FAILURE(S)` : "\nAll smoke checks passed.");
process.exit(failures ? 1 : 0);
