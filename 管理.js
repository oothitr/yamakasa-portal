/** 管理の画面。使えるかどうかはサーバーが毎回確かめる */
"use strict";

var A = { data: null, event: null }; // data=adminBoot の返事 / event=今見ている行事の集計

function adminLoad(then) { act("adminBoot", {}, function (r) { A.data = r; then(); }); }
/** 管理で変えた行事をメンバーの画面にも反映する */
function refreshMine() { Net.send("boot").then(setBoot, function () {}); }

SCREENS.admin = function () {
  return [
    h("h1", {}, "管理"),
    button("行事と集計", function () { adminLoad(function () { go("adEvents"); }); }, "left card", "行事を足す・修正する、出欠の人数を見る"),
    S.data.shops && button("物品と入金", openGoods, "left card", "販売を足す・修正する、申し込みと入金を見る"),
    S.data.canLibrary && button("配布資料（書庫）", function () { openLibrary("adLib"); }, "left card", "過去の書類・写真を入れる、直す"),
    button("名簿", function () { adminLoad(function () { go("adMembers"); }); }, "left card", "家族・LINEの登録・管理の人"),
    S.data.sends && button("LINEのお知らせ", function () { act("adminSends", {}, function (r) { A.sends = r; go("adSends"); }); }, "left card", "催促の予定、今月の残り、届かなかった人"),
  ];
};
SCREENS.adSends = function () {
  var r = A.sends;
  return [
    h("h1", {}, "LINEのお知らせ"),
    h("p", { class: "big" }, "今月の残り： " + r.left), h("p", { class: "sub" }, "今月送った分（控え・催促・全員へのお知らせ）： " + r.sent + "通"),
    h("h2", {}, "自動の催促"),
    h("p", {}, "締め切りの1週間前と、3日前から当日まで毎日、お昼の12時台に送ります。出欠を答えていない人と、支払いがまだの人だけに、本人のLINEへ届きます。"),
    h("p", {}, "今日これから送る人： " + (r.today.length ? r.today.length + "人（" + r.today.join("、") + "）" : "いません")),
    h("h2", {}, "今月、届かなかったお知らせ"),
    r.missed.length ? r.missed.map(function (x) { return h("p", {}, x.at + "　" + x.name + (/^\d+人$/.test(x.name) ? "　" : "さん　") + x.kind + "： " + x.result); }) : h("p", {}, "ありません。"),
  ];
};

/** 行事・販売を、案内する人(選んでいなければ全員)のLINEへ知らせる。人数と残りを見せてから送る */
function noticeButton(kind, id, target) {
  return S.data.canNotice && button(target && target.length ? "LINEで選んだ人に知らせる" : "LINEでみんなに知らせる", function () {
    act("adminNoticeCheck", { kind: kind, id: id }, function (r) {
      cover(h("p", { class: "big" }, r.people + "人のLINEに送りますか？"),
        h("p", {}, r.people + "通使います。" + (r.left === "" ? "" : "今月の残りは" + r.left + "通で、送った後は" + (r.left - r.people) + "通になります。")),
        r.missing && r.missing.length > 0 && h("p", { class: "ng" }, "LINEが届かない人： " + r.missing.join("、") + "。声をかけてください。"),
        r.last && h("p", { class: "ng" }, dateText(r.last.slice(0, 10)) + " " + r.last.slice(11) + " に一度送っています。"),
        h("p", { class: "letter" }, r.text),
        button("送る", function () { act("adminNoticeSend", { ticket: r.ticket }, function (x) { cover(h("p", { class: "big" }, x.people + "人に送りました。"), button("わかりました", function () { cover(); }, "main")); }); }, "main"),
        button("やめる", function () { cover(); }));
    });
  }, "main");
}

/* ---- 行事と集計 ---- */

