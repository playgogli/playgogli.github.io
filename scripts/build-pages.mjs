// בונה דף אמיתי לכל משחק (play/<id>/index.html) + sitemap.xml + robots.txt
// כך גוגל יכול למצוא כל משחק בנפרד, עם כותרת ותיאור משלו.
// להריץ אחרי כל שינוי ברשימת המשחקים:   node scripts/build-pages.mjs
import { readFile, writeFile, mkdir, rm } from "node:fs/promises";
import vm from "node:vm";

const SITE = "https://playgogli.github.io/";
const root = new URL("../", import.meta.url);
const read = f => readFile(new URL(f, root), "utf8");

// טוענים את רשימות המשחקים כמו שהדפדפן טוען אותן
const ctx = { window: {} };
vm.createContext(ctx);
vm.runInContext(await read("data/games.js"), ctx);
try { vm.runInContext(await read("data/playgama.js"), ctx); } catch {}
try { vm.runInContext(await read("data/external-games.js"), ctx); } catch {}
const games = [...(ctx.window.GOGLI_GAMES || []), ...(ctx.window.GOGLI_HITS || []), ...(ctx.window.GOGLI_PLAYGAMA || []), ...(ctx.window.GOGLI_EXTERNAL || [])];

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const abs = u => /^https?:/.test(u) ? u : SITE + u;
const template = await read("index.html");
const [before, rest] = template.split("<!--seo-->");
const after = rest.split("<!--/seo-->")[1];

await rm(new URL("play/", root), { recursive: true, force: true });
for (const g of games) {
  const url = `${SITE}play/${encodeURIComponent(g.id)}/`;
  const title = `${g.title} — שחקו בחינם בגוגלי (gogli)`;
  const desc = `שחקו ב-${g.title} בחינם בגוגלי, בלי הורדות ובלי הרשמה. ${g.desc || ""}`.slice(0, 300);
  const seo = `<base href="/">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="גוגלי gogli">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${esc(abs(g.thumb || "img/logo.svg"))}">
<meta property="og:locale" content="he_IL">
<script type="application/ld+json">${JSON.stringify({
    "@context": "https://schema.org", "@type": "VideoGame", name: g.title, url,
    description: g.desc, genre: g.cat, image: abs(g.thumb || "img/logo.svg"),
    inLanguage: "he", gamePlatform: "Web browser", isAccessibleForFree: true,
    publisher: { "@type": "Organization", name: "גוגלי gogli", url: SITE }
  }).replace(/</g, "\\u003c")}</script>
`;
  // תוכן שמופיע גם בלי JavaScript (לגוגל), והאתר מחליף אותו בנגן כשהדף נטען
  const body = `<main id="view"><div class="wrap"><article class="page">
<h1>${esc(g.title)}</h1>
${g.thumb ? `<img src="${esc(g.thumb)}" alt="${esc(g.title)}" width="512" height="384">` : ""}
<p>${esc(g.desc)}</p>
${g.keys ? `<h2>איך משחקים</h2><p>${esc(g.keys)}</p>` : ""}
<p>קטגוריה: <a href="#cat/${encodeURIComponent(g.cat)}">${esc(g.cat)}</a> · <a href="/">לכל המשחקים בגוגלי</a></p>
</article></div></main>`;
  const html = (before + seo + after).replace('<main id="view"></main>', body);
  const dir = new URL(`play/${encodeURIComponent(g.id)}/`, root);
  await mkdir(dir, { recursive: true });
  await writeFile(new URL("index.html", dir), html);
}

const today = new Date().toISOString().slice(0, 10);
await writeFile(new URL("sitemap.xml", root), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
<url><loc>${SITE}</loc><lastmod>${today}</lastmod><priority>1.0</priority></url>
${games.map(g => `<url><loc>${SITE}play/${encodeURIComponent(g.id)}/</loc><lastmod>${today}</lastmod></url>`).join("\n")}
</urlset>
`);
await writeFile(new URL("robots.txt", root), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}sitemap.xml\n`);
console.log(`נבנו ${games.length} דפי משחק + sitemap.xml + robots.txt`);
