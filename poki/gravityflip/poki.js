// Poki SDK wrapper — the game works the same with or without the SDK.
// https://sdk.poki.com/  (gameLoadingFinished / gameplayStart / gameplayStop / commercialBreak)
window.Poki = (() => {
  let ready = false, playing = false;
  const sdk = () => window.PokiSDK;
  const boot = new Promise(res => {
    const s = document.createElement("script");
    s.src = "https://game-cdn.poki.com/scripts/v2/poki-sdk.js";
    s.onload = () => sdk().init().then(() => { ready = true; res(); }).catch(() => { ready = true; res(); });
    s.onerror = () => res();                       // no SDK (e.g. ad blocker or another site): play normally
    document.head.appendChild(s);
  });
  return {
    loaded() { boot.then(() => { if (ready) sdk().gameLoadingFinished(); }); },
    start() { if (playing) return; playing = true; if (ready) sdk().gameplayStart(); },
    stop() { if (!playing) return; playing = false; if (ready) sdk().gameplayStop(); },
    // ad break at a natural pause (before a new run / match). mute() and unmute() control the game audio.
    breakThen(mute, unmute) {
      return boot.then(() => {
        if (!ready) return;
        mute();
        const done = () => unmute();
        return Promise.race([sdk().commercialBreak(), new Promise(r => setTimeout(r, 30000))]).then(done, done);
      });
    },
  };
})();
