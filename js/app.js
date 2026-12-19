{
  const LOCAL = window.GOGLI_GAMES || [];
  const HITS = window.GOGLI_HITS || [];               // להיטים מוכרים (Playgama)
  const EXT = [...HITS, ...(window.GOGLI_PLAYGAMA || []), ...(window.GOGLI_EXTERNAL || [])];
  const ALL = [...LOCAL, ...EXT];
  const byId = Object.fromEntries(ALL.map(g => [g.id, g]));
  const $ = s => document.querySelector(s);
  const view = $("#view");
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const COLORS = ["#ff4f6d", "#2f6bff", "#00b383", "#ff9f1c", "#8a5cff", "#00a6c8"];

  // ---- שמירה מקומית: משחקים אחרונים ומועדפים ----
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem("gogli:" + k)) || []; } catch { return []; } },
    set(k, v) { try { localStorage.setItem("gogli:" + k, JSON.stringify(v)); } catch {} }
  };
  const recent = () => store.get("recent").filter(id => byId[id]);
  const favs = () => store.get("favs").filter(id => byId[id]);
  const pushRecent = id => store.set("recent", [id, ...recent().filter(x => x !== id)].slice(0, 12));
  const toggleFav = id => { const f = favs(); store.set("favs", f.includes(id) ? f.filter(x => x !== id) : [id, ...f]); };

  const cats = [...new Set(ALL.map(g => g.cat))];

  // ---- רכיבים ----
  const thumb = g => g.thumb
    ? `<img src="${esc(g.thumb)}" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'ph',textContent:this.dataset.t,style:'background:'+this.dataset.c}))" data-t="${esc(g.title[0])}" data-c="${COLORS[g.title.length % COLORS.length]}">`
    : `<div class="ph" style="background:${COLORS[g.title.length % COLORS.length]}">${esc(g.title[0])}</div>`;
  // לכל משחק יש דף אמיתי (play/<id>/) — ככה גוגל יכול למצוא ולהציג כל משחק בנפרד
  const link = g => `play/${encodeURIComponent(g.id)}/`;
  const tile = (g, big) => `<a class="tile${big ? " big" : ""}" href="${link(g)}" title="${esc(g.title)}">
      ${thumb(g)}${g.hot ? '<i class="tag">חם</i>' : ""}<span>${esc(g.title)}</span></a>`;
  const row = (title, list, note = "", bigFirst = false) => list.length ? `<section class="row"><h2>${esc(title)}${note ? ` <small>${note}</small>` : ""}</h2>
      <div class="grid">${list.map((g, i) => tile(g, bigFirst && i % 7 === 0)).join("")}</div></section>` : "";

  function renderCats(active) {
    $("#cats").innerHTML = [`<a href="#" aria-current="${!active}">הכל</a>`,
      ...cats.map(c => `<a href="#cat/${encodeURIComponent(c)}" aria-current="${c === active}">${esc(c)}</a>`)].join("");
  }

  // ---- דפים ----
  function home() {
    renderCats(null);
    // קודם המשחקים המקוריים של גוגלי, אחריהם הבחירות מהרשת
    const mine = LOCAL.filter(g => g.author === "gogli");
    const hot = [...mine, ...HITS.filter(g => g.hot), ...EXT.filter(g => g.hot && !g.hit), ...LOCAL.filter(g => g.hot && g.author !== "gogli")];
    const feat = ALL.find(g => g.featured) || hot[Math.floor(Date.now() / 864e5) % (hot.length || 1)] || ALL[0];
    const r = recent().map(id => byId[id]);
    const f = favs().map(id => byId[id]);
    view.innerHTML = `<div class="wrap">
      <div class="hero">
        <div>
          <h1>גוגלי — משחקים בחינם.<br>לוחצים ומשחקים.</h1>
          <p>גוגלי (gogli) הוא אתר משחקים עם ${ALL.length} משחקים חינמיים — מרוצים, יריות, ספורט, משחקי שני שחקנים ועוד — שרצים ישר בדפדפן — במחשב, בטאבלט ובטלפון. בלי הורדות ובלי הרשמה.</p>
          <a class="btn" href="${link(feat)}">שחקו ב-${esc(feat.title)}</a>
          <a class="btn ghost" href="#random">משחק אקראי</a>
        </div>
        <a class="feature" href="${link(feat)}">${thumb(feat)}<b>${esc(feat.title)}</b></a>
      </div>
      ${row("המשכתם לשחק", r)}
      ${row("המועדפים שלכם", f)}
      ${row("חם עכשיו", [...hot, ...ALL.filter(g => !g.hot)].slice(0, 36), "", true)}
      ${row("להיטים מוכרים", HITS.slice(0, 18), HITS.length > 18 ? `<a href="#hits">לכל ${HITS.length} הלהיטים ←</a>` : "")}
      ${cats.map(c => { const l = ALL.filter(g => g.cat === c); return row(c, l.slice(0, 12), l.length > 12 ? `<a href="#cat/${encodeURIComponent(c)}">לכל ${l.length} המשחקים ←</a>` : ""); }).join("")}
      ${EXT.length ? "" : `<section class="row"><div class="empty">רוצים מאות משחקים נוספים? הריצו <code>node scripts/update-games.mjs</code> כדי למשוך משחקים מ-GameMonetize. <a href="#about">הסבר מלא</a>.</div></section>`}
    </div>`;
  }

  function category(c) {
    renderCats(c);
    const list = ALL.filter(g => g.cat === c);
    view.innerHTML = `<div class="wrap">${row("משחקי " + c, list, `${list.length} משחקים`, true) || `<p class="empty">אין משחקים בקטגוריה הזו.</p>`}</div>`;
  }

  function search(q) {
    renderCats(null);
    const t = q.trim().toLowerCase();
    const list = ALL.filter(g => (g.title + " " + g.cat + " " + (g.desc || "")).toLowerCase().includes(t));
    view.innerHTML = `<div class="wrap">${list.length ? row(`תוצאות עבור "${q}"`, list, `${list.length} משחקים`)
      : `<section class="row"><div class="empty">לא מצאנו משחק בשם "${esc(q)}". נסו מילה אחרת, או <a href="#">חזרו לכל המשחקים</a>.</div></section>`}</div>`;
  }

  const ICON = {
    full: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
    heart: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11z"/></svg>',
    reload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5"/></svg>'
  };

  function game(id) {
    const g = byId[id];
    if (!g) return notFound();
    renderCats(g.cat);
    document.title = `${g.title} — שחקו בחינם בגוגלי (gogli)`;
    const more = [...ALL.filter(x => x.cat === g.cat && x.id !== g.id), ...ALL.filter(x => x.cat !== g.cat)].slice(0, 10);
    const fav = favs().includes(g.id);
    view.innerHTML = `<div class="wrap"><div class="play">
      <div>
        <div class="stage">
          <div class="frame" id="frame">
            <div class="cover" style="background-image:url('${esc(g.thumb || "")}')">
              ${thumb(g)}
              <h1>${esc(g.title)}</h1>
              <button class="btn" id="start">▶ שחקו עכשיו</button>
            </div>
          </div>
          <div class="bar">
            <h2>${esc(g.title)}</h2>
            <button class="icon" id="fav" aria-pressed="${fav}" aria-label="הוספה למועדפים">${ICON.heart}</button>
            <button class="icon" id="reload" aria-label="התחלה מחדש">${ICON.reload}</button>
            <button class="icon" id="full" aria-label="מסך מלא">${ICON.full}</button>
          </div>
        </div>
        <div class="info">
          <h3>על המשחק</h3><p>${esc(g.desc)}</p>
          ${g.keys ? `<h3>איך משחקים</h3><p>${esc(g.keys)}</p>` : ""}
          <p class="credit">יוצר: ${esc(g.author)} · רישיון: ${esc(g.license)} · <a href="${esc(g.repo)}" target="_blank" rel="noopener">מקור המשחק</a></p>
        </div>
      </div>
      <aside class="side"><h2>עוד משחקים</h2><div class="grid">${more.map(x => tile(x)).join("")}</div></aside>
    </div></div>`;

    const frame = $("#frame");
    const start = () => {
      pushRecent(g.id);
      frame.innerHTML = `<iframe src="${esc(g.src)}" title="${esc(g.title)}" allow="autoplay; fullscreen; gamepad; accelerometer; gyroscope" allowfullscreen></iframe>`;
      frame.querySelector("iframe").focus();
    };
    $("#start").onclick = start;
    $("#reload").onclick = start;
    $("#full").onclick = () => {
      if (!frame.querySelector("iframe")) start();
      (frame.requestFullscreen || frame.webkitRequestFullscreen)?.call(frame)?.catch?.(() => {});
    };
    $("#fav").onclick = e => { toggleFav(g.id); e.currentTarget.setAttribute("aria-pressed", favs().includes(g.id)); };
  }

  function about() {
    renderCats(null);
    view.innerHTML = `<div class="wrap"><article class="page">
      <h1>איך gogli עובד</h1>
      <p>gogli בנוי כמו אתרי המשחקים הגדולים: האתר עצמו הוא רק "חלון ראווה" — רשימה, חיפוש וקטגוריות — וכל משחק נפתח בתוך מסגרת (iframe) בדף שלו. ככה אפשר להוסיף מאות משחקים בלי לכתוב אף משחק בעצמנו.</p>
      <h2>מאיפה המשחקים</h2>
      <ul>
        <li><b>משחקים שיושבים אצלנו</b> — המשחקים המקוריים של gogli ומשחקי קוד פתוח מ-GitHub שהרישיון שלהם מתיר הפצה. הקבצים בתיקייה <code>games/</code>, והרשימה ב-<code>data/games.js</code>.</li>
        <li><b>Playgama</b> — להיטים ומשחקים פופולריים, מוטמעים עם מזהה השותף של gogli. הרשימה ב-<code>data/playgama.js</code> (נוצרת ע"י <code>scripts/update-playgama.mjs</code>).</li>
        <li><b>GameMonetize</b> — עוד מאות משחקי HTML5 שאתרים מורשים להטמיע בחינם. הרשימה ב-<code>data/external-games.js</code> (נוצרת ע"י <code>scripts/update-games.mjs</code>).</li>
      </ul>
      <p>משחקי Playgama ו-GameMonetize נשארים על השרתים של הרשתות, ואנחנו רק מציגים אותם.</p>
      <h2>להוסיף משחקים מ-GameMonetize</h2>
      <ol>
        <li>מתקינים <a href="https://nodejs.org" target="_blank" rel="noopener">Node.js</a> (גרסה 18 ומעלה).</li>
        <li>בתיקיית האתר מריצים: <code>node scripts/update-games.mjs 150</code></li>
        <li>מרעננים את האתר — המשחקים החדשים מופיעים בקטגוריות.</li>
      </ol>
      <h2>להעלות לאינטרנט</h2>
      <p>האתר הוא קבצים סטטיים בלבד, אז אפשר להעלות אותו בחינם ל-GitHub Pages, Netlify או Cloudflare Pages — פשוט מעלים את כל התיקייה.</p>
      <h2>כסף מפרסומות</h2>
      <p>Poki מרוויחה מפרסומות שמוצגות בתוך המשחקים. אצלנו, משחקי Playgama מוטמעים עם מזהה השותף של gogli, כך שחלק מההכנסות מהפרסומות שלהם נזקף לחשבון השותף. משחקי GameMonetize מגיעים עם פרסומות משלהם, ובלי חשבון publisher שם הם לא מכניסים לנו כסף.</p>
    </article></div>`;
  }

  function credits() {
    renderCats(null);
    view.innerHTML = `<div class="wrap"><article class="page">
      <h1>קרדיטים ורישיונות</h1>
      <p>האתר נוצר ומנוהל ע"י נבו גיטלמן ואיב גיטלמן. לפניות: <a href="mailto:shulathedog@muse.ai">shulathedog@muse.ai</a>.</p>
      <p>כל המשחקים באתר שייכים ליוצרים שלהם. משחקי קוד פתוח מופצים לפי הרישיון המקורי שלהם, וקובץ הרישיון נמצא בתיקייה של כל משחק.</p>
      <table><thead><tr><th>משחק</th><th>יוצר</th><th>רישיון</th></tr></thead><tbody>
      ${LOCAL.map(g => `<tr><td><a href="${link(g)}">${esc(g.title)}</a></td><td><a href="${esc(g.repo)}" target="_blank" rel="noopener">${esc(g.author)}</a></td><td>${esc(g.license)}</td></tr>`).join("")}
      </tbody></table>
      ${(() => {
        const pg = EXT.filter(g => g.author === "Playgama").length, gm = EXT.filter(g => g.author === "GameMonetize").length;
        const parts = [];
        if (pg) parts.push(`${pg} משחקים מ-<a href="https://playgama.com" target="_blank" rel="noopener">Playgama</a>`);
        if (gm) parts.push(`${gm} משחקים מ-<a href="https://gamemonetize.com" target="_blank" rel="noopener">GameMonetize</a>`);
        return parts.length ? `<p>בנוסף מוטמעים באתר ${parts.join(" ו-")}. המשחקים האלה נשארים על השרתים של הרשתות, ואנחנו רק מציגים אותם.</p>` : "";
      })()}
    </article></div>`;
  }

  function team() {
    renderCats(null);
    view.innerHTML = `<div class="wrap"><article class="page">
      <h1>מי אנחנו</h1>
      <p>gogli הוא אתר משחקים חינמיים בדפדפן, שנוצר ומנוהל ע"י <b>נבו גיטלמן</b> ו<b>איב גיטלמן</b> — הבעלים של האתר.</p>
      <h2>יצירת קשר</h2>
      <p>לכל פנייה, שאלה, הצעה למשחק או בקשה להסרת משחק, כתבו לסוכן שאחראי על הפניות:</p>
      <p><a class="btn" href="mailto:shulathedog@muse.ai">shulathedog@muse.ai</a></p>
      <p>הכתובת: <code>shulathedog@muse.ai</code></p>
      <h2>על המשחקים</h2>
      <p>המשחקים באתר שייכים ליוצרים שלהם. פרטים על כל משחק ורישיון נמצאים בדף <a href="#credits">קרדיטים ורישיונות</a>.</p>
    </article></div>`;
  }

  function notFound() {
    renderCats(null);
    view.innerHTML = `<div class="wrap"><section class="row"><div class="empty">המשחק הזה לא נמצא. <a href="#">לכל המשחקים</a></div></section></div>`;
  }

  // ---- ניתוב: דפי משחק אמיתיים (play/<id>/) או לפי ה-hash ----
  function route() {
    document.title = "גוגלי gogli — משחקים בחינם | אתר משחקים אונליין";
    const h = decodeURIComponent(location.hash.slice(1));
    const page = location.pathname.match(/\/play\/([^/]+)\/?$/);
    if (!h && page) { game(decodeURIComponent(page[1])); scrollTo(0, 0); return; }
    if (h === "random") { location.replace("#game/" + encodeURIComponent(ALL[Math.floor(Math.random() * ALL.length)].id)); return; }
    if (h.startsWith("game/")) game(h.slice(5));
    else if (h.startsWith("cat/")) category(h.slice(4));
    else if (h.startsWith("search/")) search(h.slice(7));
    else if (h === "about") about();
    else if (h === "credits") credits();
    else if (h === "team") team();
    else if (h === "hits") { renderCats(null); view.innerHTML = `<div class="wrap">${row("להיטים מוכרים", HITS, `${HITS.length} משחקים`, true)}</div>`; }
    else home();
    scrollTo(0, 0);
  }

  $("#searchForm").addEventListener("submit", e => {
    e.preventDefault();
    const q = $("#q").value.trim();
    location.hash = q ? "search/" + encodeURIComponent(q) : "";
  });
  let t;
  $("#q").addEventListener("input", e => {
    clearTimeout(t);
    t = setTimeout(() => { const q = e.target.value.trim(); if (q.length > 1) location.hash = "search/" + encodeURIComponent(q); }, 300);
  });
  addEventListener("hashchange", route);
  route();
}