function adEventCard(ev) {
  return h("button", { type: "button", class: "btn left card", onclick: function () { openEvent(ev.id); } },
    h("span", {}, dateText(ev.date) + " " + timeText(ev)), h("b", {}, ev.name),
    ev.attend && h("span", {}, "行事 " + ev.counts.event + "人 ／ 未回答 " + ev.counts["未回答"] + "人"),
    tag(ev.status, ev.status === "受付中" ? "done" : "off"));
}
function setAdEvent(r) {
  A.event = r;
  A.data.events = A.data.events.map(function (e) { return e.id === r.event.id ? r.event : e; });
}
function openEvent(id, replace) {
  act("adminEvent", { eventId: id }, function (r) { setAdEvent(r); go("adEvent", { id: id }, replace); });
}
SCREENS.adEvents = function () {
  var today = S.data.today, old = A.data.events.filter(function (e) { return e.status === "終了" || (e.date && e.date < today); });
  return [
    h("h1", {}, "行事と集計"), button("＋ 行事を足す", function () { go("adEventForm", {}); }, "main"),
    A.data.events.filter(function (e) { return old.indexOf(e) < 0; }).map(adEventCard),
    old.length > 0 && [h("h2", {}, "終わった行事"), old.reverse().map(adEventCard)],
  ];
};
var AD_FILTERS = ["全員", "未回答"].concat(ANSWERS, "コメントあり");
var HELP_LABELS = { "代わりに入力": "代わりに入力", "手助け": "手助けする人" }; // シートの「入力の手助け」の値と、画面の言い方
function helpOf(id) { return (A.data.members.filter(function (m) { return m.id === id; })[0] || {}).help || ""; }
/** 印の付いた人がいるときだけ、絞るボタンを足す */
function helpFilters() { return Object.keys(HELP_LABELS).filter(function (k) { return A.data.members.some(function (m) { return m.active && m.help === k; }); }); }
SCREENS.adEvent = function (p) {
  var ev = A.event.event, c = ev.counts, f = p.filter || "全員";
  function line(k, v, sum) { return h("tr", { class: sum && "sum" }, h("th", {}, k), h("td", {}, v + "人")); }
  function pass(r) { return HELP_LABELS[f] ? helpOf(r.id) === f : f === "全員" || (f === "コメントあり" ? r.comment : (r.answer || "未回答") === f); }
  var rows = A.event.rows.filter(pass);
  return [
    h("h1", {}, ev.name), tag(ev.status, ev.status === "受付中" ? "done" : "off"), infoList(ev), targetLine(ev.target, A.data.members),
    statusBox(ev.status, EVENT_STATUS_ASK, EVENT_STATUS_HELP, function (a) { setEventStatus(ev, a); }),
    ev.status === "受付中" && noticeButton("event", ev.id, ev.target),
    button("行事を修正する", function () { go("adEventForm", { id: ev.id }); }),
    (ev.status === "受付中" || ev.status === "終了") && button("この行事を中止にする", function () { setEventStatus(ev, "中止"); }, "warn"),
    S.data.canDelete && button("この行事を削除する", function () { deleteEvent(ev); }, "warn"),
    ev.attend && [
      h("h2", {}, "人数"),
      h("table", {}, h("tbody", {},
        line("行事の人数", c.event, true), line("　大人", c.eventAdult), line("　学生", c.eventStudent), line("　子ども", c.eventChild),
        ev.naorai && line("直会の人数", c.naorai, true),
        ANSWERS.filter(function (a) { return a !== "直会だけ" || ev.naorai; }).concat("未回答").map(function (a) { return line(a, c[a]); }))),
      ev.naorai && h("p", { class: "sub" }, "直会の人数は、「参加する」と「直会だけ」を足した数です。"),
      A.event.canExport && [
        h("h2", {}, "出欠集計表"), h("p", { class: "sub" }, "全員の答えとコメントが入った表です。"),
        h("div", { class: "pair" }, button("Excelで保存", function () { saveTable({ eventId: ev.id }, "xlsx"); }), button("PDFで保存", function () { saveTable({ eventId: ev.id }, "pdf"); })),
      ],
      h("h2", {}, "名前（押すと代わりに入力できます）"),
      h("div", { class: "pair three" }, AD_FILTERS.filter(function (a) { return a !== "直会だけ" || ev.naorai; }).concat(helpFilters()).map(function (a) {
        return button(HELP_LABELS[a] || a, function () { go("adEvent", { id: ev.id, filter: a }, true); }, a === f ? "on" : "");
      })),
      h("p", {}, (HELP_LABELS[f] || f) + "： " + rows.length + "人"),
      rows.map(function (r) {
        return h("button", { type: "button", class: "btn left", onclick: function () { go("adPerson", { id: r.id }); } },
          r.name + "（" + r.kubun + "）", h("small", {}, r.kubun === "保護者" ? "コメントのみ" : r.answer || "未回答"), helpOf(r.id) && h("small", {}, "【" + HELP_LABELS[helpOf(r.id)] + "】"), r.comment && h("small", {}, "「" + r.comment + "」"));
      }),
    ],
  ];
};
SCREENS.adPerson = function (p) {
  var ev = A.event.event, r = A.event.rows.filter(function (x) { return x.id === p.id; })[0];
  function send(action, more) {
    act(action, Object.assign({ eventId: ev.id, memberId: p.id }, more), function (res) { setAdEvent(res); refreshMine(); history.back(); });
  }
  if (!r) return [h("h1", {}, "この人は見つかりません")];
  return [
    h("h1", {}, r.name + "さん"), h("p", {}, ev.name + " ／ 今は「" + (r.answer || "未回答") + "」"),
    r.kubun !== "保護者" && [
      ANSWERS.filter(function (a) { return a !== "直会だけ" || ev.naorai; }).map(function (a) {
        return button(a, function () { send("adminAnswer", { answer: a }); }, r.answer === a ? "on" : "");
      }),
      r.answer && button("未回答に戻す", function () { send("adminAnswer", { answer: "" }); }, "warn"),
    ],
    r.comment && [h("h2", {}, "コメント"), h("div", { class: "voice" }, r.comment),
      button("コメントを消す", function () { confirmBox(r.name + "さんのコメントを消しますか？", "消す", function () { send("adminDeleteComment"); }); }, "warn")],
  ];
};

