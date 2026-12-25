/** 注文状況集計表(物品)と出欠集計表(行事。t.type が "event")を Excel と PDF にする。外の部品は使わず、端末の中だけで作る(どこにも送らない) */
var Out = (function () {
  "use strict";
  var TITLE = "注文状況集計表", TITLE_EV = "出欠集計表", enc = new TextEncoder();

  function titleOf(t) { return t.type === "event" ? TITLE_EV : TITLE; }
  function yen(n) { return String(n).replace(/\B(?=(\d{3})+$)/g, ",") + "円"; }
  function md(d) { return d ? Number(d.slice(5, 7)) + "/" + Number(d.slice(8, 10)) : ""; }
  function colLabel(c) { return c.name + (c.kind ? " " + c.kind : ""); }
  function infoText(t) {
    return ["申し込みの締め切り " + (md(t.close) || "未定"), "支払いの締め切り " + (md(t.pay) || "未定"), t.at.slice(0, 16) + " 時点"].join("　／　");
  }
  function fileName(t, ext) { return (t.name + "_" + titleOf(t) + "_" + t.at.slice(0, 10)).replace(/[\\\/:*?"<>|\s]+/g, "_") + "." + ext; }
  function join(parts) {
    var size = parts.reduce(function (n, p) { return n + p.length; }, 0), out = new Uint8Array(size), at = 0;
    parts.forEach(function (p) { out.set(p, at); at += p.length; });
    return out;
  }

  /* ---- zip(圧縮なし) ---- */
  var CRC = [];
  for (var i = 0; i < 256; i++) { var c = i; for (var k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xEDB88320 : c >>> 1; CRC.push(c >>> 0); }
  function crc32(b) { var c = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  /** [[値, バイト数], ...] を小さい桁から並べる */
  function le(list) {
    var out = [];
    list.forEach(function (x) { for (var i = 0; i < x[1]; i++) out.push(Math.floor(x[0] / Math.pow(256, i)) & 255); });
    return new Uint8Array(out);
  }
  function zip(files) {
    var parts = [], dir = [], at = 0;
    files.forEach(function (f) {
      var name = enc.encode(f[0]), body = enc.encode(f[1]);
      var same = [[20, 2], [0, 2], [0, 2], [0, 2], [33, 2], [crc32(body), 4], [body.length, 4], [body.length, 4], [name.length, 2], [0, 2]];
      var head = join([le([[0x04034b50, 4]].concat(same)), name]);
      parts.push(head, body);
      dir.push(join([le([[0x02014b50, 4], [20, 2]].concat(same, [[0, 2], [0, 2], [0, 2], [0, 4], [at, 4]])), name]));
      at += head.length + body.length;
    });
    var d = join(dir);
    return join(parts.concat([d, le([[0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [d.length, 4], [at, 4], [0, 2]])]));
  }

  /* ---- Excel ---- */
  function x(s) {
    return String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function colName(n) { var s = ""; for (n++; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; }
  // styles.xml の cellXfs の番号
  var ST = { title: 1, info: 0, head: 2, text: 3, qty: 4, yen: 5, check: 6, date: 7, sumText: 8, sumQty: 9, sumYen: 10, note: 11 };
  function styles() {
    var b = '<border><left/><right/><top/><bottom/></border><border>' + ["left", "right", "top", "bottom"].map(function (s) { return "<" + s + ' style="thin"><color rgb="FF8A8A8A"/></' + s + ">"; }).join("") + "</border>";
    function xf(num, font, fill, border, align, wrap) {
      return '<xf numFmtId="' + num + '" fontId="' + font + '" fillId="' + fill + '" borderId="' + border + '" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"' +
        (align ? ' horizontal="' + align + '"' : "") + (wrap ? ' wrapText="1"' : "") + "/></xf>";
    }
    function font(size, bold) { return "<font>" + (bold ? "<b/>" : "") + '<sz val="' + size + '"/><name val="游ゴシック"/></font>'; }
    var xfs = [xf(0, 0, 0, 0), xf(0, 2, 0, 0), xf(0, 1, 2, 1, "center", true), xf(0, 0, 0, 1), xf(3, 0, 0, 1, "center"), xf(3, 0, 0, 1, "right"),
      xf(0, 3, 0, 1, "center"), xf(0, 0, 0, 1, "center"), xf(0, 1, 3, 1), xf(3, 1, 3, 1, "center"), xf(3, 1, 3, 1, "right"), xf(0, 0, 0, 1, "", true)];
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="4">' +
      font(11) + font(11, true) + font(16, true) + font(16) + '</fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
      ["FFDCE6F3", "FFF4F2ED"].map(function (c) { return '<fill><patternFill patternType="solid"><fgColor rgb="' + c + '"/><bgColor indexed="64"/></patternFill></fill>'; }).join("") +
      '</fills><borders count="2">' + b + '</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="' + xfs.length + '">' + xfs.join("") + "</cellXfs></styleSheet>";
  }
  function cell(c, r, v, st, formula) {
    var at = '<c r="' + colName(c) + r + '" s="' + st + '"';
    if (formula) return at + "><f>" + x(formula) + "</f><v>" + v + "</v></c>";
    if (v === "" || v === null) return at + "/>";
    return typeof v === "number" ? at + "><v>" + v + "</v></c>" : at + ' t="inlineStr"><is><t xml:space="preserve">' + x(v) + "</t></is></c>";
  }
  function rowXml(r, cells, height) { return '<row r="' + r + '"' + (height ? ' ht="' + height + '" customHeight="1"' : "") + ">" + cells.join("") + "</row>"; }
  function xlsx(t) { return t.type === "event" ? xlsxEvent(t) : xlsxShop(t); }
  function xlsxShop(t) {
    var n = t.columns.length, C = { total: 2 + n, check: 3 + n, date: 4 + n, note: 5 + n }, rows = [], r0 = 5, last = r0 + t.rows.length - 1;
    function row(r, cells, height) { rows.push(rowXml(r, cells, height)); }
    function range(c) { return colName(c) + r0 + ":" + colName(c) + Math.max(last, r0); }
    row(1, [cell(0, 1, t.name + "　" + TITLE, ST.title)], 28);
    row(2, [cell(0, 2, infoText(t) + (t.how ? "　／　支払い方法 " + t.how.replace(/\s+/g, " ") : ""), ST.info)]);
    row(4, ["No.", "氏名"].concat(t.columns.map(colLabel), "合計（円）", "入金確認", "入金日", "コメント").map(function (h, c) { return cell(c, 4, h, ST.head); }), 40);
    t.rows.forEach(function (p, i) {
      var r = r0 + i;
      row(r, [cell(0, r, i + 1, ST.qty), cell(1, r, p.name, ST.text)].concat(p.qty.map(function (q, c) { return cell(2 + c, r, q || "", ST.qty); }),
        cell(C.total, r, p.total, ST.yen), cell(C.check, r, p.paid ? "☑" : "☐", ST.check), cell(C.date, r, md(p.paidAt), ST.date), cell(C.note, r, p.comment, ST.note)), 24);
    });
    var r = last + 1;
    function tail(c) { return [C.check, C.date, C.note].slice(c || 0).map(function (k) { return cell(k, r, "", ST.sumText); }); }
    row(r, [cell(0, r, "", ST.sumText), cell(1, r, "合計", ST.sumText)].concat(t.columns.map(function (c, i) { return cell(2 + i, r, c.qty, ST.sumQty, "SUM(" + range(2 + i) + ")"); }),
      cell(C.total, r, t.total, ST.sumYen, "SUM(" + range(C.total) + ")"), tail()), 24);
    r++;
    row(r, [cell(0, r, "", ST.sumText), cell(1, r, "品物ごとの金額（円）", ST.sumText)].concat(t.columns.map(function (c, i) { return cell(2 + i, r, c.sum, ST.sumYen); }), cell(C.total, r, t.total, ST.sumYen), tail()), 24);
    var sumRow = r - 1;
    [["入金済み（円）", t.paidTotal, "SUMIF(" + range(C.check) + ',"☑",' + range(C.total) + ")"], ["まだ（円）", t.total - t.paidTotal, colName(C.total) + sumRow + "-" + colName(C.total) + (r + 2)]].forEach(function (s, i) {
      row(r + 2 + i, [cell(1, r + 2 + i, s[0], ST.sumText), cell(C.total, r + 2 + i, s[1], ST.sumYen, s[2])], 24);
    });
    row(r + 5, [cell(1, r + 5, "入金確認は、マスを押すと ☑ を選べます。ここで変えてもポータルには反映しません。", ST.info)]);
    var widths = [5, 20].concat(t.columns.map(function (c) { return Math.max(9, Math.min(16, colLabel(c).length * 1.3)); }), 12, 10, 9, 34);
    return book(TITLE, widths, rows, "landscape", t.rows.length ? '<dataValidations count="1"><dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="' + range(C.check) + '"><formula1>"☐,☑"</formula1></dataValidation></dataValidations>' : "");
  }
  /** 出欠集計表。答えは「○」で付け、合計と人数は式にする */
  function xlsxEvent(t) {
    var ans = answersOf(t), A0 = 4, note = A0 + ans.length, r0 = 5, last = Math.max(r0, r0 + t.rows.length - 1), rows = [];
    function row(r, cells, height) { rows.push(rowXml(r, cells, height)); }
    function range(c) { return "$" + colName(c) + "$" + r0 + ":$" + colName(c) + "$" + last; }
    row(1, [cell(0, 1, t.name + "　" + TITLE_EV, ST.title)], 28);
    row(2, [cell(0, 2, eventInfo(t).join("　／　"), ST.info)]);
    row(4, ["No.", "氏名", "役職", "区分"].concat(ans, "コメント").map(function (h, c) { return cell(c, 4, h, ST.head); }), 30);
    t.rows.forEach(function (p, i) {
      var r = r0 + i;
      row(r, [cell(0, r, i + 1, ST.qty), cell(1, r, p.name, ST.text), cell(2, r, p.group, ST.text), cell(3, r, p.kubun, ST.date)]
        .concat(ans.map(function (a, c) { return cell(A0 + c, r, p.answer === a ? "○" : "", ST.date); }), cell(note, r, p.comment, ST.note)), p.comment.length > 20 ? 0 : 22);
    });
    var r = last + 1;
    row(r, ["", "合計", "", ""].map(function (v, c) { return cell(c, r, v, ST.sumText); }).concat(ans.map(function (a, c) { return cell(A0 + c, r, t.counts[a], ST.sumQty, "COUNTIF(" + range(A0 + c) + ',"○")'); }), cell(note, r, "", ST.sumText)), 24);
    var lines = [["行事の人数", t.counts.event, colName(A0) + r]].concat([["大人", "eventAdult"], ["学生", "eventStudent"], ["子ども", "eventChild"]].map(function (k) {
      return ["　うち" + k[0], t.counts[k[1]], "COUNTIFS(" + range(3) + ',"' + k[0] + '",' + range(A0) + ',"○")'];
    }), t.naorai ? [["直会の人数", t.counts.naorai, colName(A0) + r + "+" + colName(A0 + 1) + r]] : []);
    lines.forEach(function (l, i) { row(r + 2 + i, [cell(1, r + 2 + i, l[0], ST.sumText), cell(2, r + 2 + i, l[1], ST.sumQty, l[2])], 24); });
    row(r + 3 + lines.length, [cell(1, r + 3 + lines.length, "ここで変えてもポータルには反映しません。", ST.info)]);
    return book(TITLE_EV, [5, 20, 15, 9].concat(ans.map(function () { return 11; }), 40), rows, "portrait", "");
  }
  function answersOf(t) { return ["参加する"].concat(t.naorai ? ["直会だけ"] : [], "不参加", "未回答"); }
  function eventInfo(t) {
    var day = t.date ? md(t.date) + "(" + "日月火水木金土".charAt(new Date(t.date + "T00:00:00Z").getUTCDay()) + ")" : "未定";
    return ["日時 " + day + (t.start ? " " + t.start + "〜" + t.end : "")].concat(t.place ? ["場所 " + t.place.replace(/\s+/g, " ")] : [], ["回答の締め切り " + (md(t.deadline) || "なし"), t.at.slice(0, 16) + " 時点"]);
  }
  /** シート1枚のブック。見出しは4行目、そこまでと氏名の列を固定する */
  function book(title, widths, rows, turn, extra) {
    var NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"', XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    var REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships", PKG = "http://schemas.openxmlformats.org/package/2006/";
    var sheet = XML + "<worksheet " + NS + '><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0" workbookViewId="0"><pane xSplit="2" ySplit="4" topLeftCell="C5" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><cols>' +
      widths.map(function (w, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>'; }).join("") + "</cols><sheetData>" + rows.join("") + "</sheetData>" + extra +
      '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.2" footer="0.2"/><pageSetup paperSize="9" orientation="' + turn + '" fitToWidth="1" fitToHeight="0"/><headerFooter><oddFooter>&amp;C&amp;P / &amp;N</oddFooter></headerFooter></worksheet>';
    return zip([
      ["[Content_Types].xml", XML + '<Types xmlns="' + PKG + 'content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
        [["workbook", "sheet.main"], ["worksheets/sheet1", "worksheet"], ["styles", "styles"]].map(function (p) { return '<Override PartName="/xl/' + p[0] + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.' + p[1] + '+xml"/>'; }).join("") + "</Types>"],
      ["_rels/.rels", XML + '<Relationships xmlns="' + PKG + 'relationships"><Relationship Id="rId1" Type="' + REL + '/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ["xl/workbook.xml", XML + "<workbook " + NS + ' xmlns:r="' + REL + '"><sheets><sheet name="' + title + '" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm.Print_Titles" localSheetId="0">\'' + title + "'!$4:$4</definedName></definedNames></workbook>"],
      ["xl/_rels/workbook.xml.rels", XML + '<Relationships xmlns="' + PKG + 'relationships"><Relationship Id="rId1" Type="' + REL + '/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="' + REL + '/styles" Target="styles.xml"/></Relationships>'],
      ["xl/worksheets/sheet1.xml", sheet], ["xl/styles.xml", styles()],
    ]);
  }

  /* ---- PDF: A4(物品は横、行事は縦)の絵にしてまとめる(日本語の字体を持ち歩かないため) ---- */
  var W = 1123, H = 794, ZOOM = 2, ROW = 30, TOP = 104, FOOT = 44, X0 = 36;
  function pdfPages(t) { return t.type === "event" ? eventPages(t) : shopPages(t); }
  function shopPages(t) {
    var n = t.columns.length, fixed = { no: 34, name: 150, total: 92, check: 72, date: 58 }, room = W - X0 * 2 - 34 - 150 - 92 - 72 - 58;
    var each = n ? Math.min(88, Math.max(26, Math.floor((room - 120) / n))) : 0, note = Math.max(0, room - each * n);
    var widths = [fixed.no, fixed.name].concat(t.columns.map(function () { return each; }), fixed.total, fixed.check, fixed.date, note);
    var heads = ["No.", "氏名"].concat(t.columns.map(function (c) { return c.kind ? c.name + "\n" + c.kind : c.name; }), "合計", "入金確認", "入金日", "コメント");
    var lines = t.rows.map(function (p, i) { return { cells: [i + 1, p.name].concat(p.qty.map(function (q) { return q || ""; }), yen(p.total), p.paid, md(p.paidAt), p.comment) }; });
    lines.push({ sum: true, cells: ["", "合計（" + t.rows.length + "人）"].concat(t.columns.map(function (c) { return c.qty; }), yen(t.total), "", "", "入金済み " + yen(t.paidTotal)) });
    lines.push({ sum: true, cells: ["", "品物ごとの金額"].concat(t.columns.map(function (c) { return yen(c.sum); }), "", "", "", "まだ " + yen(t.total - t.paidTotal)) });
    // 種類が多くて列が細い時は、見出しと金額を縦向きに書く
    var tall = n > 0 && each < 60, head = tall ? 116 : 48, tail = lines.slice(-2), pages = [[]], room2 = H - TOP - head - FOOT, used = 0;
    if (tall) tail[1].h = 76;
    function high(list) { return list.reduce(function (t, l) { return t + (l.h || ROW); }, 0); }
    lines.slice(0, -2).map(function (l) { return [l]; }).concat([tail]).forEach(function (block) { // 合計の2行は分けない
      if (used + high(block) > room2) { pages.push([]); used = 0; }
      pages[pages.length - 1] = pages[pages.length - 1].concat(block); used += high(block);
    });
    return pages.map(function (list, no) { return drawPage(t, widths, heads, list, (no + 1) + " / " + pages.length, head, tall ? n : 0); });
  }
  /** 白い紙1枚と、字・枠を書く道具 */
  function paper(w0, h0) {
    var cv = document.createElement("canvas"), g = cv.getContext("2d");
    cv.width = w0 * ZOOM; cv.height = h0 * ZOOM; g.scale(ZOOM, ZOOM);
    g.fillStyle = "#fff"; g.fillRect(0, 0, w0, h0); g.textBaseline = "middle"; g.lineWidth = 1; g.strokeStyle = "#8a8a8a";
    function font(size, bold) { g.font = (bold ? "700 " : "400 ") + size + 'px "BIZ UDPGothic","Hiragino Sans","Noto Sans JP","Yu Gothic",sans-serif'; }
    /** 幅に入るまで字を小さくし、それでも入らなければ「…」で切る */
    function write(s, left, y, w, align, size, bold) {
      s = String(s);
      for (font(size, bold); size > 9 && g.measureText(s).width > w; font(size, bold)) size--;
      if (g.measureText(s).width > w) { var a = Array.from(s); while (a.length && g.measureText(a.join("") + "…").width > w) a.pop(); s = a.join("") + "…"; }
      g.fillStyle = "#1b1b1b"; g.textAlign = align; g.fillText(s, align === "center" ? left + w / 2 : align === "right" ? left + w : left, y);
    }
    function box(left, y, w, hgt, color) { if (w <= 0) return; if (color) { g.fillStyle = color; g.fillRect(left, y, w, hgt); } g.strokeRect(left, y, w, hgt); }
    return { cv: cv, g: g, font: font, write: write, box: box };
  }
  /** 出欠集計表(縦)。コメントは切らずに折り返し、その行を高くする */
  function eventPages(t) {
    var w0 = H, h0 = W, top = 150, head = 34, ans = answersOf(t), mark = 62, fixed = [34, 140, 108, 54], room = w0 - X0 * 2;
    var widths = fixed.concat(ans.map(function () { return mark; })); widths.push(room - widths.reduce(function (a, b) { return a + b; }, 0));
    var pen = paper(1, 1), last = widths.length - 1;
    function wrap(s, w) {
      var out = [], now = ""; pen.font(12);
      Array.from(s.replace(/\s+/g, " ")).forEach(function (ch) { if (now && pen.g.measureText(now + ch).width > w) { out.push(now); now = ""; } now += ch; });
      return now ? out.concat(now) : out;
    }
    var lines = t.rows.map(function (p, i) {
      var note = wrap(p.comment, widths[last] - 12);
      return { cells: [i + 1, p.name, p.group, p.kubun].concat(ans.map(function (a) { return p.answer === a ? "○" : ""; })), note: note, h: Math.max(26, note.length * 16 + 8) };
    });
    lines.push({ sum: true, h: 30, note: [], cells: ["", "合計", "", ""].concat(ans.map(function (a) { return t.counts[a]; })) });
    var pages = [[]], used = 0, most = h0 - top - head - FOOT;
    lines.forEach(function (l) { if (used + l.h > most) { pages.push([]); used = 0; } pages[pages.length - 1].push(l); used += l.h; });
    var c = t.counts, info = eventInfo(t), people = "行事の人数 " + c.event + "人（大人" + c.eventAdult + "・学生" + c.eventStudent + "・子ども" + c.eventChild + "）" + (t.naorai ? "　　直会の人数 " + c.naorai + "人" : "");
    return pages.map(function (list, no) {
      pen = paper(w0, h0);
      pen.write(t.name + "　" + TITLE_EV, X0, 40, room, "left", 24, true);
      pen.write(info.slice(0, -2).join("　／　"), X0, 70, room, "left", 13); pen.write(info.slice(-2).join("　／　"), X0, 91, room, "left", 13);
      pen.write(people, X0, 122, room, "left", 17, true);
      function row(y, hgt, cells, color, bold) {
        var at = X0;
        widths.forEach(function (w, i) {
          pen.box(at, y, w, hgt, color);
          if (cells[i] !== "" && cells[i] !== undefined) pen.write(cells[i], at + 5, y + hgt / 2 + 1, w - 10, !bold && (i === 1 || i === 2) ? "left" : "center", 14, bold);
          at += w;
        });
      }
      row(top, head, ["No.", "氏名", "役職", "区分"].concat(ans, "コメント"), "#dce6f3", true);
      var y = top + head;
      list.forEach(function (l) {
        row(y, l.h, l.cells, l.sum ? "#f4f2ed" : "", l.sum);
        l.note.forEach(function (s, i) { pen.write(s, w0 - X0 - widths[last] + 6, y + l.h / 2 + 1 + (i - (l.note.length - 1) / 2) * 16, widths[last] - 10, "left", 12); });
        y += l.h;
      });
      pen.write((no + 1) + " / " + pages.length, X0, h0 - 22, room, "center", 12);
      return pen.cv;
    });
  }
  function drawPage(t, widths, heads, list, foot, HEAD, narrow) {
    var pen = paper(W, H), g = pen.g, write = pen.write, box = pen.box;
    write(t.name + "　" + TITLE, X0, 42, W - X0 * 2, "left", 24, true);
    write(infoText(t), X0, 70, W - X0 * 2, "left", 13);
    if (t.how) write("支払い方法 " + t.how.replace(/\s+/g, " "), X0, 89, W - X0 * 2, "left", 13);
    /** 下から上へ読む縦向き */
    function turned(s, left, y, w, hgt, bold) { g.save(); g.translate(left + w / 2, y + hgt / 2); g.rotate(-Math.PI / 2); write(s, -hgt / 2 + 5, 1, hgt - 10, "center", 13, bold); g.restore(); }
    var left = X0, L = widths.length;
    heads.forEach(function (s, c) {
      box(left, TOP, widths[c], HEAD, "#dce6f3");
      if (c >= 2 && c < 2 + narrow) { turned(s.replace("\n", " "), left, TOP, widths[c], HEAD, true); left += widths[c]; return; }
      var two = String(s).split("\n");
      two.forEach(function (p, i) { if (widths[c] > 0) write(p, left + 3, TOP + HEAD / 2 + (i - (two.length - 1) / 2) * 18, widths[c] - 6, "center", 13, true); });
      left += widths[c];
    });
    var y = TOP + HEAD;
    list.forEach(function (line) {
      var at = X0, hgt = line.h || ROW;
      line.cells.forEach(function (v, c) {
        var w = widths[c]; box(at, y, w, hgt, line.sum ? "#f4f2ed" : "");
        if (c === L - 3 && !line.sum) checkBox(g, at + w / 2 - 9, y + ROW / 2 - 9, v);
        else if (line.h && c >= 2 && c < 2 + narrow) turned(v, at, y, w, hgt, true);
        else if (v !== "" && w > 0) write(v, at + 6, y + hgt / 2 + 1, w - 12, c === 1 || c === L - 1 ? "left" : c === L - 4 ? "right" : "center", 14, line.sum);
        at += w;
      });
      y += hgt;
    });
    write(foot, X0, H - 22, W - X0 * 2, "center", 12);
    return pen.cv;
  }
  function checkBox(g, left, top, on) {
    g.save(); g.strokeStyle = "#1b1b1b"; g.lineWidth = 1.5; g.strokeRect(left, top, 18, 18);
    if (on) { g.lineWidth = 3; g.beginPath(); g.moveTo(left + 3, top + 9); g.lineTo(left + 8, top + 14); g.lineTo(left + 16, top + 3); g.stroke(); }
    g.restore();
  }
  function pdf(t) {
    var parts = [], at = [], size = 0;
    function put(v) { var b = typeof v === "string" ? enc.encode(v) : v; parts.push(b); size += b.length; }
    function obj(n, head, body) { at[n] = size; put(n + " 0 obj\n" + head); if (body) { put("\nstream\n"); put(body); put("\nendstream"); } put("\nendobj\n"); }
    var pages = pdfPages(t), size0 = t.type === "event" ? ["595.28", "841.89"] : ["841.89", "595.28"];
    put("%PDF-1.4\n");
    obj(1, "<</Type/Catalog/Pages 2 0 R>>");
    obj(2, "<</Type/Pages/Count " + pages.length + "/Kids[" + pages.map(function (_, i) { return (3 + i * 3) + " 0 R"; }).join(" ") + "]>>");
    pages.forEach(function (cv, i) {
      var n = 3 + i * 3, bin = atob(cv.toDataURL("image/jpeg", 0.9).split(",")[1]), img = new Uint8Array(bin.length);
      for (var k = 0; k < bin.length; k++) img[k] = bin.charCodeAt(k);
      var draw = enc.encode("q " + size0[0] + " 0 0 " + size0[1] + " 0 0 cm /I Do Q");
      obj(n, "<</Type/Page/Parent 2 0 R/MediaBox[0 0 " + size0.join(" ") + "]/Contents " + (n + 1) + " 0 R/Resources<</XObject<</I " + (n + 2) + " 0 R>>>>>>");
      obj(n + 1, "<</Length " + draw.length + ">>", draw);
      obj(n + 2, "<</Type/XObject/Subtype/Image/Width " + cv.width + "/Height " + cv.height + "/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length " + img.length + ">>", img);
    });
    var start = size, count = 3 + pages.length * 3;
    put("xref\n0 " + count + "\n0000000000 65535 f \n" + at.slice(1).map(function (p) { return ("000000000" + p).slice(-10) + " 00000 n \n"; }).join("") + "trailer\n<</Size " + count + "/Root 1 0 R>>\nstartxref\n" + start + "\n%%EOF\n");
    return join(parts);
  }

  var KINDS = {
    xlsx: { make: xlsx, type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }, pdf: { make: pdf, type: "application/pdf" },
  };
  function save(t, ext) {
    var url = URL.createObjectURL(new Blob([KINDS[ext].make(t)], { type: KINDS[ext].type }));
    var a = document.createElement("a"); a.href = url; a.download = fileName(t, ext);
    document.body.append(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }
  return { save: save, xlsx: xlsx, pdf: pdf, pdfPages: pdfPages, fileName: fileName };
})();
