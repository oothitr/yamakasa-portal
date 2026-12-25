/** 物品の購入(メンバーの画面) */
"use strict";

var CART = { shop: "", qty: {} }; // 選んでいる途中の数。qty[品物ID+種類の番号]=数
var flash = "";                    // 次に出す「受け付けました」の一言

function yen(n) { return String(n).replace(/\B(?=(\d{3})+$)/g, ",") + "円"; }
function shops() { return (S.data && S.data.shops) || []; }
function shopById(id) { return shops().filter(function (s) { return s.id === id; })[0]; }
function setShop(shop) { S.data.shops = shops().map(function (s) { return s.id === shop.id ? shop : s; }); }
function lineName(l) { return l.name + (l.kind ? "　" + l.kind : ""); }
function payTag(o) { return o.paid ? tag("支払い済み", "done") : tag("支払いがまだです", "todo"); }

/** トップに出すボタン。サーバーが物品に対応していない間は出さない */
function shopHomeCards() {
  if (!S.data.shops) return null;
  var open = shops().filter(function (s) { return s.open; }).length;
  var mine = shops().filter(function (s) { return s.order && s.status !== "中止"; });
  var debt = mine.reduce(function (t, s) { return t + (s.order.paid ? 0 : s.order.total); }, 0);
  function card(title, to, mark) { return h("button", { type: "button", class: "btn left card", onclick: function () { go(to); } }, h("b", {}, title), mark); }
  return [
    card("物品の購入", "goods", open ? tag("受付中が" + open + "件", "done") : tag("今はありません", "off")),
    mine.length > 0 && card("自分の申し込み", "orders", debt ? tag("支払いがまだ " + yen(debt), "todo") : tag("支払い済み", "done")),
  ];
}

/** トップのお知らせ。申し込める販売と、支払いの残っている申し込みを、締め切りの近い順に3件まで */
function shopNotices() {
  function until(s) { return (s.order && !s.order.paid ? s.pay : s.close) || "9999"; }
  var list = shops().filter(function (s) { return (s.open && !s.skip) || (s.order && !s.order.paid && s.status !== "中止"); })
    .sort(function (a, b) { return until(a) < until(b) ? -1 : until(a) > until(b) ? 1 : 0; }).slice(0, 3);
  return list.length > 0 && [h("h2", {}, "お知らせ（物品の購入）"), list.map(function (s) {
    var debt = s.order && !s.order.paid, d = debt ? s.pay : s.close, late = d && d < S.data.today;
    return h("button", { type: "button", class: "btn left card notice goods", onclick: function () { go("shop", { id: s.id }); } },
      h("b", {}, s.name),
      d && h("span", {}, debt ? "支払いの締め切り" : "申し込みの締め切り"),
      d && h("span", { class: "when" }, dateText(d), h("em", {}, late ? "過ぎています" : daysLeft(d))),
      debt ? tag("支払いがまだ " + yen(s.order.total), "todo") : s.order ? tag("支払い済み", "done") : tag("受付中", "done"));
  })];
}

function shopCard(s) {
  var mark = s.order ? tag("申し込み済み " + yen(s.order.total), "done") : s.skip ? tag("今回は購入しない", "off") : tag("まだ申し込んでいません", "off");
  return h("button", { type: "button", class: "btn left card", onclick: function () { go("shop", { id: s.id }); } },
    h("b", {}, s.name), s.close && h("span", {}, "申し込みは " + dateText(s.close) + "まで"), mark);
}
SCREENS.goods = function () {
  var open = shops().filter(function (s) { return s.open; });
  return [h("h1", {}, "物品の購入"), open.length ? open.map(shopCard) : h("p", {}, "今、申し込める物品はありません。")];
};
function endedShops() { return shops().filter(function (s) { return s.status === "終了"; }).reverse(); }
SCREENS.pastGoods = function () {
  var list = endedShops();
  return [h("h1", {}, "終了した物品の購入"), h("p", { class: "sub" }, "見るだけの画面です。変更はできません。"),
    list.length ? list.map(function (s) {
      return h("button", { type: "button", class: "btn left card", onclick: function () { go("shop", { id: s.id }); } },
        h("b", {}, s.name), s.close && h("span", {}, "申し込みは " + dateText(s.close) + "まで"),
        s.order ? [h("span", {}, "申し込み " + yen(s.order.total)), payTag(s.order)] : tag(s.skip ? "今回は購入しない" : "申し込んでいません", "off"));
    }) : h("p", {}, "終了した物品の購入は、まだありません。")];
};
/** 終了した販売で売っていた物と値段 */
function soldItems(s) {
  return s.items.length > 0 && [h("h2", {}, "販売した物"), s.items.map(function (i) {
    return h("div", { class: "voice" }, h("b", {}, i.name + "　" + yen(i.price)), i.kinds.join("、"), photoView(i.photo, i.name));
  })];
}
SCREENS.orders = function () {
  var mine = shops().filter(function (s) { return s.order; });
  return [
    h("h1", {}, "自分の申し込み"),
    mine.length ? mine.map(function (s) {
      return h("button", { type: "button", class: "btn left card", onclick: function () { go("shop", { id: s.id }); } },
        h("b", {}, s.name), h("span", {}, "合計 " + yen(s.order.total)),
        !s.order.paid && s.pay && s.status !== "中止" && h("span", {}, "支払いは " + dateText(s.pay) + "まで"),
        s.status === "中止" ? tag("中止", "off") : payTag(s.order));
    }) : h("p", {}, "申し込みはありません。"),
  ];
};

