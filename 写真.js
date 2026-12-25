/** 販売と品物の写真。見せる所(photoView)と、管理で付ける所(photoBox) */
"use strict";

var PHOTOS = {}, photoWait = []; // PHOTOS[番号]=写真を待つ約束(開いている間だけ覚える)

function loadPhoto(id) {
  if (!PHOTOS[id]) {
    PHOTOS[id] = new Promise(function (ok, ng) {
      photoWait.push({ id: id, ok: ok, ng: ng });
      if (photoWait.length === 1) setTimeout(fetchPhotos, 0); // 同じ画面の分をまとめて頼む
    });
    PHOTOS[id].catch(function () { delete PHOTOS[id]; });
  }
  return PHOTOS[id];
}
async function fetchPhotos() {
  var list = photoWait; photoWait = [];
  for (var i = 0; i < list.length; i += 3) {
    var part = list.slice(i, i + 3), got = {};
    try { got = (await Net.send("photos", { ids: part.map(function (x) { return x.id; }) })).photos || {}; } catch (e) { /* 下で「開けない」と出す */ }
    part.forEach(function (x) { if (got[x.id]) x.ok(got[x.id]); else x.ng(new Error("写真がありません")); });
  }
}
/** 写真。押すと大きく出る */
function photoView(id, name) {
  if (!id) return null;
  var src = "", el = h("button", { type: "button", class: "photo", "aria-label": name + "の写真を大きく見る", onclick: function () {
    if (!src) return show();
    cover(h("img", { class: "photo-big", src: src, alt: name + "の写真" }), button("閉じる", function () { cover(); }, "main"));
  } });
  function show() {
    el.textContent = "写真を開いています…";
    loadPhoto(id).then(function (s) { src = s; el.replaceChildren(h("img", { src: s, alt: name + "の写真" })); },
      function () { el.textContent = "写真を開けませんでした。押すと、もう一度開きます"; });
  }
  show();
  return el;
}

/** スマホの写真は大きいので、送る前に小さなJPEGにする */
function shrinkPhoto(blob, sizes, limit) {
  return new Promise(function (ok, ng) {
    var img = new Image(), url = URL.createObjectURL(blob);
    img.onerror = function () { URL.revokeObjectURL(url); ng(new Error("読めない写真")); };
    img.onload = function () {
      URL.revokeObjectURL(url);
      sizes = sizes || [1000, 800, 600, 400];
      var marks = [0.82, 0.68, 0.5];
      for (var i = 0; i < sizes.length; i++) for (var j = 0; j < marks.length; j++) {
        var rate = Math.min(1, sizes[i] / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas"), g = c.getContext("2d");
        c.width = Math.max(1, Math.round(img.naturalWidth * rate)); c.height = Math.max(1, Math.round(img.naturalHeight * rate));
        g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); // 透明な所は白に
        g.drawImage(img, 0, 0, c.width, c.height);
        var data = c.toDataURL("image/jpeg", marks[j]);
        if (data.length <= (limit || 175000)) return ok(data);
      }
      ng(new Error("小さくできない写真"));
    };
    img.src = url;
  });
}
/** 写真を1枚付ける欄。選ぶ・貼り付ける・外す。番号は read() で読む */
function photoBox(label, now) {
  var id = now || "", file = h("input", { type: "file", accept: "image/*", hidden: true, "aria-label": label }), box = h("div");
  function say(text) { cover(h("p", { class: "big" }, text), button("わかりました", function () { cover(); }, "main")); }
  function take(blob) {
    if (!blob) return;
    cover(h("p", { class: "big" }, "写真を準備しています…"));
    shrinkPhoto(blob).then(function (data) {
      act("adminPhoto", { data: data }, function (r) { id = r.photo; PHOTOS[id] = Promise.resolve(data); show(); });
    }, function () { say("この写真は読めませんでした。別の写真で試してください。"); });
  }
  async function paste() {
    var blob = null;
    try {
      var items = await navigator.clipboard.read();
      for (var i = 0; i < items.length && !blob; i++) {
        var type = items[i].types.filter(function (t) { return /^image\//.test(t); })[0];
        if (type) blob = await items[i].getType(type);
      }
    } catch (e) { return say("貼り付けられませんでした。「写真を選ぶ」から選んでください。パソコンでは、このボタンを押した後に Ctrl と V でも貼れます。"); }
    if (blob) take(blob); else say("コピーした写真がありません。写真をコピーしてから押してください。");
  }
  function show() {
    box.replaceChildren.apply(box, [
      id && photoView(id, label),
      button(id ? "ほかの写真にする" : "写真を選ぶ", function () { file.click(); }),
      navigator.clipboard && navigator.clipboard.read && button("写真を貼り付ける", paste),
      id && button("写真を外す", function () { id = ""; show(); }, "warn"),
    ].filter(Boolean));
  }
  file.addEventListener("change", function () { take(file.files[0]); file.value = ""; });
  var el = h("div", { class: "field", role: "group", "aria-label": label }, h("span", {}, label), file, box);
  el.addEventListener("paste", function (e) {
    var f = Array.prototype.filter.call((e.clipboardData && e.clipboardData.files) || [], function (x) { return /^image\//.test(x.type); })[0];
    if (f) { e.preventDefault(); take(f); }
  });
  show();
  el.read = function () { return id; };
  return el;
}
