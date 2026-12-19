# gogli — אתר משחקים בדפדפן

אתר משחקים בסגנון Poki: דף בית עם רשת משחקים, קטגוריות, חיפוש, דף לכל משחק עם נגן, מסך מלא, מועדפים ו"המשכתם לשחק".
לא כתבנו אף משחק — כל המשחקים **קיימים**, ומגיעים משני מקורות.

## איך Poki עושה את זה (ואיך עשינו את זה כאן)

אתרים כמו Poki לא מפתחים את רוב המשחקים בעצמם. הם:
1. **מקבלים משחקי HTML5 מוכנים** ממפתחים או מרשתות הפצה.
2. **מציגים כל משחק בתוך `iframe`** בדף משלו. האתר הוא רק "חלון ראווה": רשימה, תמונות, קטגוריות וחיפוש.
3. **מרוויחים מפרסומות** בתוך המשחקים ומתחלקים ברווח עם המפתחים (ב-Poki דרך ה-SDK שלהם).

ב-gogli יש את אותו מבנה:

| מקור | איפה המשחקים | איפה הרשימה |
|---|---|---|
| משחקי קוד פתוח מ-GitHub (רישיון שמתיר הפצה) | `games/` — יושבים אצלנו | `data/games.js` |
| GameMonetize — רשת הפצה שמתירה הטמעה בחינם | על השרתים של GameMonetize | `data/external-games.js` (נוצר ע"י סקריפט) |

### משחקי הקוד הפתוח שיושבים אצלנו (8)

| משחק | יוצר | רישיון |
|---|---|---|
| 2048 | Gabriele Cirulli | MIT |
| Hextris | Hextris team | GPL-3.0 |
| Clumsy Bird | Ellison Leão | GPL-3.0 |
| Breakout | Jake Gordon | MIT |
| Racer | Jake Gordon | MIT |
| Onslaught! Arena | Lost Decade Games | GPL |
| Avabranch | Zolmeister | MIT |
| A Dark Room | Doublespeak Games | MPL-2.0 |

קובץ הרישיון המקורי נמצא בתיקייה של כל משחק. הסרתי מהם רק קוד של פרסומות ומעקב (Google Analytics, AdSense, Clay.io) של היוצרים המקוריים.

## הפעלה במחשב

צריך שרת קטן (בגלל ה-iframes), למשל:

```bash
cd gogli
python3 -m http.server 8000
# או: npx serve
```

ואז לפתוח את http://localhost:8000

## להוסיף מאות משחקים מ-GameMonetize

```bash
node scripts/update-games.mjs 150
```

(צריך [Node.js](https://nodejs.org) 18 ומעלה.) הסקריפט מוריד את הפיד הציבורי של GameMonetize
(`https://gamemonetize.com/feed.php?format=0`), ממיר את הקטגוריות לעברית ושומר ל-`data/external-games.js`.
אחרי רענון, המשחקים החדשים מופיעים באתר.

באתר כבר יש **250 משחקים מ-GameMonetize** (נבחרו מתוך 3,000 משחקים בקטלוג). הסקריפט:
- מוריד את הקטלוג בקצב איטי (GameMonetize חוסמת זמנית הורדה מהירה מדי — שגיאה 429).
- **מסנן משחקים שמשתמשים במותג של מישהו אחר** (Minecraft, Squid Game, Skibidi, Poppy Playtime, Fireboy & Watergirl וכו'),
  כי סביר שאין להם רישיון וזה עלול להביא לתלונות על זכויות יוצרים.
- בוחר משחקים לפי ז'אנרים מוכרים (אופנועים, מכוניות, כדורסל, כדורגל, ביליארד, שני שחקנים, .io, יריות, סוליטר, מהג'ונג ועוד)
  ומסדר אותם בקטגוריות בעברית.

הפעלה מחדש מרעננת את הרשימה: `node scripts/update-games.mjs 300 40` (300 משחקים מתוך 40 עמודים).

**למה אין את Moto X3M / Drift Boss / Subway Surfers?** אלה משחקים ש-Poki קיבלה ברישיון מהמפתחים שלהם, ואי אפשר
להעתיק אותם מ-Poki בלי אישור. אם רוצים משחק מסוים, פונים למפתח שלו או בודקים אם הוא מופיע ב-GameMonetize / GameDistribution.

## להוסיף משחק בעצמכם

1. מעתיקים את תיקיית המשחק ל-`games/<שם>/` (רק משחקים שהרישיון שלהם מתיר הפצה!).
2. שמים תמונה ב-`thumbs/<שם>.jpg`.
3. מוסיפים אובייקט ל-`data/games.js` (`id`, `title`, `cat`, `src`, `thumb`, `desc`, `keys`, `author`, `license`, `repo`). `hot: true` מסמן את המשחק כ"חם".

## להעלות לאינטרנט (בחינם)

האתר הוא קבצים סטטיים בלבד: אפשר להעלות את כל התיקייה ל-**GitHub Pages**, **Netlify** או **Cloudflare Pages**.

## להרוויח כסף

משחקי GameMonetize מגיעים עם פרסומות משלהם. כדי לקבל חלק מההכנסות, נרשמים כ-publisher ב-GameMonetize או ב-GameDistribution
ומשתמשים בקוד ההטמעה שהם נותנים לאתר שלכם. שימו לב: iframe רגיל בלי חשבון publisher לא מכניס לכם כסף.

## מבנה הקבצים

```
index.html            דף יחיד (ניווט לפי #)
css/site.css          עיצוב
js/app.js             לוגיקה: רשת, קטגוריות, חיפוש, נגן, מועדפים
data/games.js         רשימת המשחקים המקומיים
data/external-games.js משחקי GameMonetize (נוצר ע"י הסקריפט)
games/                המשחקים עצמם
thumbs/               תמונות המשחקים
scripts/update-games.mjs  מושך משחקים מ-GameMonetize
```

## מקורות

- [GameDistribution — דוגמת הטמעה](https://github.com/GameDistribution/gd-embed-game)
- [MDN — הפצת משחקים](https://developer.mozilla.org/en-US/docs/Games/Publishing_games/Game_distribution)
- [Gamezop — הטמעת משחקי HTML5 באתר](https://business.gamezop.com/blog/how-to-embed-html5-games-in-website)
- [Gamezop — משחקי iframe](https://business.gamezop.com/blog/iframe-games)

## להופיע בגוגל (SEO)

- לכל משחק יש דף משלו: `play/<id>/` עם כותרת, תיאור ותמונה. הדפים נבנים ע"י `node scripts/build-pages.mjs`
  (להריץ אחרי כל `update-games.mjs`). הסקריפט גם יוצר `sitemap.xml` ו-`robots.txt`.
- רושמים את האתר ב-[Google Search Console](https://search.google.com/search-console) ושולחים את `https://playgogli.github.io/sitemap.xml`.

## להיטים מוכרים (GameDistribution)

`node scripts/update-gd.mjs` מוריד את הקטלוג הציבורי של GameDistribution ובוחר רשימה ידועה של להיטים מקוריים
(Drift Boss, Rooftop Snipers, סדרת Random, Moto X3M, Vex, Fireboy and Watergirl ועוד) ל-`data/gd-games.js`.
אחרי זה מריצים `node scripts/build-pages.mjs`. כדי להוסיף להיט — מוסיפים את שמו המדויק לרשימה `HITS` בסקריפט.
