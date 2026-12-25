/** 保存のページ。10分だけ使える引換券(URLの#の後ろ)で集計表を受け取る */
(async function () {
  "use strict";
  var app = document.getElementById("app");
  function el(tag, text, cls) { var e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; }
  var r = null;
  try {
    var res = await fetch(window.PORTAL.api, { method: "POST", body: JSON.stringify({ action: "export", ticket: location.hash.slice(1) }) });
    r = JSON.parse(await res.text());
  } catch (e) { r = { ok: false, message: "うまく開けませんでした。電波の良い所で、もう一度開いてください" }; }
  if (!r.ok) { app.replaceChildren(el("div", r.message, "ng")); return; }
  function button(label, ext) {
    var b = el("button", label, "btn main"); b.type = "button";
    b.addEventListener("click", function () { Out.save(r.table, ext); });
    return b;
  }
  app.replaceChildren(el("h1", r.table.name), el("p", "注文状況集計表を保存します。"), button("Excelで保存", "xlsx"), button("PDFで保存", "pdf"),
    el("p", "保存した後は、この画面を閉じてLINEに戻ってください。", "sub"));
})();
