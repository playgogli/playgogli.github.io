// רשת: חדרים עם קוד, חיבור ישיר בין דפדפנים (WebRTC דרך PeerJS).
// המארח (מי שיצר את החדר) מריץ את המשחק; כל השאר שולחים לו את המיקום והיריות שלהם.
const PREFIX = "gitelroyale-v1-";
const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function newCode() {
  let s = "";
  for (let i = 0; i < 5; i++) s += ALPHA[Math.floor(Math.random() * ALPHA.length)];
  return s;
}
export function cleanCode(s) { return String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5); }

// לבדיקות מקומיות: ?peer=local מתחבר לשרת PeerJS ב-localhost:9000
function peerOptions() {
  const q = new URLSearchParams(location.search);
  if (q.get("peer") === "local") return { host: "127.0.0.1", port: 9000, path: "/", secure: false, debug: 1 };
  return { debug: 1 };
}

export class Net {
  constructor(handlers) {
    this.h = handlers;          // onMessage(from, msg), onJoin(id), onLeave(id), onError(text), onOpen()
    this.peer = null; this.conns = new Map(); this.host = false; this.hostConn = null; this.code = null;
  }
  get Peer() {
    if (!window.Peer) throw new Error("ספריית הרשת לא נטענה");
    return window.Peer;
  }
  // יצירת חדר
  create(code = newCode(), tries = 0) {
    this.host = true; this.code = code;
    this.peer = new this.Peer(PREFIX + code, peerOptions());
    this.peer.on("open", () => this.h.onOpen?.(code));
    this.peer.on("connection", conn => {
      conn.on("open", () => {
        if (this.conns.size >= 9) { conn.send({ t: "full" }); setTimeout(() => conn.close(), 300); return; }
        this.conns.set(conn.peer, conn);
        this.h.onJoin?.(conn.peer);
      });
      conn.on("data", m => this.h.onMessage?.(conn.peer, m));
      conn.on("close", () => { if (this.conns.delete(conn.peer)) this.h.onLeave?.(conn.peer); });
      conn.on("error", () => { if (this.conns.delete(conn.peer)) this.h.onLeave?.(conn.peer); });
    });
    this.peer.on("error", e => {
      if (e.type === "unavailable-id" && tries < 4) { this.peer.destroy(); this.create(newCode(), tries + 1); return; }
      this.h.onError?.(errText(e));
    });
    // החיבור לשרת החדרים נפל: מנסים שוב כמה פעמים עם המתנה (המשחק עצמו ממשיך בחיבור הישיר)
    this.retries = 0;
    this.peer.on("disconnected", () => {
      if (!this.peer || this.peer.destroyed || this.retries >= 5) return;
      setTimeout(() => { try { this.retries++; this.peer?.reconnect(); } catch {} }, 1500 * (this.retries + 1));
    });
  }
  // הצטרפות לחדר
  join(code) {
    this.host = false; this.code = code;
    this.peer = new this.Peer(peerOptions());
    this.peer.on("open", id => {
      this.myId = id;
      const c = this.peer.connect(PREFIX + code, { reliable: true, serialization: "json" });
      this.hostConn = c;
      const timer = setTimeout(() => { if (!c.open) this.h.onError?.("לא הצלחנו להתחבר לחדר. בדקו את הקוד ונסו שוב."); }, 12000);
      c.on("open", () => { clearTimeout(timer); this.h.onOpen?.(code); });
      c.on("data", m => this.h.onMessage?.("host", m));
      c.on("close", () => this.h.onLeave?.("host"));
      c.on("error", () => this.h.onLeave?.("host"));
    });
    this.peer.on("error", e => this.h.onError?.(e.type === "peer-unavailable" ? "לא נמצא חדר עם הקוד הזה." : errText(e)));
  }
  send(m) { if (this.hostConn?.open) this.hostConn.send(m); }
  sendTo(id, m) { const c = this.conns.get(id); if (c?.open) c.send(m); }
  broadcast(m, except) { for (const [id, c] of this.conns) if (id !== except && c.open) c.send(m); }
  close() {
    try { this.peer?.destroy(); } catch {}
    this.peer = null; this.conns.clear(); this.hostConn = null;
  }
}

function errText(e) {
  const t = e?.type || "";
  if (t === "browser-incompatible") return "הדפדפן לא תומך במשחק ברשת.";
  if (t === "network" || t === "server-error" || t === "socket-error") return "אין חיבור לשרת החדרים. בדקו את האינטרנט ונסו שוב.";
  if (t === "unavailable-id") return "קוד החדר תפוס, נסו ליצור חדר חדש.";
  return "שגיאת רשת: " + (e?.message || t);
}