/* ---- 入力の部品 ---- */

function field(label, el) { return h("label", { class: "field" }, h("span", {}, label), el); }
/** 時刻を「時」と15分きざみの「分」で選ぶ。値は read() で "18:15"、決めない時は空。iPhoneの時刻の欄はきざみの指定が効かないため */
function timeBox(id, label, value) {
  var hours = [["", "決めない"]], mins = ["00", "15", "30", "45"], now = (value || "").split(":");
  for (var i = 5; i < 29; i++) hours.push([("0" + i % 24).slice(-2), i % 24 + "時"]); // 朝5時から並べる
  if (now[1] && mins.indexOf(now[1]) < 0) mins = mins.concat(now[1]).sort(); // 前に入れた半端な分は残す
  var hour = selectBox(id + "-h", hours, now[0], show), min = selectBox(id + "-m", mins.map(function (m) { return [m, Number(m) + "分"]; }), now[1] || "00");
  hour.setAttribute("aria-label", label + "の時"); min.setAttribute("aria-label", label + "の分");
  function show() { min.disabled = !hour.value; }
  show();
  var el = h("div", { class: "field", role: "group", "aria-label": label }, h("span", {}, label), h("div", { class: "pair" }, hour, min));
  el.read = function () { return hour.value ? hour.value + ":" + min.value : ""; };
  return el;
}
/** 押して選ぶボタン。値は wrap.value で読む */
function choice(label, options, value, onchange) {
  var wrap = h("div", { class: "field", role: "group", "aria-label": label }, h("span", {}, label)), row = h("div", { class: "pair three" });
  var list = options.map(function (o) {
    return button(o, function () { wrap.value = o; mark(); if (onchange) onchange(); }, "");
  });
  function mark() { list.forEach(function (b, i) { b.classList.toggle("on", options[i] === wrap.value); b.setAttribute("aria-pressed", options[i] === wrap.value); }); }
  row.append.apply(row, list); wrap.append(row); wrap.value = value; mark();
  return wrap;
}

/* ---- 案内する人(行事と販売で使う) ---- */

