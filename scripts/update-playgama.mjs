// משחקים מ-Playgama (עם מזהה השותף של gogli — ההכנסות מהפרסומות נזקפות לחשבון שלכם)
// מקבל את קובץ הייצוא מ-Playgama (games.json) ושומר ל-data/playgama.js
//
// הרצה:  node scripts/update-playgama.mjs path/to/games.json [כמה_משחקים]
import { readFile, writeFile } from "node:fs/promises";

const file = process.argv[2];
if (!file) { console.error("צריך לתת את הנתיב לקובץ games.json מ-Playgama"); process.exit(1); }
const WANT = Number(process.argv[3]) || 360;

// להיטים מוכרים (אותם משחקים כמו באתרים הגדולים)
const HIT_TITLES = ["Basket Random", "Soccer Random", "Moto X3M", "Moto X3M Spooky Land", "Eggy Car", "Basketball Stars", "Football Legends!"];
// משחקים שמשתמשים בשם/דמות של מותג אחר (כנראה בלי רישיון) — לא מכניסים
const BLOCK = /minecraft|mcraft|skibidi|sprunki|squid|poppy|huggy|banban|garten|roblox|among us|impostor|geometry ?dash|fireboy|watergirl|bluey|labubu|trump|baby hazel|barbie|sponge ?bob|sonic|mario|pok[eé]mon|pikachu|naruto|gta\b|fnaf|freddy|spider.?man|hulk|batman|superman|marvel|disney|frozen|elsa|peppa|paw patrol|tetris|pac.?man|subway surf|temple run|cut the rope|angry bird|flappy|plants ?vs\.? ?zombies|\bpvz\b|noob vs pro|\bsteve\b|creeper|hello kitty|lol surprise|toca|kpop demon|demon hunters|stumble guys|fall guys|wednesday|harry potter|shrek|minion|lego|nerf|\bnfl\b|\bnba\b|fifa|pubg|fortnite|free fire|call of duty|counter.?strike|valorant|zelda|kirby|smurf|scooby|tom and jerry|ben 10|dora|masha|cocomelon|rainbow friends|cheats|italian brainrot|tung tung|tralalero|67\b|\brivals\b/i;
// ז'אנרים של Playgama → קטגוריות באתר (לפי סדר עדיפות)
const MAP = [
  [/racing|driving|car|bike|drift|truck|parking|moto/, "מרוצים"],
  [/bubble/, "קלאסי"],
  [/shooting|sniper|gun|fps|shooter/, "יריות"],
  [/sports|football|soccer|basketball|golf|tennis|pool|billiard/, "ספורט"],
  [/two-player|2-player|2 player/, "שני שחקנים"],
  [/\bio\b|multiplayer/, "IO"],
  [/girls|cooking|dress|makeup|fashion|princess|beauty/, "לבנות"],
  [/chess|solitaire|cards|mahjong|bubble|board|tabletop|match3|match-3|classic/, "קלאסי"],
  [/puzzle|logic|matching|brain|merge|sort|word|jigsaw|hidden/, "חשיבה"],
  [/action|survival|fighting|zombie|battle|strategy|tower/, "אקשן"],
  [/adventure|platform|obby|running|parkour|jump/, "הרפתקאות"],
];
const clean = s => String(s ?? "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
const catOf = g => { const s = [...(g.genres || []), ...(g.tags || [])].join(" ").toLowerCase(); for (const [re, c] of MAP) if (re.test(s)) return c; return "קליל"; };

const data = JSON.parse(await readFile(file, "utf8"));
const all = (data.segments || []).flatMap(s => s.hits || []);
const ok = all.filter(g => g && g.title && String(g.gameURL).startsWith("https://playgama.com/export/game/") && (g.images || []).length
  && !BLOCK.test(g.title + " " + (g.slug || "")));
const hits = [], rest = [];
for (const g of ok) {
  const isHit = HIT_TITLES.includes(clean(g.title));
  if (!isHit && rest.length >= WANT) continue;
  const item = {
    id: "pg-" + g.slug.slice(0, 40), title: clean(g.title), cat: catOf(g), src: g.gameURL, thumb: g.images[0],
    desc: clean(g.description).split("Controls:")[0].slice(0, 260), keys: clean(g.howToPlayText).slice(0, 200),
    author: "Playgama", license: "הטמעה מורשית דרך Playgama", repo: g.playgamaGameUrl || "https://playgama.com",
    external: true,
  };
  if (isHit) hits.push({ ...item, hit: true, hot: true });
  else rest.push(rest.length < 12 ? { ...item, hot: true } : item);
}
await writeFile(new URL("../data/playgama.js", import.meta.url),
  "// נוצר אוטומטית ע\"י scripts/update-playgama.mjs — לא לערוך ידנית\nwindow.GOGLI_HITS = " + JSON.stringify(hits, null, 1) +
  ";\nwindow.GOGLI_PLAYGAMA = " + JSON.stringify(rest, null, 1) + ";\n");
const byCat = rest.reduce((m, g) => (m[g.cat] = (m[g.cat] || 0) + 1, m), {});
console.log(`להיטים: ${hits.length} · משחקים נוספים: ${rest.length} (מתוך ${all.length}, ${all.length - ok.length} סוננו)`, byCat);
