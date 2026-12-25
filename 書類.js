/** 書庫の資料を開くページ。10分だけ使える引換券(URLの#の後ろ)で1件受け取る */
(async function () {
  "use strict";
  var app = document.getElementById("app");
  function el(tag, text, cls) { var e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; }
  var r = null;
  try {
    var res = await fetch(window.PORTAL.api, { method: "POST", body: JSON.stringify({ action: "libGet", ticket: location.hash.slice(1) }) });
    r = JSON.parse(await res.text());
  } catch (e) { r = { ok: false, message: "うまく開けませんでした。電波の良い所で、もう一度開いてください" }; }
  if (!r.ok) { app.replaceChildren(el("div", r.message, "ng")); return; }
  var bin = atob(r.data), bytes = new Uint8Array(bin.length);
  for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  var url = URL.createObjectURL(new Blob([bytes], { type: r.type }));
  function link(label, save) { var a = el("a", label, "btn" + (save && r.kind === "pdf" ? "" : " main")); a.href = url; if (save) a.download = r.name; return a; }
  var out = [el("h1", r.title)];
  if (r.kind === "jpg") { var img = document.createElement("img"); img.src = url; img.alt = r.title; img.className = "photo-big"; out.push(img); }
  if (r.kind === "pdf") out.push(link("開く"));
  out.push(link("この端末に保存する", true), el("p", "見終わったら、この画面を閉じてLINEに戻ってください。", "sub"));
  app.replaceChildren.apply(app, out);
})();
