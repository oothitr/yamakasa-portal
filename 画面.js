/** メンバーの画面。画面を足すときは SCREENS に1つ足す */
"use strict";

var S = { data: null, at: 0, month: "" }; // data=サーバーの boot の返事
var SCREENS = {};
var ANSWERS = ["参加する", "直会だけ", "不参加"];

/* ---- 部品 ---- */

/** 要素を作る。文字は必ず文字のまま入る(HTMLとして扱わない) */
function h(tag, props) {
  var el = document.createElement(tag);
  Object.keys(props || {}).forEach(function (k) {
    var v = props[k];
    if (v === undefined || v === null || v === false) return;
    if (k === "class") el.className = v;
    else if (k === "onclick") el.addEventListener("click", v);
    else if (k === "value") el.value = v;
    else if (v === true) el.setAttribute(k, "");
    else el.setAttribute(k, v);
  });
  Array.prototype.slice.call(arguments, 2).flat(Infinity).forEach(function (c) {
    if (c === undefined || c === null || c === false) return;
    el.append(c.nodeType ? c : document.createTextNode(String(c)));
  });
  return el;
}
function button(label, onclick, cls, small) {
  return h("button", { type: "button", class: "btn " + (cls || ""), onclick: onclick }, label, small && h("small", {}, small));
}
function tag(text, kind) { return h("span", { class: "tag " + (text === "中止" ? "stop" : kind) }, text); }

function dateText(d, long) {
  if (!d) return "日にちは決まりしだい";
  var t = new Date(d + "T00:00:00Z");
  return (long ? t.getUTCFullYear() + "年" : "") + (t.getUTCMonth() + 1) + "月" + t.getUTCDate() + "日（" + "日月火水木金土".charAt(t.getUTCDay()) + "）";
}
function timeText(ev) {
  if (!ev.start) return "";
  function j(t) { return Number(t.slice(0, 2)) + "時" + (t.slice(3) === "00" ? "" : Number(t.slice(3)) + "分"); }
  return j(ev.start) + (ev.end ? "〜" + j(ev.end) : "から");
}

/* ---- 画面の切り替え。スマホの「戻る」でも1つ前に戻る ---- */

/** 開き直した後の「戻る」で、もう中身の無い画面(登録・管理)に来たらトップを出す */
function safeState(state) {
  if (/^(library|libGroup|adLib)/.test(state.n)) return S.data.registered && LIB.items ? state : { n: S.data.registered ? "home" : "join", p: {}, d: 0 };
  var gone = S.data.registered ? /^join/.test(state.n) || (/^ad[A-Z]/.test(state.n) && !(state.n === "adSends" ? A.sends : A.data)) || (/^gm[A-Z]/.test(state.n) && !(state.n === "gmShops" || state.n === "gmForm" ? G.shops : G.shop)) : !/^join/.test(state.n);
  return gone ? { n: S.data.registered ? "home" : "join", p: {}, d: 0 } : state;
}
function draw(state, stay) {
  state = safeState(state);
  var app = document.getElementById("app");
  var kids = SCREENS[state.n](state.p || {});
  if (state.d > 0) kids = kids.concat([button("もどる", function () { history.back(); }, "back")]);
  app.replaceChildren.apply(app, kids.flat(Infinity).filter(Boolean));
  if (stay) return; // 見ている場所のまま(カレンダーの月を変えた時)
  window.scrollTo(0, 0);
  var head = app.querySelector("h1");
  if (head) { head.tabIndex = -1; head.focus({ preventScroll: true }); }
}
/** 次の画面へ。replace=true なら今の画面と入れ替える(「もどる」で通らない) */
function go(name, params, replace) {
  var depth = (history.state && history.state.d) || 0;
  var state = { n: name, p: params || {}, d: replace ? depth : depth + 1 };
  history[replace ? "replaceState" : "pushState"](state, "");
  draw(state);
}
function redraw() { draw(history.state); }

/* ---- 送信中と失敗の表示 ---- */