function orderTable(items, total) {
  return h("table", {}, h("tbody", {},
    items.map(function (l) { return h("tr", {}, h("th", {}, lineName(l), h("br"), l.qty + "個"), h("td", {}, yen(l.sum))); }),
    h("tr", { class: "sum" }, h("th", {}, "合計"), h("td", {}, yen(total)))));
}
function shopInfo(s) {
  function line(k, v) { return v && h("div", {}, h("dt", {}, k), h("dd", {}, v)); }
  return h("dl", { class: "info" }, line("申し込み", s.close && dateText(s.close) + "まで"), line("支払い", s.pay && dateText(s.pay) + "まで"), line("支払い方法", s.how));
}
function shopVoices(s) {
  return s.comments.length > 0 && [h("h2", {}, "みんなのコメント"),
    s.comments.map(function (c) { return h("div", { class: "voice" }, h("b", {}, c.name + "さん"), c.text); })];
}

/** 数を選ぶ所。onchange は合計が変わるたびに呼ぶ。選んだ中身は pickedLines で読む */
function cartKey(item, i) { return item.id + "/" + i; }
function fillCart(id, order, items) {
  CART = { shop: id, qty: {} };
  if (order) items.forEach(function (it) {
    order.items.forEach(function (l) { if (l.item === it.id) CART.qty[cartKey(it, Math.max(0, it.kinds.indexOf(l.kind)))] = l.qty; });
  });
}
function pickedLines(items) {
  var out = [];
  items.forEach(function (it) {
    (it.kinds.length ? it.kinds : [""]).forEach(function (kind, i) {
      var n = CART.qty[cartKey(it, i)] || 0;
      if (n) out.push({ item: it.id, name: it.name, kind: kind, qty: n, sum: n * it.price });
    });
  });
  return out;
}
function totalOf(lines) { return lines.reduce(function (t, l) { return t + l.sum; }, 0); }
function picker(items, onchange) {
  return items.map(function (it) {
    var marks = [];
    function used() { return marks.reduce(function (t, m) { return t + m.n(); }, 0); }
    function update() { marks.forEach(function (m) { m.show(); }); onchange(); }
    var rows = (it.kinds.length ? it.kinds : [""]).map(function (kind, i) {
      var key = cartKey(it, i), out = h("output", { "aria-live": "polite" }), label = it.name + (kind ? " " + kind : "");
      function n() { return CART.qty[key] || 0; }
      function step(d) { return function () { CART.qty[key] = Math.max(0, n() + d); update(); }; }
      var less = h("button", { type: "button", class: "btn", "aria-label": label + "を1つ減らす", onclick: step(-1) }, "−");
      var more = h("button", { type: "button", class: "btn", "aria-label": label + "を1つ増やす", onclick: step(1) }, "＋");
      marks.push({ n: n, show: function () {
        out.textContent = n(); less.disabled = n() === 0; more.disabled = used() >= (it.max || 99);
        row.classList.toggle("has", n() > 0);
      } });
      var row = h("div", { class: "qty" }, h("span", {}, kind || "数"), less, out, more);
      return row;
    });
    marks.forEach(function (m) { m.show(); });
    return h("section", { class: "item" }, h("h2", {}, it.name + "　" + yen(it.price)), photoView(it.photo, it.name), it.max > 0 && h("p", { class: "sub" }, "合わせて" + it.max + "個まで"), rows);
  });
}
/** 合計をいつも下に出す帯 */
function totalBar(items, label, onclick) {
  var sum = h("b", { "aria-live": "polite" }), b = button(label, onclick, "main");
  function show() { var l = pickedLines(items); sum.textContent = "合計 " + yen(totalOf(l)); b.disabled = !l.length; }
  show();
  return { el: h("div", { class: "total" }, sum, b), show: show };
}

