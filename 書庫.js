/** これまでの配布資料(書庫)。みんなは見るだけ、管理の人は入れる・直す・消す */
"use strict";

var LIB = { items: null };
var LIB_KINDS = { pdf: "PDF", jpg: "写真", docx: "Word", doc: "Word", xlsx: "Excel", xls: "Excel", pptx: "PowerPoint", ppt: "PowerPoint" };
var LIB_MB = 10;

function libraryCard() {
  return S.data.canLibrary && h("button", { type: "button", class: "btn left card", onclick: function () { openLibrary("library"); } },
    h("b", {}, "これまでの配布資料（書庫）"), h("span", {}, "過去の書類と写真を見る"));
}
function openLibrary(to) { act("library", {}, function (r) { LIB.items = r.items; go(to); }); }
/** 内容ごとにまとめる。[内容, 資料たち]。名前の順 */
function libGroups() {
  var map = {};
  LIB.items.forEach(function (x) { (map[x.group] = map[x.group] || []).push(x); });
  return Object.keys(map).sort(function (a, b) { return a.localeCompare(b, "ja"); }).map(function (g) { return [g, map[g]]; });
}
function libYear(y) { return y ? y + "年" + (y > 2018 ? "（令和" + (y > 2019 ? y - 2018 : "元") + "年）" : y > 1988 ? "（平成" + (y > 1989 ? y - 1988 : "元") + "年）" : y > 1925 ? "（昭和" + (y - 1925) + "年）" : "") : "年の分からない物"; }
function libSize(n) { return n >= 1048576 ? (n / 1048576).toFixed(1) + "MB" : Math.max(1, Math.round(n / 1024)) + "KB"; }