function cover() {
  var el = document.getElementById("cover");
  if (!arguments.length) { el.hidden = true; el.replaceChildren(); return; }
  el.replaceChildren(h("div", { role: "alertdialog" }, Array.prototype.slice.call(arguments)));
  el.hidden = false;
}
/** 送って、済んだら done(返事)。失敗したら、もう一度送るボタンを出す */
async function act(action, data, done) {
  cover(h("p", { class: "big" }, "次の画面へ更新中…"));
  try {
    var r = await Net.send(action, data);
    cover();
    done(r);
  } catch (e) {
    if (!e.code) { cover(); throw e; }
    cover(
      h("p", { class: "big" }, e.message),
      e.code === "retry" ? [button("もう一度送る", function () { act(action, data, done); }, "main"), button("やめる", function () { cover(); })]
        : button("わかりました", function () { cover(); }, "main"));
  }
}
/** 「はい」を押してから進む */
function confirmBox(text, yes, onyes) {
  cover(h("p", { class: "big" }, text), button(yes, function () { cover(); onyes(); }, "main"), button("やめる", function () { cover(); }));
}

/* ---- 始まり ---- */

async function startPortal() {
  window.addEventListener("popstate", function (e) { cover(); if (S.data && e.state && SCREENS[e.state.n]) draw(e.state); });
  document.addEventListener("visibilitychange", refreshIfOld);
  await load();
}
async function load() {
  try {
    if (!(await Net.init())) return;
    setBoot(await Net.send("boot"));
    history.replaceState({ n: S.data.registered ? "home" : "join", p: {}, d: 0 }, "");
    redraw();
  } catch (e) {
    console.error(e);
    var text = e.code && e.code !== "retry" ? e.message : "うまく開けませんでした。電波の良い所で、もう一度押してください";
    document.getElementById("app").replaceChildren(
      h("div", { class: "ng" }, text), button("もう一度開く", function () { location.reload(); }, "main"));
  }
}
function setBoot(r) { S.data = r; S.at = Date.now(); }

/** 開きっぱなしで10分たったら、見ているだけの画面は新しくする */
async function refreshIfOld() {
  if (document.hidden || !S.data || !S.data.registered || Date.now() - S.at < 600000) return;
  try {
    setBoot(await Net.send("boot"));
    if (["home", "events", "day", "goods", "orders", "pastEvents", "pastGoods"].indexOf(history.state.n) >= 0) redraw();
  } catch (e) { /* 次に押した時に分かる */ }
}

/* ---- 初めて開いたとき ---- */

var KANA = ["あいうえお", "かきくけこ", "さしすせそ", "たちつてと", "なにぬねの", "はひふへほ", "まみむめも", "やゆよ", "らりるれろ", "わをん"];
/** よみの最初の字の行。「ガ」も「が」も「か」の行 */
function kanaRow(yomi) {
  var c = String(yomi || "").normalize("NFKC").trim().charAt(0).normalize("NFD").charAt(0);
  if (c >= "ァ" && c <= "ヶ") c = String.fromCharCode(c.charCodeAt(0) - 0x60);
  return KANA.findIndex(function (r) { return r.indexOf(c) >= 0 && c; });
}
SCREENS.join = function () {
  var used = {};
  S.data.names.forEach(function (n) { used[kanaRow(n.yomi)] = true; });
  return [
    h("h1", {}, "あなたの名字は、どの行ですか？"),
    h("p", { class: "sub" }, "最初の1回だけ、お名前を選んでいただきます。"),
    h("div", { class: "pair" }, KANA.map(function (r, i) {
      return used[i] && button("「" + r.charAt(0) + "」の行", function () { go("joinName", { row: i }); });
    })),
    used[-1] && button("そのほか", function () { go("joinName", { row: -1 }); }),
    !S.data.names.length && h("p", {}, "選べる名前がありません。管理の人に連絡してください。"),
  ];
};
SCREENS.joinName = function (p) {
  var list = S.data.names.filter(function (n) { return kanaRow(n.yomi) === p.row; })
    .sort(function (a, b) { return a.yomi < b.yomi ? -1 : a.yomi > b.yomi ? 1 : 0; });
  return [
    h("h1", {}, "お名前を押してください"),
    list.map(function (n) { return button(n.name, function () { go("joinYes", { id: n.id, name: n.name }); }, "", n.yomi); }),
    h("p", { class: "sub" }, "お名前が無いときは、管理の人に連絡してください。"),
  ];
};
SCREENS.joinYes = function (p) {
  return [
    h("h1", {}, p.name + "さんですね？"),
    button("はい", function () {
      act("register", { memberId: p.id }, function (r) {
        setBoot(r);
        history.replaceState({ n: "home", p: {}, d: 0 }, ""); // 登録の画面へは戻さない
        draw(history.state);
      });
    }, "main"),
    button("ちがいます", function () { history.back(); }),
  ];
};

