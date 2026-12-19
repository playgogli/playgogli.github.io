// משחקים שמאוחסנים אצלנו באתר (קוד פתוח, עם רישיון שמתיר הפצה).
// כל משחק יושב בתיקייה games/<id>/ ונפתח בתוך iframe.
// כדי להוסיף משחק: מעתיקים את התיקייה שלו ל-games/ ומוסיפים כאן שורה.
window.GOGLI_GAMES = [
  {
    id: "gitelroyale",
    title: "GitelRoyale",
    cat: "יריות",
    src: "games/gitelroyale/index.html",
    thumb: "thumbs/gitelroyale.jpg",
    desc: "משחק יריות בגוף ראשון 5 נגד 5 בנמל גיטל — לבד נגד בוטים או אונליין עם חברים (חדר עם קוד). סיבובים, קניית נשקים, צלף, שריון ובוטים חכמים. ראשון ל-8 ניצחונות. משחק מקורי של גוגלי!",
    keys: "WASD תנועה · עכבר כיוון וירי · קליק ימני כוונת · R טעינה · B קנייה · Tab ניקוד · Ctrl כריעה",
    author: "gogli",
    license: "משחק מקורי של gogli",
    repo: "https://github.com/playgogli/playgogli.github.io/tree/main/games/gitelroyale",
    hot: true,
    featured: true
  },
  {
    id: "brainrotsafari",
    title: "Brainrot Safari 3D",
    cat: "הרפתקאות",
    src: "games/brainrotsafari/index.html",
    thumb: "thumbs/brainrotsafari.jpg",
    desc: "ספארי בתלת-ממד באיי ממתקים, טוסטרים, ניאון ועננים: מרדימים בריינרוטים מצחיקים עם רובה השינה, תופסים אותם לגן החיות, משדרגים ופותחים איים חדשים. 21 יצורים מקוריים לאסוף!",
    keys: "WASD תנועה · קליק לנעילת העכבר וירי · 1 רובה · B תיק · רווח קפיצה · Esc סגירה · בנייד: ג'ויסטיק וכפתור ירי",
    author: "gogli",
    license: "משחק מקורי של gogli",
    repo: "https://github.com/playgogli/playgogli.github.io/tree/main/games/brainrotsafari",
    hot: true
  },
  {
    id: "neondrift",
    title: "Neon Drift",
    cat: "מרוצים",
    src: "games/neondrift/index.html",
    thumb: "thumbs/neondrift.jpg",
    desc: "מרוץ דריפט ניאון מלמעלה: דריפטים ממלאים את הניטרו, ניטרו מנצח מרוצים. 3 יריבים, 3 הקפות ו-3 מסלולים שנפתחים. משחק מקורי של גוגלי!",
    keys: "חיצים או WASD · רווח דריפט · Shift ניטרו · בנייד: כפתורים על המסך",
    author: "gogli",
    license: "משחק מקורי של gogli",
    repo: "https://github.com/playgogli/playgogli.github.io/tree/main/games/neondrift",
    hot: true
  },
  {
    id: "gravityflip",
    title: "Gravity Flip",
    cat: "קליל",
    src: "games/gravityflip/index.html",
    thumb: "thumbs/gravityflip.jpg",
    desc: "אין קפיצות — רק היפוך כוח המשיכה בין הרצפה לתקרה. חורים, קוצים ומסורים, והמהירות רק עולה. כמה רחוק תגיעו? משחק מקורי של גוגלי!",
    keys: "רווח, חץ למעלה, קליק או נגיעה במסך — היפוך",
    author: "gogli",
    license: "משחק מקורי של gogli",
    repo: "https://github.com/playgogli/playgogli.github.io/tree/main/games/gravityflip",
    hot: true
  },
  {
    id: "sumoblobs",
    title: "Sumo Blobs",
    cat: "שני שחקנים",
    src: "games/sumoblobs/index.html",
    thumb: "thumbs/sumoblobs.jpg",
    desc: "קרב סומו בין בלובים של ג'לי על זירה שמתכווצת. דוחפים את היריב החוצה, תופסים בונוסים — ראשון ל-5. נגד המחשב או 2 שחקנים על מקלדת אחת. משחק מקורי של גוגלי!",
    keys: "ורוד: WASD + רווח לדאש · ירוק: חיצים + Enter · בנייד: ג'ויסטיק וכפתור דאש",
    author: "gogli",
    license: "משחק מקורי של gogli",
    repo: "https://github.com/playgogli/playgogli.github.io/tree/main/games/sumoblobs",
    hot: true
  },
  {
    id: "2048",
    title: "2048",
    cat: "חשיבה",
    src: "games/2048/index.html",
    thumb: "thumbs/2048.jpg",
    desc: "מחליקים אריחים עם החיצים. שני אריחים עם אותו מספר מתאחדים. מגיעים ל-2048?",
    keys: "חיצים במקלדת או החלקה באצבע",
    author: "Gabriele Cirulli",
    license: "MIT",
    repo: "https://github.com/gabrielecirulli/2048",
    hot: true
  },
  {
    id: "hextris",
    title: "Hextris",
    cat: "חשיבה",
    src: "games/hextris/index.html",
    thumb: "thumbs/hextris.jpg",
    desc: "מסובבים משושה ותופסים בלוקים צבעוניים. שלושה באותו צבע נעלמים.",
    keys: "חץ ימינה ושמאלה, או לחיצה על צידי המסך",
    author: "Hextris team",
    license: "GPL-3.0",
    repo: "https://github.com/Hextris/hextris",
    hot: true
  },
  {
    id: "clumsy-bird",
    title: "Clumsy Bird",
    cat: "אקשן",
    src: "games/clumsy-bird/index.html",
    thumb: "thumbs/clumsy-bird.jpg",
    desc: "ציפור מגושמת מנסה לעבור בין צינורות. כל לחיצה מעיפה אותה למעלה.",
    keys: "רווח, קליק או נגיעה",
    author: "Ellison Leão",
    license: "GPL-3.0",
    repo: "https://github.com/ellisonleao/clumsy-bird"
  },
  {
    id: "breakout",
    title: "Breakout",
    cat: "קלאסי",
    src: "games/breakout/index.html",
    thumb: "thumbs/breakout.jpg",
    desc: "שוברים קירות של לבנים עם כדור ומחבט. עשרות שלבים.",
    keys: "חיצים או עכבר, רווח לשחרור הכדור",
    author: "Jake Gordon",
    license: "MIT",
    repo: "https://github.com/jakesgordon/javascript-breakout"
  },
  {
    id: "racer",
    title: "Racer",
    cat: "מרוצים",
    src: "games/racer/v4.final.html",
    thumb: "thumbs/racer.jpg",
    desc: "מרוץ פסאודו-תלת-ממדי בכביש מתפתל עם גבעות ומכוניות.",
    keys: "חיצים לנהיגה",
    author: "Jake Gordon",
    license: "MIT",
    repo: "https://github.com/jakesgordon/javascript-racer",
    hot: true
  },
  {
    id: "onslaught",
    title: "Onslaught! Arena",
    cat: "אקשן",
    src: "games/onslaught/index.html",
    thumb: "thumbs/onslaught.jpg",
    desc: "זירה מימי הביניים: גלים של מפלצות, נשקים חדשים ושורדים כמה שיותר.",
    keys: "WASD לתנועה, חיצים לירי",
    author: "Lost Decade Games",
    license: "GPL",
    repo: "https://github.com/lostdecade/onslaught_arena"
  },
  {
    id: "avabranch",
    title: "Avabranch",
    cat: "אקשן",
    src: "games/avabranch/index.html",
    thumb: "thumbs/avabranch.jpg",
    desc: "קו שמתפצל לעוד ועוד ענפים. מתחמקים מהבלוקים הנופלים.",
    keys: "חיצים ימינה ושמאלה, רווח לפיצול",
    author: "Zolmeister",
    license: "MIT",
    repo: "https://github.com/Zolmeister/avabranch"
  },
  {
    id: "adarkroom",
    title: "A Dark Room",
    cat: "הרפתקאות",
    src: "games/adarkroom/index.html",
    thumb: "thumbs/adarkroom.jpg",
    desc: "חדר חשוך ומדורה. משחק טקסט מינימליסטי שהופך להרפתקה שלמה.",
    keys: "עכבר",
    author: "Doublespeak Games",
    license: "MPL-2.0",
    repo: "https://github.com/doublespeakgames/adarkroom"
  }
];

// משחקים מרשת הפצה (GameMonetize). הקובץ data/external-games.js
// נוצר ע"י הסקריפט scripts/update-games.mjs. אם הוא לא קיים, הרשימה ריקה.
window.GOGLI_EXTERNAL = window.GOGLI_EXTERNAL || [];
