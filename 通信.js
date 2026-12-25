/** LINEのログインと、サーバーとのやり取り */
var Net = (function () {
  "use strict";
  var WAITS = [1000, 2000, 4000]; // 送り直すまでの時間(3回まで)
  var BIG = { adminLibAdd: true, libFile: true }; // 大きなファイルのやり取りは長く待つ
  var key = "";

  function keep(name, value) {
    try {
      if (value === undefined) return sessionStorage.getItem(name) || "";
      sessionStorage.setItem(name, value);
    } catch (e) { /* 保存できない端末では覚えない */ }
    return "";
  }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms * (window.PORTAL.waitRate === undefined ? 1 : window.PORTAL.waitRate)); }); }
  function fail(message, code) { var e = new Error(message); e.code = code; return e; }

  /** 案内のリンクに付いている合い鍵 */
  function readKey() {
    var q = new URLSearchParams(location.search), state = q.get("liff.state") || "";
    var k = q.get("k") || new URLSearchParams(state.slice(state.indexOf("?") + 1)).get("k") || "";
    if (k) keep("k", k);
    return k || keep("k");
  }

  async function init() {
    if (window.PORTAL.demo) return true;
    if (!window.PORTAL.liffId || !window.PORTAL.api) throw fail("ただいま準備中です", "ng");
    await liff.init({ liffId: window.PORTAL.liffId });
    key = readKey();
    if (liff.isLoggedIn()) return true;
    liff.login({ redirectUri: location.href });
    return false; // LINEの画面へ移る
  }

  /** IDトークンは1時間で切れる。1回だけログインし直し、だめなら開き直してもらう(くり返さない) */
  function relogin() {
    if (Date.now() - Number(keep("relogin") || 0) < 60000) {
      throw fail("LINEの確認の期限が切れました。いちど閉じて、LINEから開き直してください", "ng");
    }
    keep("relogin", String(Date.now()));
    liff.logout();
    if (liff.isInClient()) location.reload(); else liff.login({ redirectUri: location.href });
    return new Promise(function () {}); // 画面が開き直るのを待つ
  }

  async function post(body, wait) {
    if (window.PORTAL.demo) return window.PORTAL.demo(body);
    var stop = new AbortController(), timer = setTimeout(function () { stop.abort(); }, wait);
    try {
      var res = await fetch(window.PORTAL.api, { method: "POST", body: body, signal: stop.signal });
      return await res.text();
    } finally { clearTimeout(timer); }
  }

  /** 送る。通信の失敗と混み合いは自動で3回まで送り直す(同じ回答を2回送っても1件のまま) */
  async function send(action, data) {
    for (var i = 0; ; i++) {
      var r = null;
      try {
        var token = window.PORTAL.demo ? "demo" : liff.getIDToken();
        r = JSON.parse(await post(JSON.stringify(Object.assign({ action: action, idToken: token, key: key }, data)), BIG[action] ? 240000 : 40000));
      } catch (e) { r = null; }
      if (r && r.ok) return r;
      if (r && r.code === "token") return relogin();
      if (r && r.code !== "busy") throw fail(r.message, r.code);
      if (i >= WAITS.length) throw fail("うまく送れませんでした。もう一度押してください", "retry");
      await sleep(WAITS[i]);
    }
  }

  return { init: init, send: send };
})();