/** 申し込んだ後は中身を見せ、まだの人と「変える」(p.edit)のときは選ぶ所を出す */
SCREENS.shop = function (p) {
  var s = shopById(p.id), said = flash; flash = "";
  if (!s) return [said && h("div", { class: "ok", role: "status" }, h("strong", {}, said)), h("h1", {}, "この販売は終わりました")];
  var head = [
    said && h("div", { class: "ok", role: "status" }, h("strong", {}, said)), h("h1", {}, s.name),
    s.status === "中止" && h("div", { class: "ng stop" }, h("b", {}, "この販売は中止になりました。")),
    s.status === "終了" && endedNote("販売"),
    s.limited && h("p", { class: "sub" }, "選ばれた人だけへのご案内です。"),
    photoView(s.photo, s.name),
  ];
  if (s.open && s.skip && !p.edit) {
    return [head, h("div", { class: "ok" }, h("strong", {}, "今回は購入しない"), "と答えています。"), shopInfo(s),
      button("やっぱり申し込む", function () { go("shop", { id: s.id, edit: true }); }, "main"), shopVoices(s)];
  }
  if (s.open && (p.edit || !s.order) && !(s.order && s.order.paid)) {
    if (CART.shop !== s.id) fillCart(s.id, s.order, s.items);
    var bar = totalBar(s.items, "確認へ進む", function () { go("shopCheck", { id: s.id, back: p.edit ? 2 : 1 }); });
    return [head, shopInfo(s), S.data.people.length > 1 && h("p", {}, h("b", {}, "ご家族の分も、いっしょに選んでください。")),
      s.skip === false && button("今回は購入しない", function () { sendSkip(s); }, "", "買わない人は、ここを押すだけです"),
      picker(s.items, bar.show), bar.el, !p.edit && shopVoices(s)];
  }
  var over = s.status === "終了";
  if (!s.order) return [head, h("p", {}, over ? (s.skip ? "「今回は購入しない」と答えています。" : "申し込んでいません。") : "申し込みの受付は終わりました。"), over && [shopInfo(s), soldItems(s)], shopVoices(s)];
  return [
    head, h("h2", {}, "申し込んだ物"), orderTable(s.order.items, s.order.total), s.status !== "中止" && payTag(s.order), shopInfo(s),
    s.open && !s.order.paid && [
      button("数や種類を変える", function () { fillCart(s.id, s.order, s.items); go("shop", { id: s.id, edit: true }); }),
      button("申し込みを取り消す", function () {
        confirmBox("「" + s.name + "」の申し込みを取り消しますか？", "取り消す", function () { sendOrder(s, [], 0, "取り消しました"); });
      }, "warn"),
    ],
    over && soldItems(s),
    s.status !== "中止" && !over && (s.order.paid || !s.open) && h("p", { class: "sub" }, "変更は管理の人へ連絡してください。"),
    s.open && button(s.myComment ? "コメントを直す" : "コメントを書く", function () { go("shopComment", { id: s.id }); }, "", "書かなくてもOKです"),
    shopVoices(s),
  ];
};
function sendSkip(s) {
  act("orderSkip", { shopId: s.id, skip: true }, function (r) { setShop(r.shop); CART = { shop: "", qty: {} }; flash = "受け付けました"; redraw(); });
}
function sendOrder(s, lines, back, said) {
  act("order", { shopId: s.id, total: totalOf(lines), items: lines.map(function (l) { return { item: l.item, kind: l.kind, qty: l.qty }; }) }, function (r) {
    setShop(r.shop); CART = { shop: "", qty: {} }; flash = said;
    if (back) history.go(-back); else redraw();
  });
}
SCREENS.shopCheck = function (p) {
  var s = shopById(p.id), lines = s && CART.shop === s.id ? pickedLines(s.items) : [];
  if (!lines.length) return [h("h1", {}, "品物が選ばれていません"), h("p", {}, "「もどる」を押して、選び直してください。")];
  return [
    h("h1", {}, "申し込む内容の確認"), h("p", {}, s.name), orderTable(lines, totalOf(lines)), shopInfo(s),
    button(s.order ? "この内容に変える" : "申し込む", function () { sendOrder(s, lines, p.back, "受け付けました"); }, "main"),
  ];
};
SCREENS.shopComment = function (p) {
  var s = shopById(p.id);
  if (!s) return [h("h1", {}, "この販売は終わりました")];
  return commentForm(s.name, s.myComment, "例：受け取りは7月1日でお願いします", function (text) {
    act("orderComment", { shopId: s.id, text: text }, function (r) { setShop(r.shop); history.back(); });
  });
};
