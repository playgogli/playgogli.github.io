// להיטים מ-GameDistribution: מוריד את הקטלוג הציבורי ובוחר רשימה ידועה של משחקים מקוריים
// (מהאולפנים שיצרו אותם — לא חיקויים). שומר ל-data/gd-games.js
//
// הרצה (Node 18+):  node scripts/update-gd.mjs            (מוריד את כל הקטלוג, כ-2 דקות)
//                    node scripts/update-gd.mjs קובץ.json   (משתמש בקטלוג שכבר הורד)
import { writeFile, readFile } from "node:fs/promises";

// הרשימה: שם המשחק בדיוק כמו בקטלוג → קטגוריה באתר
const HITS = {
  "Drift Boss": "מרוצים", "Rooftop Snipers": "שני שחקנים",
  "Basket Random": "שני שחקנים", "Volley Random": "שני שחקנים", "Boxing Random": "שני שחקנים", "Soccer Random": "שני שחקנים",
  "Moto X3M Pool Party": "מרוצים", "Moto X3M Spooky Land": "מרוצים", "Moto X3M 4 Winter": "מרוצים",
  "Vex 3": "הרפתקאות", "Vex 4": "הרפתקאות", "Vex 5": "הרפתקאות", "Vex 6": "הרפתקאות", "Vex 7": "הרפתקאות", "Vex 8": "הרפתקאות", "Vex 9": "הרפתקאות", "Vex 10": "הרפתקאות",
  "Paper.io 2": "IO",
  "Penalty Shooters 2": "ספורט", "Penalty Shooters 3": "ספורט", "Basketball Stars": "ספורט", "Football Legends 2021": "ספורט",
  "Parking Fury 1": "מרוצים", "Parking Fury 2": "מרוצים", "Parking Fury 3": "מרוצים", "Parking Fury 3D": "מרוצים", "Parking Fury 3D: Night City": "מרוצים", "Parking Fury 3D: Beach City": "מרוצים",
  "Traffic Jam 3D": "מרוצים", "Eggy Car": "מרוצים", "Dirt Bike Mad Skills": "מרוצים",
  "Bubble Shooter Pro": "קלאסי", "Bubble Shooter Pro 2": "קלאסי", "Bubble Shooter Pro 3": "קלאסי",
  "Fireboy and Watergirl 1 Forest Temple": "שני שחקנים", "Fireboy and Watergirl 2 Light Temple": "שני שחקנים", "Fireboy and Watergirl 3 Ice Temple": "שני שחקנים",
  "Fireboy and Watergirl 4 Crystal Temple": "שני שחקנים", "Fireboy and Watergirl 5 Elements": "שני שחקנים", "Fireboy And Watergirl 6: Fairy Tales": "שני שחקנים",
  "Bob The Robber": "חשיבה", "Bob The Robber 2": "חשיבה", "Bob the Robber 3": "חשיבה", "Bob The Robber 5 Temple Adventure": "חשיבה",
"Snail Bob 2 html5": "חשיבה", "Snail Bob 5 HTML5": "חשיבה", "Snail Bob 6": "חשיבה", "Snail Bob 7": "חשיבה", "Snail Bob 8": "חשיבה",
  "Wheely 2": "חשיבה", "Wheely 3": "חשיבה", "Wheely 4": "חשיבה", "Wheely 5": "חשיבה", "Wheely 6": "חשיבה", "Wheely 7": "חשיבה", "Wheely 8": "חשיבה",
  "Sara's Cooking Class: Red Velvet Cake": "לבנות", "Chocolate Cupcakes: Sara's Cooking Class": "לבנות",
};
// הגדולים ביותר מסומנים "חם"
const TOP = new Set(["Drift Boss", "Rooftop Snipers", "Basket Random", "Moto X3M Pool Party", "Vex 7", "Paper.io 2", "Fireboy and Watergirl 1 Forest Temple", "Eggy Car", "Volley Random", "Penalty Shooters 3", "Bob The Robber 2", "Parking Fury 3D"]);

async function loadCatalog() {
  if (process.argv[2]) return JSON.parse(await readFile(process.argv[2], "utf8"));
  const all = [];
  for (let page = 1; page < 400; page++) {
    const r = await fetch(`https://catalog.api.gamedistribution.com/api/v2.0/rss/All/?amount=100&page=${page}&format=json`);
    if (!r.ok) break;
    const list = await r.json().catch(() => []);
    if (!Array.isArray(list) || !list.length) break;
    all.push(...list);
    process.stdout.write(`\rנסרקו ${all.length} משחקים`);
    await new Promise(res => setTimeout(res, 300));
  }
  console.log();
  return all;
}

const cat = await loadCatalog();
const byTitle = new Map(cat.filter(g => g && g.Title).map(g => [g.Title.trim(), g]));
const clean = s => String(s ?? "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
const out = [], missing = [];
for (const [title, c] of Object.entries(HITS)) {
  const g = byTitle.get(title);
  if (!g || !String(g.Url).startsWith("https://html5.gamedistribution.com/")) { missing.push(title); continue; }
  const assets = g.Asset || [];
  const thumb = assets.find(a => /512x384/.test(a)) || assets.find(a => /512x512/.test(a)) || assets[0];
  out.push({
    id: "gd-" + g.Md5.slice(0, 10), title, cat: c, src: g.Url, thumb,
    desc: clean(g.Description).slice(0, 260), keys: clean(g.Instructions).slice(0, 200),
    author: "GameDistribution", license: "הטמעה מורשית דרך GameDistribution", repo: "https://gamedistribution.com",
    external: true, hit: true, ...(TOP.has(title) ? { hot: true } : {}),
  });
}
await writeFile(new URL("../data/gd-games.js", import.meta.url),
  "// נוצר אוטומטית ע\"י scripts/update-gd.mjs — לא לערוך ידנית\nwindow.GOGLI_GD = " + JSON.stringify(out, null, 1) + ";\n");
console.log(`נשמרו ${out.length} להיטים`, missing.length ? `· לא נמצאו: ${missing.join(", ")}` : "");