/* ---- トップ ---- */

/** この行事で聞かれている人(自分と家族のうち) */
function askedPeople(ev) { return S.data.people.filter(function (p) { return !ev.people || ev.people.indexOf(p.id) >= 0; }); }
function unanswered(ev) {
  return ev.open ? askedPeople(ev).filter(function (p) { return !ev.answers[p.id]; }) : [];
}
function daysLeft(d) {
  var n = Math.round((Date.parse(d) - Date.parse(S.data.today)) / 864e5);
  return n === 0 ? "今日" : n === 1 ? "明日" : "あと" + n + "日";
}
/** これからの行事。日にちの決まっていないものは後ろに出す。管理の人が「終了」にした行事は「終了した行事」へ */
function comingEvents() { return S.data.events.filter(function (ev) { return ev.status !== "終了" && (!ev.date || ev.date >= S.data.today); }); }
function endedEvents() { return S.data.events.filter(function (ev) { return ev.status === "終了"; }).reverse(); }
/** 終了した行事・販売の入口と、見るだけの印 */
function endedCard(title, to, n) {
  return h("button", { type: "button", class: "btn left card", onclick: function () { go(to); } }, h("b", {}, title), tag(n ? n + "件" : "まだありません", "off"));
}
function endedNote(what) { return h("div", { class: "ended" }, h("b", {}, "この" + what + "は終了しました。"), "見るだけで、変更はできません。"); }
function noticeCard(ev) {
  return h("button", { type: "button", class: "btn left card notice", onclick: function () { go("event", { id: ev.id }); } },
    h("span", { class: "when" }, dateText(ev.date), ev.date && h("em", {}, daysLeft(ev.date))),
    timeText(ev) && h("span", {}, timeText(ev)),
    h("b", {}, ev.name), ev.place && h("span", {}, "場所： " + ev.place),
    ev.open && ev.deadline && h("span", {}, "回答は " + dateText(ev.deadline) + "まで"), eventTag(ev));
}
SCREENS.home = function () {
  var coming = comingEvents();
  var left = S.data.events.filter(function (ev) { return unanswered(ev).length; }).length;
  return [
    h("h1", {}, S.data.me.name + "さん"),
    shopNotices(),
    h("h2", {}, "お知らせ（行事）"),
    coming.length ? coming.slice(0, 3).map(noticeCard) : h("p", {}, "今、決まっている行事はありません。"),
    h("h2", {}, "メニュー"),
    shopHomeCards(),
    h("button", { type: "button", class: "btn left card", onclick: function () { go("events"); } },
      h("b", {}, "行事・出欠"), left ? tag("未回答が" + left + "件", "todo") : tag("未回答はありません", "done")),
    endedCard("終了した行事", "pastEvents", endedEvents().length),
    S.data.shops && endedCard("終了した物品の購入", "pastGoods", endedShops().length),
    libraryCard(),
    h("h2", {}, "カレンダー"), calendar(),
    S.data.me.admin && [h("h2", {}, "管理"), h("button", { type: "button", class: "btn left card", onclick: function () { go("admin"); } },
      h("b", {}, "管理者はこちら"), h("span", {}, S.data.shops ? "行事・物品・入金・名簿" : "行事・集計・名簿"))],
  ];
};

