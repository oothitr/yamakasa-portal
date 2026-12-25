/** 物品と入金の管理の画面。使えるかどうかはサーバーが毎回確かめる */
"use strict";

var G = { shops: null, shop: null, members: [] }; // shops=販売の一覧 / shop=今見ている販売(adminShop の返事)

function setGm(r) {
  G.shop = r;
  if (G.shops) G.shops = G.shops.map(function (s) { return s.id === r.shop.id ? r.shop : s; });
}
function openGmShop(id, replace) { act("adminShop", { shopId: id }, function (r) { setGm(r); go("gmShop", { id: id }, replace); }); }
function openGoods() { act("adminShops", {}, function (r) { G.shops = r.shops; G.members = r.members || []; go("gmShops"); }); }

SCREENS.gmShops = function () {
  function card(s) {
    return h("button", { type: "button", class: "btn left card", onclick: function () { openGmShop(s.id); } },
      h("b", {}, s.name), h("span", {}, "申し込み " + (s.close ? dateText(s.close) + "まで" : "締め切りは未定")),
      h("span", {}, s.sum.orders + "人 ／ " + yen(s.sum.total) + (s.sum.unpaid ? " ／ 未入金 " + s.sum.unpaid + "人" : "")),
      tag(s.status, s.status === "受付中" ? "done" : "off"));
  }
  var over = G.shops.filter(function (s) { return s.status === "終了"; });
  return [
    h("h1", {}, "物品と入金"), button("＋ 販売を足す", function () { go("gmForm", {}); }, "main"),
    G.shops.filter(function (s) { return over.indexOf(s) < 0; }).map(card),
    over.length > 0 && [h("h2", {}, "終了した販売"), over.reverse().map(card)],
  ];
};
var GM_FILTERS = {
  "全員": function () { return true; }, "未入金": function (o) { return !o.paid; }, "入金済み": function (o) { return o.paid; },
  "コメントあり": function (o) { return !!o.comment; },
};
/** 申し込んでいない人のうち、購入しないと答えた人と、まだ答えていない人 */
var GM_REST = {
  "購入しない": function (b) { return b.skip; }, "まだ答えていない": function (b) { return !b.skip; },
};
SCREENS.gmShop = function (p) {
  var r = G.shop, s = r.shop, f = p.filter || "全員", rest = GM_REST[f], waiting = r.buyers.filter(function (b) { return !gmOrder(b.id); });
  var list = rest ? waiting.filter(rest) : r.orders.filter(GM_FILTERS[f]);
  var tabs = Object.keys(GM_FILTERS).concat(waiting.some(function (b) { return b.skip !== undefined; }) || rest ? Object.keys(GM_REST) : []);
  return [
    h("h1", {}, s.name), tag(s.status, s.status === "受付中" ? "done" : "off"), photoView(s.photo, s.name), shopInfo(s), targetLine(s.target, G.members),
    statusBox(s.status, SHOP_STATUS_ASK, SHOP_STATUS_HELP, function (a) { setShopStatus(s, a); }),
    s.open && noticeButton("shop", s.id, s.target),
    button("販売を修正する", function () { go("gmForm", { id: s.id }); }),
    (s.status === "受付中" || s.status === "終了") && button("この販売を中止にする", function () { setShopStatus(s, "中止"); }, "warn"),
    S.data.canDelete && button("この販売を削除する", function () { deleteShop(s, r.orders); }, "warn"),
    h("h2", {}, "品物ごとの数"),
    r.counts.length ? h("table", {}, h("tbody", {},
      r.counts.map(function (c) { return h("tr", {}, h("th", {}, lineName(c)), h("td", {}, c.qty + "個"), h("td", {}, yen(c.sum))); }),
      h("tr", { class: "sum" }, h("th", {}, "合計"), h("td", {}, s.sum.orders + "人"), h("td", {}, yen(s.sum.total))),
      h("tr", {}, h("th", {}, "まだ入金がない分"), h("td", {}, s.sum.unpaid + "人"), h("td", {}, yen(s.sum.unpaidTotal))))) : h("p", {}, "まだ申し込みはありません。"),
    r.canExport && r.orders.length > 0 && [
      h("h2", {}, "注文状況集計表"), h("p", { class: "sub" }, "1人ずつの数・金額・入金の確認欄が入った表です。"),
      h("div", { class: "pair" }, button("Excelで保存", function () { saveTable({ shopId: s.id }, "xlsx"); }), button("PDFで保存", function () { saveTable({ shopId: s.id }, "pdf"); })),
    ],
    h("h2", {}, "申し込みの状況（名前を押すと入金の印と変更）"),
    s.status !== "下書き" && s.status !== "中止" && button("＋ 代わりに申し込む", function () { go("gmBuyers", { id: s.id }); }, "", "LINEを使わない人・締め切りの後の分"),
    h("div", { class: "pair" }, tabs.map(function (k) { return button(k, function () { go("gmShop", { id: s.id, filter: k }, true); }, k === f ? "on" : ""); })),
    h("p", {}, f + "： " + list.length + "人"),
    rest ? list.map(function (b) { return s.status === "下書き" || s.status === "中止" ? h("p", {}, b.name) : button(b.name, function () { fillCart("gm", null, []); go("gmPick", { id: b.id, back: 1 }); }, "left"); }) : list.map(function (o) {
      return h("button", { type: "button", class: "btn left", onclick: function () { go("gmOrder", { id: o.id }); } },
        o.name + "　" + yen(o.total), h("small", {}, o.paid ? "入金済み" : "未入金"), h("small", {}, o.items.map(function (l) { return lineName(l) + "×" + l.qty; }).join("、")),
        o.comment && h("small", {}, "「" + o.comment + "」"));
    }),
  ];
};
function deleteShop(s, orders) {
  var paid = orders.filter(function (o) { return o.paid; }).length;
  confirmBox("「" + s.name + "」を削除しますか？ みんなの画面からも管理の画面からも消えます。" + (orders.length ? "もう" + orders.length + "人が申し込んでいます" + (paid ? "（入金済み" + paid + "人）" : "") + "。" : "") + "取りやめを知らせたい時は、「中止」にしてください。", "削除する", function () {
    act("adminDeleteShop", { shopId: s.id }, function (r) { G.shops = r.shops; refreshMine(); history.back(); });
  });
}
/** 販売を開いた画面の「状態」。押すと確かめてから変える */
var SHOP_STATUS_ASK = {
  "下書き": ["を下書きに戻しますか？ みんなの画面から消えます。", "下書きに戻す"],
  "受付中": ["を受付中にしますか？ 案内する人の画面に出ます。LINEのお知らせは送りません。", "受付中にする"],
  "終了": ["を終了にしますか？ みんなの画面から消えます。申し込んだ人には「自分の申し込み」にだけ残ります。", "終了にする"],
  "中止": ["を中止にしますか？ 申し込んだ人の画面に「中止」と出ます。", "中止にする"],
};
var SHOP_STATUS_HELP = "「受付中」にすると、案内する人に見えます。「下書き」は管理の人だけに見えます。「終了」にすると、みんなの画面から消え、管理の画面でだけ見られます（申し込んだ人の「自分の申し込み」には残ります）。";
function setShopStatus(s, status) {
  var n = status === "下書き" ? s.sum.orders : 0;
  confirmBox("「" + s.name + "」" + SHOP_STATUS_ASK[status][0] + (n ? "もう" + n + "人が申し込んでいます。その人の画面からも消え、支払いの催促も止まります。" : ""), SHOP_STATUS_ASK[status][1], function () {
    var items = s.items.map(function (i) { return { id: i.id, name: i.name, price: i.price, kinds: i.kinds.join("、"), max: i.max || "" }; });
    act("adminSaveShop", { shop: { id: s.id, name: s.name, close: s.close, pay: s.pay, how: s.how, status: status, items: items } }, function (r) {
      G.shops = r.shops; refreshMine();
      act("adminShop", { shopId: s.id }, function (x) { setGm(x); redraw(); });
    });
  });
}
function gmOrder(id) { return G.shop.orders.filter(function (o) { return o.id === id; })[0]; }
/** 集計表を保存する。LINEの中では保存できないので、外のブラウザの保存ページを開く */
function saveTable(of, ext) { // of = { shopId } か { eventId }
  act("adminExport", of, function (r) {
    if (window.PORTAL.demo) return cover(h("p", { class: "big" }, "お試し版では、ファイルは保存できません。本物の画面で保存できます。"), button("わかりました", function () { cover(); }, "main"));
    if (liff.isInClient()) liff.openWindow({ url: new URL("save.html", location.href.split(/[?#]/)[0]).href + "#" + r.ticket, external: true });
    else Out.save(r.table, ext);
  });
}
/** 管理で変えた分を、自分の画面にも反映する */
function gmSend(action, data, then) { act(action, Object.assign({ shopId: G.shop.shop.id }, data), function (r) { setGm(r); refreshMine(); then(); }); }
SCREENS.gmOrder = function (p) {
  var o = gmOrder(p.id), s = G.shop.shop;
  function back() { history.back(); }
  if (!o) return [h("h1", {}, "この申し込みは取り消されています")];
  return [
    h("h1", {}, o.name + "さん"), h("p", {}, s.name), orderTable(o.items, o.total),
    h("p", {}, o.paid ? tag("入金済み", "done") : tag("未入金", "todo"), o.paid && " " + dateText(o.paidAt) + "　確認： " + o.paidBy),
    o.paid
      ? button("入金を「まだ」に戻す", function () { confirmBox(o.name + "さんの入金を「まだ」に戻しますか？", "まだに戻す", function () { gmSend("adminPaid", { memberId: o.id, paid: false }, redraw); }); }, "warn")
      : [
        button(yen(o.total) + " を受け取った", function () { gmSend("adminPaid", { memberId: o.id, paid: true, total: o.total }, back); }, "main", "押すと「入金済み」になります"),
        s.status !== "中止" && button("数や種類を変える", function () { fillCart("gm", o, s.items); go("gmPick", { id: o.id, back: 1 }); }),
        s.status !== "中止" && button("申し込みを取り消す", function () { confirmBox(o.name + "さんの申し込みを取り消しますか？", "取り消す", function () { gmSend("adminOrder", { memberId: o.id, items: [] }, back); }); }, "warn"),
      ],
    o.comment && [h("h2", {}, "コメント"), h("div", { class: "voice" }, o.comment),
      button("コメントを消す", function () { confirmBox(o.name + "さんのコメントを消しますか？", "消す", function () { gmSend("adminDeleteOrderComment", { memberId: o.id }, redraw); }); }, "warn")],
  ];
};
SCREENS.gmBuyers = function (p) {
  var f = p.help ? "代わりに入力" : "全員";
  var list = G.shop.buyers.filter(function (b) { return !gmOrder(b.id) && (!p.help || b.help === "代わりに入力"); });
  var find = h("input", { id: "find", type: "search" }), box = h("div");
  function fill() {
    var w = find.value.normalize("NFKC").replace(/\s/g, "");
    var hit = list.filter(function (b) { return (b.name + b.yomi).replace(/\s/g, "").indexOf(w) >= 0; });
    box.replaceChildren.apply(box, [h("p", {}, hit.length + "人")].concat(hit.map(function (b) {
      return button(b.name, function () { fillCart("gm", null, []); go("gmPick", { id: b.id, back: 2 }); }, "left", b.skip && "今回は購入しない");
    })));
  }
  find.addEventListener("input", fill); fill();
  return [
    h("h1", {}, "だれの分ですか？"), h("p", { class: "sub" }, "まだ申し込んでいない人だけが出ます。家族の分は、まとめて答える人の申し込みに入れます。"),
    h("div", { class: "pair" }, ["全員", "代わりに入力"].map(function (k) { return button(k, function () { go("gmBuyers", { id: p.id, help: k !== "全員" }, true); }, k === f ? "on" : ""); })),
    field("名前で探す", find), box,
  ];
};
SCREENS.gmPick = function (p) {
  var s = G.shop.shop, who = G.shop.buyers.concat(G.shop.orders).filter(function (b) { return b.id === p.id; })[0];
  if (CART.shop !== "gm" || !who) return [h("h1", {}, "もう一度、人を選んでください")];
  var bar = totalBar(s.items, "この内容で申し込む", function () {
    gmSend("adminOrder", { memberId: p.id, items: pickedLines(s.items).map(function (l) { return { item: l.item, kind: l.kind, qty: l.qty }; }) }, function () {
      CART = { shop: "", qty: {} }; history.go(-p.back);
    });
  });
  return [h("h1", {}, who.name + "さんの分"), h("p", {}, s.name),
    !gmOrder(who.id) && who.skip !== undefined && button(who.skip ? "「購入しない」を取り消す" : "今回は購入しない", function () {
      gmSend("adminSkip", { memberId: who.id, skip: !who.skip }, function () { CART = { shop: "", qty: {} }; history.go(-p.back); });
    }),
    picker(s.items, bar.show), bar.el];
};

SCREENS.gmForm = function (p) {
  var s = G.shops.filter(function (x) { return x.id === p.id; })[0] || { name: "", close: "", pay: "", how: "", status: "下書き", items: [] };
  var name = h("input", { id: "g-name", value: s.name, maxlength: 40 }), close = h("input", { id: "g-close", type: "date", value: s.close });
  var pay = h("input", { id: "g-pay", type: "date", value: s.pay }), how = h("textarea", { id: "g-how", value: s.how, maxlength: 300, placeholder: "例：詰所で会計の人へ現金で" });
  var status = choice("状態", ["下書き", "受付中", "終了", "中止"], s.status), box = h("div"), blocks = [];
  var target = S.data.canTarget && targetBox(s.target, G.members), photo = S.data.canPhoto && photoBox("全体の写真（チラシなど。無くてもよい）", s.photo);
  function add(it) {
    var b = { id: it.id || "", name: h("input", { value: it.name || "", maxlength: 30, placeholder: "例：法被" }), price: h("input", { value: it.id ? it.price : "", inputmode: "numeric", placeholder: "例：3500" }),
      kinds: h("input", { value: (it.kinds || []).join("、"), placeholder: "例：S、M、L" }), max: h("input", { value: it.max || "", inputmode: "numeric" }), photo: S.data.canPhoto && photoBox("この品物の写真（無くてもよい）", it.photo) };
    b.el = h("section", { class: "item" }, field("品物の名前", b.name), field("値段（1つ・円）", b.price), field("種類（サイズなど。「、」で区切る。無ければ空）", b.kinds),
      field("1人が申し込める数（決めないなら空）", b.max), b.photo, button("この品物を消す", function () { blocks.splice(blocks.indexOf(b), 1); b.el.remove(); }, "warn"));
    blocks.push(b); box.append(b.el);
  }
  s.items.forEach(add); if (!blocks.length) add({});
  function save() {
    act("adminSaveShop", { shop: {
      id: p.id || "", name: name.value, close: close.value, pay: pay.value, how: how.value, status: status.value, target: target ? target.read() : undefined, photo: photo ? photo.read() : undefined,
      items: blocks.filter(function (b) { return b.id || b.name.value.trim() || b.price.value.trim() || (b.photo && b.photo.read()); }).map(function (b) { return { id: b.id, name: b.name.value, price: b.price.value, kinds: b.kinds.value, max: b.max.value, photo: b.photo ? b.photo.read() : undefined }; }),
    } }, function (r) {
      G.shops = r.shops; refreshMine();
      if (p.id) act("adminShop", { shopId: p.id }, function (x) { setGm(x); history.back(); }); else openGmShop(r.shopId, true);
    });
  }
  return [
    h("h1", {}, p.id ? "販売を修正する" : "販売を足す"), field("販売の名前", name), field("申し込みの締め切り（この日の終わりまで）", close),
    field("支払いの締め切り", pay), field("支払い方法", how), photo,
    h("h2", {}, "品物"), h("p", { class: "sub" }, "サイズで値段が違うときは、別の品物に分けてください。"), box, button("＋ 品物を足す", function () { add({}); }),
    target, status, h("p", { class: "sub" }, SHOP_STATUS_HELP + "値段を変えても、もう申し込んだ人の金額は変わりません。"),
    button("保存する", function () {
      if (status.value === "中止" && s.status !== "中止") confirmBox("「" + s.name + "」を中止にしますか？ 申し込んだ人の画面に「中止」と出ます。", "中止にする", save); else save();
    }, "main"),
  ];
};