SCREENS.library = function () {
  var list = libGroups();
  return [h("h1", {}, "これまでの配布資料（書庫）"),
    list.length ? [h("p", {}, "見たい内容を押してください。"), list.map(function (g) {
      return h("button", { type: "button", class: "btn left card", onclick: function () { go("libGroup", { group: g[0] }); } }, h("b", {}, g[0]), tag(g[1].length + "件", "off"));
    })] : h("p", {}, "資料は、まだありません。")];
};
function libCard(x, onclick) {
  var pic = x.thumb && h("img", { class: "thumb", alt: "" });
  if (pic) loadPhoto(x.thumb).then(function (s) { pic.src = s; }, function () { pic.remove(); });
  return h("button", { type: "button", class: "btn left card lib", onclick: onclick }, h("b", {}, x.title), pic, h("span", {}, (LIB_KINDS[x.kind] || "") + "　" + libSize(x.size)));
}
SCREENS.libGroup = function (p) {
  var last = null, out = [h("h1", {}, p.group)], list = LIB.items.filter(function (x) { return x.group === p.group; });
  if (!list.length) out.push(h("p", {}, "資料は、まだありません。"));
  list.forEach(function (x) {
    if (x.year !== last) { last = x.year; out.push(h("h2", {}, libYear(x.year))); }
    out.push(libCard(x, function () { openLibItem(x); }));
  });
  return out;
};
/** 写真はこの画面で大きく出し、書類は外のブラウザで開く */
function openLibItem(x) {
  if (x.kind !== "jpg") return libOutside(x);
  act("libFile", { id: x.id }, function (r) {
    cover(h("img", { class: "photo-big", src: "data:image/jpeg;base64," + r.data, alt: x.title }), h("p", {}, h("b", {}, x.title)),
      button("閉じる", function () { cover(); }, "main"), button("写真を保存する", function () { libOutside(x); }));
  });
}
function libOutside(x) {
  act("libTicket", { id: x.id }, function (r) {
    if (window.PORTAL.demo) return cover(h("p", { class: "big" }, "お試し版では、書類は開けません。本物の画面で開けます。"), button("わかりました", function () { cover(); }, "main"));
    var url = new URL("file.html", location.href.split(/[?#]/)[0]).href + "#" + r.ticket;
    if (liff.isInClient()) return liff.openWindow({ url: url, external: true });
    cover(h("p", { class: "big" }, x.title), h("a", { class: "btn main", href: url, target: "_blank", rel: "noopener" }, "別の画面で開く"), button("閉じる", function () { cover(); }));
  });
}

/* ---- 管理 ---- */

SCREENS.adLib = function () {
  return [h("h1", {}, "配布資料（書庫）"), button("＋ 資料を入れる", function () { go("adLibForm", {}); }, "main"),
    h("p", { class: "sub" }, "入れた資料は、登録した人みんなが見られます。直す・消すときは、下の資料を押してください。"),
    LIB.items.length ? libGroups().map(function (g) {
      return [h("h2", {}, g[0] + "（" + g[1].length + "件）"), g[1].map(function (x) {
        return button(x.title, function () { go("adLibEdit", { id: x.id }); }, "left", (x.year ? x.year + "年　" : "") + (LIB_KINDS[x.kind] || "") + "　" + libSize(x.size));
      })];
    }) : h("p", {}, "資料は、まだありません。")];
};
/** 内容(分け方)の欄。前に使った内容はボタンで選べる */
function libGroupBox(value) {
  var box = h("input", { id: "l-group", value: value || "", maxlength: 30, placeholder: "例：追い山の写真、総会の資料" });
  var old = libGroups().map(function (g) { return button(g[0], function () { box.value = g[0]; }); });
  var el = h("div", {}, field("内容（この名前ごとに分かれます）", box), old.length > 0 && [h("p", { class: "sub" }, "前に使った内容は、押すと入ります。"), h("div", { class: "pair" }, old)]);
  el.read = function () { return box.value; };
  return el;
}
function libYearBox(value) {
  var list = [["", "決めない"]];
  for (var y = Number(S.data.today.slice(0, 4)); y >= 1950; y--) list.push([String(y), libYear(y)]);
  return selectBox("l-year", list, value || "");
}
SCREENS.adLibEdit = function (p) {
  var x = LIB.items.filter(function (i) { return i.id === p.id; })[0];
  if (!x) return [h("h1", {}, "この資料は見つかりません")];
  var group = libGroupBox(x.group), year = libYearBox(x.year), title = h("input", { id: "l-title", value: x.title, maxlength: 60 });
  return [h("h1", {}, "資料を修正する"), button("この資料を開く", function () { openLibItem(x); }),
    field("題名", title), group, field("いつの資料か", year),
    button("保存する", function () { act("adminLibSave", { item: { id: x.id, group: group.read(), title: title.value, year: year.value } }, function (r) { LIB.items = r.items; history.back(); }); }, "main"),
    button("この資料を消す", function () {
      confirmBox("「" + x.title + "」を消しますか？ みんなの画面から見えなくなります。", "消す", function () { act("adminLibDelete", { id: x.id }, function (r) { LIB.items = r.items; history.back(); }); });
    }, "warn")];
};
function libBase64(blob) {
  return new Promise(function (ok, ng) {
    var r = new FileReader(); r.onerror = function () { ng(new Error("読めない")); };
    r.onload = function () { ok(String(r.result).split(",")[1] || ""); }; r.readAsDataURL(blob);
  });
}
function libNewId() { return "L" + Array.from(crypto.getRandomValues(new Uint8Array(16))).map(function (b) { return ("0" + b.toString(16)).slice(-2); }).join(""); }
SCREENS.adLibForm = function () {
  var picked = [], group = libGroupBox(""), year = libYearBox(""), title = h("input", { id: "l-title", maxlength: 50, placeholder: "空なら、ファイルの名前になります" });
  var file = h("input", { id: "l-file", type: "file", multiple: true, hidden: true, accept: "image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx" }), list = h("div");
  function isPhoto(f) { return /^image\//.test(f.type) || /\.(jpe?g|png|heic|webp)$/i.test(f.name); }
  function show() {
    list.replaceChildren.apply(list, picked.map(function (x) {
      return h("div", { class: "voice" }, h("b", {}, x.file.name), libSize(x.file.size), button("これを外す", function () { picked.splice(picked.indexOf(x), 1); show(); }, "warn"));
    }));
  }
  function say(text) { cover(h("p", { class: "big" }, text), button("わかりました", function () { cover(); }, "main")); }
  file.addEventListener("change", function () {
    var bad = [];
    Array.prototype.forEach.call(file.files, function (f) {
      if (!isPhoto(f) && !/\.(pdf|docx?|xlsx?|pptx?)$/i.test(f.name)) bad.push(f.name + "（入れられない種類）");
      else if (!isPhoto(f) && f.size > LIB_MB * 1048576) bad.push(f.name + "（" + LIB_MB + "MBより大きい）");
      else picked.push({ file: f, id: libNewId() });
    });
    file.value = ""; show();
    if (bad.length) say("入れられなかったファイル： " + bad.join("、"));
  });
  async function send() {
    if (!group.read().trim()) return say("内容を入れてください");
    if (!picked.length) return say("ファイルを選んでください");
    var all = picked.length, name = title.value.trim();
    picked.forEach(function (x, i) {
      if (!x.no) x.no = all > 1 ? "（" + (i + 1) + "）" : " "; // 途中で止まって送り直しても、番号をずらさない
      x.title = name ? name + x.no.trim() : x.file.name.replace(/\.[^.]+$/, "").slice(0, 60);
    });
    while (picked.length) {
      var x = picked[0];
      cover(h("p", { class: "big" }, all + "件のうち" + (all - picked.length + 1) + "件目を送っています…"), h("p", {}, "この画面を閉じないでください。"));
      try {
        var data = "", thumb = "", fname = x.file.name;
        if (isPhoto(x.file)) {
          data = (await shrinkPhoto(x.file, [2000, 1600, 1200, 800], 2400000)).split(",")[1];
          thumb = (await Net.send("adminPhoto", { data: await shrinkPhoto(x.file, [360, 240], 45000) })).photo;
          fname = fname.replace(/\.[^.]+$/, "") + ".jpg";
        } else data = await libBase64(x.file);
        LIB.items = (await Net.send("adminLibAdd", { item: { id: x.id, group: group.read(), title: x.title, year: year.value, file: fname, data: data, thumb: thumb } })).items;
      } catch (e) {
        show();
        return say("「" + x.file.name + "」を入れられませんでした。" + (e.code ? e.message : "このファイルは読めません。「これを外す」で外してください。") + (all > picked.length ? "　先の" + (all - picked.length) + "件は入っています。" : ""));
      }
      picked.shift();
    }
    cover(h("p", { class: "big" }, all + "件を入れました。"), button("わかりました", function () { cover(); history.back(); }, "main"));
  }
  return [h("h1", {}, "資料を入れる"), group, field("いつの資料か", year),
    h("h2", {}, "ファイル"), h("p", { class: "sub" }, "PDF・写真・Word・Excel・PowerPoint。1つ" + LIB_MB + "MBまで。まとめて選べます。"), file, button("ファイルを選ぶ", function () { file.click(); }), list,
    field("題名（2つ以上のときは、後ろに番号が付きます）", title), button("入れる", send, "main")];
};