/* ---- 行事 ---- */

function eventTag(ev) {
  if (ev.status === "中止") return tag("中止", "off");
  if (!ev.attend) return tag("お知らせ", "off");
  var left = unanswered(ev), people = askedPeople(ev);
  if (left.length) return tag(people.length > 1 ? "未回答 " + left.length + "人" : "未回答", "todo");
  var mine = people.map(function (p) { return ev.answers[p.id]; }).filter(Boolean);
  if (!mine.length) return tag("受付は終わりました", "off");
  return tag(people.length > 1 ? "回答済み" : mine[0], "done");
}
function eventCard(ev) {
  return h("button", { type: "button", class: "btn left card", onclick: function () { go("event", { id: ev.id }); } },
    h("span", {}, dateText(ev.date) + " " + timeText(ev)), h("b", {}, ev.name), eventTag(ev));
}
function calendar() {
  var dated = S.data.events.filter(function (ev) { return ev.date; });
  if (!S.month) {
    var next = dated.filter(function (ev) { return ev.date >= S.data.today; })[0];
    S.month = (next ? next.date : S.data.today).slice(0, 7);
  }
  var y = Number(S.month.slice(0, 4)), m = Number(S.month.slice(5));
  function move(n) { S.month = new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); draw(history.state, true); }
  var cells = "日月火水木金土".split("").map(function (w) { return h("span", {}, w); });
  for (var i = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(); i > 0; i--) cells.push(h("div"));
  var days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  for (var d = 1; d <= days; d++) cells.push(dayCell(S.month + "-" + ("0" + d).slice(-2), d));
  function dayCell(date, n) {
    var list = dated.filter(function (ev) { return ev.date === date; }), cls = "day" + (date === S.data.today ? " today" : "");
    if (!list.length) return h("div", { class: cls }, n);
    return h("button", {
      type: "button", class: cls, "aria-label": dateText(date) + " 行事" + list.length + "件",
      onclick: function () { if (list.length === 1) go("event", { id: list[0].id }); else go("day", { date: date }); },
    }, n, h("i", {}, "●"));
  }
  return [
    h("div", { class: "month" }, h("strong", {}, y + "年" + m + "月"), button("前の月", function () { move(-1); }), button("次の月", function () { move(1); })),
    h("div", { class: "cal" }, cells),
    h("p", { class: "sub" }, "●の日を押すと、行事が開きます。"),
  ];
}
SCREENS.events = function () {
  var next = comingEvents();
  return [
    h("h1", {}, "行事・出欠"), calendar(), h("h2", {}, "これからの行事"),
    next.length ? next.map(eventCard) : h("p", {}, "今、決まっている行事はありません。"),
  ];
};
SCREENS.pastEvents = function () {
  var list = endedEvents();
  return [h("h1", {}, "終了した行事"), h("p", { class: "sub" }, "見るだけの画面です。変更はできません。"),
    list.length ? list.map(eventCard) : h("p", {}, "終了した行事は、まだありません。")];
};
SCREENS.day = function (p) {
  return [h("h1", {}, dateText(p.date)), S.data.events.filter(function (ev) { return ev.date === p.date; }).map(eventCard)];
};