/** 案内の対象になる人。保護者は、子どもを選べば届くので出さない */
function targetHits(members, target) {
  return members.filter(function (m) { return m.active && m.kubun !== "保護者" && (target.indexOf(m.id) >= 0 || target.indexOf(m.group) >= 0); });
}
/** 役職ごとに、案内の対象になれる人をまとめる。[役職の言い方, 人たち] */
function targetGroups(members) {
  var all = members.filter(function (m) { return m.active && m.kubun !== "保護者"; });
  return AD_GROUPS.map(function (g) { return g[1]; }).concat(AD_NO_GROUP).map(function (label, i) {
    return [label, all.filter(function (m) { return groupNo(m) === i; })];
  }).filter(function (g) { return g[1].length; });
}
/** 役職の全員なら役職の名前だけ、6人以上なら人数、少なければ1人ずつの名前 */
function targetLine(target, members) {
  if (!target || !target.length) return null;
  var hits = targetHits(members, target), names = [];
  targetGroups(members).forEach(function (g) {
    var on = g[1].filter(function (m) { return hits.indexOf(m) >= 0; });
    if (!on.length) return;
    if (on.length === g[1].length) names.push(g[0]);
    else if (on.length > 5) names.push(g[0] + "の" + g[1].length + "人のうち" + on.length + "人");
    else on.forEach(function (m) { names.push(m.name + "さん"); });
  });
  return h("p", {}, h("b", {}, "案内する人： "), names.join("、") + "（" + hits.length + "人）");
}
/**
 * 全員か、チェックを付けた人だけか。役職を開くと1人ずつのチェックが出る。
 * 値は read() で、全員なら null。役職をまるごと選んでも会員IDで返す(後から名簿に入れた人へ、知らないうちに届かないように)
 */
function targetBox(target, members) {
  var picked = {}, marks = [], more = h("div"), sum = h("p", { "aria-live": "polite" }), found = h("div");
  targetHits(members, target || []).forEach(function (m) { picked[m.id] = true; });
  var mode = choice("案内する人", ["全員", "選んだ人だけ"], target && target.length ? "選んだ人だけ" : "全員", show);
  var find = h("input", { id: "t-find", type: "search", placeholder: "名前かよみの一部" });
  function person(m, sub) {
    var box = h("input", { type: "checkbox" });
    box.addEventListener("change", function () { picked[m.id] = box.checked; mark(); });
    var boss = m.boss && members.filter(function (x) { return x.id === m.boss; })[0];
    var el = h("label", { class: "check" }, box, h("span", {}, m.name, sub && h("small", {}, sub), boss && h("small", {}, boss.name + "さんに届きます")));
    marks.push(function () { box.checked = !!picked[m.id]; el.classList.toggle("on", box.checked); });
    return el;
  }
  var groups = targetGroups(members).map(function (g) {
    var count = h("small"), list = h("div", { class: "checks", hidden: true });
    function full() { return g[1].every(function (m) { return picked[m.id]; }); }
    var head = button(g[0], function () { list.hidden = !list.hidden; mark(); }, "left fold"); head.append(count);
    var all = button("", function () { var on = !full(); g[1].forEach(function (m) { picked[m.id] = on; }); mark(); });
    list.append.apply(list, [all].concat(g[1].map(function (m) { return person(m); })));
    marks.push(function () {
      var n = g[1].filter(function (m) { return picked[m.id]; }).length;
      count.textContent = g[1].length + "人のうち " + n + "人にチェック"; head.classList.toggle("some", n > 0);
      head.setAttribute("aria-expanded", !list.hidden); all.textContent = full() ? "全員のチェックを外す" : g[0] + "の全員にチェック";
    });
    return [head, list];
  });
  var fixed = marks.length;
  function ids() { return members.filter(function (m) { return picked[m.id]; }).map(function (m) { return m.id; }); }
  function mark() { marks.forEach(function (f) { f(); }); sum.textContent = "チェックした人は、合わせて" + ids().length + "人です。"; }
  function search() {
    var w = plain(find.value); marks.length = fixed;
    found.replaceChildren.apply(found, w ? targetHits(members, members.map(function (m) { return m.id; })).filter(function (m) { return plain(m.name + m.yomi).indexOf(w) >= 0; }).map(function (m) { return person(m, groupLabel(m)); }) : []);
    mark();
  }
  function plain(x) { return x.normalize("NFKC").replace(/\s/g, ""); }
  function show() { more.hidden = mode.value === "全員"; }
  find.addEventListener("input", search); mark(); show();
  more.append.apply(more, [h("p", { class: "sub" }, "チェックした人だけに見えて、チェックした人だけにLINEが届きます。子どもの分は、まとめて答える人に届きます。"),
    h("p", {}, h("b", {}, "役職を押すと、名前が出ます"))].concat(groups.reduce(function (a, g) { return a.concat(g); }, []),
    field("名前で探す（入れると下に出ます）", find), found, sum, h("p", { class: "sub" }, "後から名簿に入れた人は、ここでチェックを付けてください。")));
  var el = h("div", {}, mode, more);
  el.read = function () { return mode.value === "全員" ? null : ids(); };
  return el;
}

