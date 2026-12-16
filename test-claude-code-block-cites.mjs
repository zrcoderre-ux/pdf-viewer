// Browser test: a list of authorities Claude sets in a code block on
// claude.ai is linked case by case, however the highlighter draws its lines.
// Run: node test-claude-code-block-cites.mjs
//
// Loads the extension itself into Chromium, serves a stand-in claude.ai page
// with the same list four ways, and counts the links content/claude-citations.js
// paints over each. A code block drawn as one span a line with the "\n" in a
// blank text node between them linked 5 of 17: the blank node was skipped and
// the lines ran together ("... 697RND Contractors, Inc. v."). Lines drawn as
// block-level spans with no "\n" at all did the same.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO = path.dirname(fileURLToPath(import.meta.url));
const PW = "/opt/node-tools/node_modules/playwright/index.mjs";
function skip(why) { console.log(`SKIP: ${why}`); process.exit(0); }
if (!fs.existsSync(PW)) skip("Playwright is not installed at " + PW);
const { chromium } = await import(PW);

const LINES = [
  "RND Contractors, Inc. v. Superior Court (2025) 112 Cal.App.5th 697",
  "Perry v. Bakewell Hawthorne, LLC (2017) 2 Cal.5th 536",
  "DeCastro West Chodorow & Burns, Inc. v. Superior Court (1996) 47 Cal.App.4th 410",
  "American Airlines, Inc. v. County of San Mateo (1996) 12 Cal.4th 1110",
  "Bacon v. Southern Cal. Edison Co. (1997) 53 Cal.App.4th 854",
  "Scalf v. D. B. Log Homes, Inc. (2005) 128 Cal.App.4th 1510",
  "See's Candy Shops, Inc. v. Superior Court (2012) 210 Cal.App.4th 889",
  "Saelzler v. Advanced Group 400 (2001) 25 Cal.4th 763",
  "Tera Pharmaceuticals, Inc. v. Superior Court (1985) 170 Cal.App.3d 530",
  "Urshan v. Musicians' Credit Union (2004) 120 Cal.App.4th 758",
];
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const SHAPES = {
  "spans with the line break between them":
    `<pre><code>${LINES.map((l) => `<span class="token">${esc(l)}</span>\n`).join("")}</code></pre>`,
  "spans carrying their own line break":
    `<pre><code>${LINES.map((l) => `<span>${esc(l)}\n</span>`).join("")}</code></pre>`,
  "block-level spans with no line break":
    `<pre><code>${LINES.map((l) => `<span style="display:block">${esc(l)}</span>`).join("")}</code></pre>`,
  "lines set with <br> between them":
    `<p>${LINES.map(esc).join("<br>")}</p>`,
  "plain text in a message":
    `<p style="white-space:pre-wrap">${LINES.map(esc).join("\n")}</p>`,
};
const page = "<!doctype html><html><body>" +
  Object.values(SHAPES).map((h, i) => `<div id="s${i}">${h}</div>`).join("") +
  "</body></html>";

let fails = 0;
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "pdfplus-test-profile-"));
const ctx = await chromium.launchPersistentContext(profile, {
  channel: "chromium", headless: true,
  args: [`--disable-extensions-except=${REPO}`, `--load-extension=${REPO}`],
});
try {
  await ctx.route("https://claude.ai/**",
    (r) => r.fulfill({ status: 200, contentType: "text/html", body: page }));
  const p = await ctx.newPage();
  await p.goto("https://claude.ai/chat/test");
  await p.waitForFunction(() => {
    const ov = document.getElementById("__cl_overlay");
    return ov && ov.querySelectorAll("a").length > 0;
  }, null, { timeout: 20000 }).catch(() => {});
  await p.waitForTimeout(1500);
  const counts = await p.evaluate((n) => {
    const as = [...(document.getElementById("__cl_overlay")?.querySelectorAll("a") || [])];
    const out = [];
    for (let i = 0; i < n; i++) {
      const box = document.getElementById("s" + i).getBoundingClientRect();
      out.push(new Set(as.filter((a) => {
        const b = a.getBoundingClientRect();
        return b.top >= box.top - 1 && b.bottom <= box.bottom + 1;
      }).map((a) => a.href)).size);
    }
    return out;
  }, Object.keys(SHAPES).length);
  Object.keys(SHAPES).forEach((label, i) => {
    const ok = counts[i] === LINES.length;
    if (!ok) fails++;
    console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}: ${counts[i]} of ${LINES.length} linked`);
  });
} finally {
  await ctx.close();
  fs.rmSync(profile, { recursive: true, force: true });
}
console.log(`FAILURES: ${fails}`);
process.exit(fails ? 1 : 0);