function eventById(id) { return S.data.events.filter(function (e) { return e.id === id; })[0]; }
function setEvent(ev) { S.data.events = S.data.events.map(function (e) { return e.id === ev.id ? ev : e; }); }
function infoList(ev) {
  function line(k, v) { return v && h("div", {}, h("dt", {}, k), h("dd", {}, v)); }
  return h("dl", { class: "info" }, line("日にち", dateText(ev.date)), line("時間", timeText(ev)), line("場所", ev.place), line("内容", ev.note),
    ev.attend && ev.status !== "中止" && line("締め切り", ev.deadline && dateText(ev.deadline) + "まで"));
}
/** p.ask=聞く人 / p.done=受け付けた直後 / p.said=直前に受け付けた人の一言 */
SCREENS.event = function (p) {
  var ev = eventById(p.id);
  if (!ev) return [h("h1", {}, "この行事は見られなくなりました")];
  var people = askedPeople(ev), left = unanswered(ev);
  var ask = people.filter(function (x) { return x.id === p.ask; })[0] || (!p.done && left[0]);
  var out = [];
  if (p.done) out.push(h("div", { class: "ok", role: "status" }, h("strong", {}, "受け付けました"), p.said));
  else if (p.said) out.push(h("div", { class: "ok", role: "status" }, "受け付けました。", h("br"), p.said));
  out.push(h("h1", {}, ev.name));
  if (ev.status === "中止") out.push(h("div", { class: "ng stop" }, h("b", {}, "この行事は中止になりました。")));
  if (ev.status === "終了") out.push(endedNote("行事"));
  out.push(infoList(ev), ev.limited && h("p", { class: "sub" }, "選ばれた人だけへのご案内です。"));
  if (ev.open && ask) {
    out.push(h("p", { class: "ask" }, (p.said ? "次は " : "") + ask.name + "さんは？" + (ask.self ? "" : "（ご家族の分）")));
    out.push(ANSWERS.filter(function (a) { return a !== "直会だけ" || ev.naorai; }).map(function (a) {
      var now = ev.answers[ask.id] === a;
      return button(a, function () { sendAnswer(ev, ask, a); }, now ? "on" : "", now && "今の回答");
    }));
  } else if (ev.attend && people.length) {
    out.push(h("h2", {}, people.length > 1 ? "みなさんの回答" : "あなたの回答"));
    out.push(people.map(function (x) {
      var a = ev.answers[x.id] || "未回答";
      if (!ev.open) return h("p", {}, x.name + "さん： ", h("b", {}, a));
      return button(x.name + "さん： " + a, function () { go("event", { id: ev.id, ask: x.id }); }, "left", "変えるときは、ここを押す");
    }));
    if (!ev.open && ev.status !== "中止" && ev.status !== "終了") out.push(h("p", { class: "sub" }, "回答の受付は終わりました。変更は管理の人へ連絡してください。"));
  }
  if (ev.open && !ask) out.push(button(ev.myComment ? "コメントを直す" : "コメントを書く", function () { go("comment", { id: ev.id }); }, "", "書かなくてもOKです"));
  if (ev.comments.length) {
    out.push(h("h2", {}, "みんなのコメント"));
    out.push(ev.comments.map(function (c) { return h("div", { class: "voice" }, h("b", {}, c.name + "さん"), c.text); }));
  }
  return out;
};
function sendAnswer(ev, who, answer) {
  act("answer", { eventId: ev.id, memberId: who.id, answer: answer }, function (r) {
    setEvent(r.event);
    var said = who.name + "さん： " + answer, more = unanswered(r.event);
    if (more.length) go("event", { id: ev.id, ask: more[0].id, said: said }, true);
    else go("event", { id: ev.id, done: true, said: said }, true);
  });
}
SCREENS.comment = function (p) {
  var ev = eventById(p.id);
  return commentForm(ev.name, ev.myComment, "例：19時ごろ着きます", function (text) {
    act("comment", { eventId: ev.id, text: text }, function (r) { setEvent(r.event); history.back(); });
  });
};
/** コメントを書く欄。save(文) で送る。空の文は「消す」 */
function commentForm(title, now, example, save) {
  var box = h("textarea", { id: "comment", rows: 4, maxlength: 100, value: now, placeholder: example });
  var left = h("p", { class: "count" });
  function count() { left.textContent = "あと" + (100 - Array.from(box.value).length) + "文字"; }
  box.addEventListener("input", count); count();
  return [
    h("h1", {}, title), h("p", {}, h("b", {}, "みんなに見えます。"), "書かなくてもかまいません。"),
    h("label", { class: "field" }, h("span", {}, "コメント"), box), left,
    button("送る", function () { if (box.value.trim()) save(box.value); else box.focus(); }, "main"),
    now && button("コメントを消す", function () { save(""); }, "warn"),
  ];
}