function deleteEvent(ev) {
  var n = ev.attend ? ANSWERS.reduce(function (t, a) { return t + ev.counts[a]; }, 0) : 0;
  confirmBox("「" + ev.name + "」を削除しますか？ みんなの画面からも管理の画面からも消えます。" + (n ? "もう" + n + "人分の回答が入っています。" : "") + "取りやめを知らせたい時は、「中止」にしてください。", "削除する", function () {
    act("adminDeleteEvent", { eventId: ev.id }, function (r) { A.data = r; refreshMine(); history.back(); });
  });
}
/** 行事を開いた画面の「状態」。押すと確かめてから変える */
var EVENT_STATUS_ASK = {
  "下書き": ["を下書きに戻しますか？ みんなの画面から消えます。", "下書きに戻す"],
  "受付中": ["を受付中にしますか？ 案内する人の画面に出ます。LINEのお知らせは送りません。", "受付中にする"],
  "終了": ["を終了にしますか？ みんなは回答できなくなり、「終了した行事」で見返すだけになります。", "終了にする"],
  "中止": ["を中止にしますか？ みんなの画面に「中止」と出ます。", "中止にする"],
};
var EVENT_STATUS_HELP = "「受付中」にすると、案内する人に見えます。「下書き」は管理の人だけに見えます。「終了」にすると、みんなは回答できなくなり、「終了した行事」で見返すだけになります。";
function setEventStatus(ev, status) {
  confirmBox("「" + ev.name + "」" + EVENT_STATUS_ASK[status][0], EVENT_STATUS_ASK[status][1], function () {
    var v = { status: status };
    ["id", "name", "date", "start", "end", "place", "note", "attend", "naorai", "deadline"].forEach(function (k) { v[k] = ev[k]; });
    act("adminSaveEvent", { event: v }, function (r) {
      A.data = r; refreshMine();
      act("adminEvent", { eventId: ev.id }, function (x) { setAdEvent(x); redraw(); });
    });
  });
}
/** 開いた画面の「状態」。今の状態を濃く出し、別の物を押したら onpick へ渡す(行事と販売で使う) */
function statusBox(now, asks, help, onpick) {
  return [h("h2", {}, "状態"),
    h("div", { class: "pair three" }, Object.keys(asks).map(function (a) {
      var b = button(a, function () { if (a !== now) onpick(a); }, a === now ? "on" : "");
      b.setAttribute("aria-pressed", a === now); return b;
    })), h("p", { class: "sub" }, help)];
}
SCREENS.adEventForm = function (p) {
  var ev = A.data.events.filter(function (e) { return e.id === p.id; })[0] ||
    { name: "", date: "", start: "", end: "", place: "", note: "", attend: true, naorai: false, deadline: "", status: "下書き" };
  var name = h("input", { id: "f-name", value: ev.name, maxlength: 40 }), date = h("input", { id: "f-date", type: "date", value: ev.date });
  var start = timeBox("f-start", "始まり", ev.start), end = timeBox("f-end", "終わり", ev.end);
  var place = h("input", { id: "f-place", value: ev.place, maxlength: 100 }), note = h("textarea", { id: "f-note", value: ev.note, maxlength: 1000 });
  var deadline = h("input", { id: "f-deadline", type: "date", value: ev.deadline });
  var attend = choice("出欠を取りますか？", ["取る", "お知らせだけ"], ev.attend ? "取る" : "お知らせだけ");
  var naorai = choice("直会はありますか？", ["ある", "ない"], ev.naorai ? "ある" : "ない");
  var status = choice("状態", ["下書き", "受付中", "終了", "中止"], ev.status);
  var target = S.data.canTarget && targetBox(ev.target, A.data.members);
  function save() {
    act("adminSaveEvent", { event: {
      id: p.id || "", name: name.value, date: date.value, start: start.read(), end: end.read(), place: place.value, note: note.value,
      attend: attend.value === "取る", naorai: naorai.value === "ある", deadline: deadline.value, status: status.value, target: target ? target.read() : undefined,
    } }, function (r) {
      A.data = r; refreshMine();
      if (p.id) act("adminEvent", { eventId: p.id }, function (x) { setAdEvent(x); history.back(); }); else openEvent(r.eventId, true);
    });
  }
  return [
    h("h1", {}, p.id ? "行事を修正する" : "行事を足す"),
    field("行事の名前", name), field("日にち", date), start, end,
    field("場所", place), field("持ち物などの説明", note), attend, naorai, field("回答の締め切り（この日の終わりまで）", deadline), target, status,
    h("p", { class: "sub" }, EVENT_STATUS_HELP),
    button("保存する", function () {
      if (status.value === "中止" && ev.status !== "中止") confirmBox("「" + ev.name + "」を中止にしますか？ みんなの画面に「中止」と出ます。", "中止にする", save); else save();
    }, "main"),
  ];
};

/* ---- 名簿 ---- */

var AD_MEMBER_FILTERS = {
  "全員": function () { return true; },
  "LINE未登録": function (m) { return m.active && !m.linked && !m.boss && m.kubun !== "子ども" && m.help !== "代わりに入力"; },
  "友だちでない": function (m) { return m.active && m.linked && m.friend !== "○"; },
  "確認が要る": function (m) { return !!m.note; },
  "代わりに入力": function (m) { return m.active && m.help === "代わりに入力"; },
  "手助けする人": function (m) { return m.active && m.help === "手助け"; },
};
/** 役職の並び順。[シートの「グループ」, 画面の言い方] */
var AD_GROUPS = [["役手拭", "役手拭"], ["役手経験者", "役手拭経験者"], ["功労者", "功労者"], ["一般・若手", "一般若手"], ["若手（学生）", "学生"], ["子供", "子ども"]];
var AD_NO_GROUP = "役職の分け方がまだの人";
function groupNo(m) {
  var i = AD_GROUPS.map(function (g) { return g[0]; }).indexOf(m.group);
  return i < 0 ? AD_GROUPS.length : i;
}
function groupLabel(m) { return (AD_GROUPS[groupNo(m)] || [])[1] || AD_NO_GROUP; }
/** [値, 表示] の一覧から選ぶ欄 */
function selectBox(id, options, value, onchange) {
  var el = h("select", { id: id }, options.map(function (o) { return h("option", { value: o[0] }, o[1]); }));
  el.value = value;
  if (onchange) el.addEventListener("change", onchange);
  return el;
}
function lineState(m) {
  if (!m.active) return "休止中";
  if (m.boss) return "まとめて答える人： " + memberName(m.boss);
  if (!m.linked && (m.kubun === "子ども" || m.help === "代わりに入力")) return "管理の人が代わりに入力";
  return (m.help === "手助け" ? "手助けする人・" : "") + (m.linked ? "LINE登録済み" + (m.friend === "○" ? "" : "・友だち追加がまだ") : "LINE未登録");
}
function memberName(id) { return (A.data.members.filter(function (m) { return m.id === id; })[0] || {}).name || "（不明）"; }
SCREENS.adMembers = function (p) {
  var f = p.filter || "全員", all = A.data.members, list = all.filter(AD_MEMBER_FILTERS[f]);
  var box = h("div"), find = h("input", { id: "find", type: "search", value: p.word || "" });
  var labels = AD_GROUPS.map(function (g) { return g[1]; }).concat(all.some(function (m) { return groupNo(m) === AD_GROUPS.length; }) ? AD_NO_GROUP : []);
  var group = selectBox("group", [["", "すべて"]].concat(labels.map(function (g) {
    return [g, g + "（" + all.filter(function (m) { return groupLabel(m) === g; }).length + "人）"];
  })), p.group || "", fill);
  var order = selectBox("order", [["", "役職の順"], ["yomi", "あいうえお順"]], p.order || "", fill);
  function state(filter) { return { filter: filter, word: find.value, group: group.value, order: order.value }; }
  function fill() {
    var w = find.value.normalize("NFKC").replace(/\s/g, "");
    var hit = list.filter(function (m) {
      return (!group.value || groupLabel(m) === group.value) && (m.name + m.yomi).replace(/\s/g, "").indexOf(w) >= 0;
    });
    // 役職の中は名簿(シート)の並びのまま
    if (order.value) hit.sort(function (a, b) { return a.yomi < b.yomi ? -1 : a.yomi > b.yomi ? 1 : 0; });
    else hit.sort(function (a, b) { return groupNo(a) - groupNo(b); });
    var out = [h("p", {}, f + "： " + hit.length + "人")], last = "";
    hit.forEach(function (m) {
      var g = groupLabel(m);
      if (!order.value && g !== last) out.push(h("h2", {}, g));
      last = g;
      out.push(h("button", { type: "button", class: "btn left", onclick: function () { go("adMember", { id: m.id }); } },
        m.name + "（" + m.kubun + "）" + (m.admin ? "・管理" : ""), order.value && h("small", {}, g), h("small", {}, lineState(m))));
    });
    box.replaceChildren.apply(box, out);
    // 1人を開いて戻ったときに、同じ絞り込みで出す
    if (history.state && history.state.n === "adMembers") history.replaceState({ n: "adMembers", p: state(f), d: history.state.d }, "");
  }
  find.addEventListener("input", fill);
  fill();
  return [
    h("h1", {}, "名簿"), button("＋ 人を足す", function () { go("adMember", {}); }, "main"),
    field("役職で絞る", group), field("並び順", order), field("名前で探す", find),
    h("div", { class: "pair" }, Object.keys(AD_MEMBER_FILTERS).slice(0, A.data.helps ? 6 : 4).map(function (k) {
      return button(k, function () { go("adMembers", state(k), true); }, k === f ? "on" : "");
    })),
    box,
  ];
};
SCREENS.adMember = function (p) {
  var m = A.data.members.filter(function (x) { return x.id === p.id; })[0] ||
    { name: "", yomi: "", kubun: "大人", boss: "", admin: false, active: true, linked: false };
  var name = h("input", { id: "m-name", value: m.name, maxlength: 40 }), yomi = h("input", { id: "m-yomi", value: m.yomi, maxlength: 60 });
  var kubun = choice("区分", ["大人", "学生", "子ども", "保護者"], m.kubun);
  // 役職の分け方を保存できるサーバーのときだけ出す
  var group = A.data.groups && selectBox("m-group", [["", "まだ決めない"]].concat(AD_GROUPS), m.group || "");
  var help = A.data.helps && selectBox("m-help", [["", "いらない（自分で答える）"], ["代わりに入力", "管理の人が代わりに入力（LINEを使わない）"], ["手助け", "手助けする（LINEは使う）"]], m.help || "");
  var boss = h("select", { id: "m-boss" }, h("option", { value: "" }, "なし（自分のLINEで答える）"),
    A.data.members.filter(function (x) { return (x.active && !x.boss && x.id !== m.id && x.kubun !== "子ども") || (m.boss && x.id === m.boss); })
      .map(function (x) { return h("option", { value: x.id }, x.name); }));
  boss.value = m.boss;
  var admin = choice("この人に管理者権限を付与しますか？", ["付与しない", "付与する"], m.admin ? "付与する" : "付与しない");
  var active = choice("状態", ["有効", "休止中"], m.active ? "有効" : "休止中");
  function done(r) { A.data = r; refreshMine(); history.back(); }
  return [
    h("h1", {}, p.id ? m.name : "人を足す"), p.id && h("p", {}, lineState(m)),
    m.note && h("div", { class: "ng" }, "確認すること： " + m.note),
    field("名前", name), field("よみ（名前を選ぶ画面の並びに使います）", yomi), kubun, group && field("役職の分け方（名簿の並びに使います）", group), field("まとめて答える人（子どもの分を答える親など）", boss),
    h("p", { class: "sub" }, "「保護者」は、名簿に載っていない親が子どもの分を答えるときに使います。人数には数えません。"),
    help && field("入力の手助け", help), admin, active,
    button("保存する", function () {
      act("adminSaveMember", { member: { id: p.id || "", name: name.value, yomi: yomi.value, kubun: kubun.value, group: group ? group.value : undefined, help: help ? help.value : undefined, boss: boss.value, admin: admin.value === "付与する", active: active.value === "有効" } }, done);
    }, "main"),
    m.linked && button("LINEの登録を解除する", function () {
      confirmBox(m.name + "さんのLINEの登録を解除しますか？ 本人は、もう一度名前を選び直せます。", "解除する", function () { act("adminUnlink", { memberId: m.id }, done); });
    }, "warn", "名前をまちがえて選んだときに使います"),
  ];
};
