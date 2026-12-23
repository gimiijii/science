// 탐구 결과 정리: 엑셀(.xlsx)이나 CSV 파일을 올리면 그래프를 저절로 그려요. (page.js, xlsx.js 다음에 불러와요)
// 저장: store "csv" = { name, head: [...], rows: [[...]], x, ys: [...], type, avg, notes: [...] }
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var COLORS = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17"];
  var MAX_SERIES = COLORS.length;
  var MAX_FILE = 5 * 1024 * 1024;
  var MAX_SAVE = 250000; // 계정 저장 한도(90만 글자)를 넘지 않게 표 내용은 여기까지만
  var INK = "#3a2e05", MUTED = "#7a6a2c", SURFACE = "#fffdf0";
  var UNIT = /^([a-zA-Z%°℃℉µμΩ²³\/·.\-0-9]{1,8}|초|분|시간|일|도|개|원|번|회|점|명|마리)$/;
  var TRIAL = /^((제\s*)?\d+\s*(회|차|번|번째|회차|차시)(\s*측정)?|(측정|실험|시도|반복|trial|test|run)\s*[_#-]?\s*\d+(\s*(회|차|번))?)$/i;
  var INDEX = /^(번호|순번|순서|연번|no\.?|#|index|id)$/i;
  var SUMMARY = /^(평균|평균값|합계|총합|표준\s*편차|average|avg|mean|sum|total|sd|stdev)/i;
  var state = null, G = window.scienceGraph;
  function raw() { return /^(dot|fit|inverse)$/.test(state.type); } // 평균 대신 잰 값을 모두 점으로 그리는 모양

  // ───── 파일 읽기 ─────
  // 엑셀에서 저장한 CSV는 한글이 EUC-KR인 때가 많아서, UTF-8로 안 읽히면 EUC-KR로 읽어요.
  function decode(buf) {
    var b = new Uint8Array(buf);
    if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder("utf-16le").decode(b);
    if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder("utf-16be").decode(b);
    try { return new TextDecoder("utf-8", { fatal: true }).decode(b); }
    catch (e) { return new TextDecoder("euc-kr").decode(b); }
  }
  function split(text, sep) {
    var out = [], row = [], cell = "", q = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (q) {
        if (c !== '"') cell += c;
        else if (text[i + 1] === '"') { cell += '"'; i++; }
        else q = false;
      } else if (c === '"' && !cell.trim()) { q = true; cell = ""; }
      else if (c === sep) { row.push(cell.trim()); cell = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(cell.trim()); out.push(row); row = []; cell = "";
      } else cell += c;
    }
    row.push(cell.trim()); out.push(row);
    return out.filter(function (r) { return r.some(Boolean); });
  }
  function sepOf(text) {
    var lines = text.split(/\r\n|\r|\n/).filter(function (l) { return l.trim(); }).slice(0, 30);
    var best = ",", most = 0;
    [",", "\t", ";"].forEach(function (s) {
      var n = lines.filter(function (l) { return l.indexOf(s) >= 0; }).length;
      if (n > most) { most = n; best = s; }
    });
    return best;
  }

  // "12.5", "1,234", "23℃", "10 g" → { v: 숫자, u: 단위 }. 숫자가 아니면 null
  function number(s) {
    var m = String(s).trim().replace(/^[−–]/, "-").match(/^([-+]?(?:\d{1,3}(?:,\d{3})+|\d+)?(?:\.\d+)?(?:[eE][-+]?\d+)?)\s*(.*)$/);
    if (!m || !/\d/.test(m[1]) || (m[2] && (!UNIT.test(m[2]) || /^[\d.\-\/]/.test(m[2])))) return null;
    var v = parseFloat(m[1].replace(/,/g, ""));
    return isFinite(v) ? { v: v, u: m[2] } : null;
  }
  // 날짜·시각 → { v: 초, date: 날짜가 있나, clock: 시각이 있나 }
  function time(s) {
    var m = String(s).trim().match(/^(?:(\d{4})\s*[-.\/년]\s*(\d{1,2})\s*[-.\/월]\s*(\d{1,2})\s*[.일]?)?[T\s]*(?:(오전|오후|AM|PM)?\s*(\d{1,2}):(\d{2})(?::(\d{2}(?:\.\d+)?))?\s*(AM|PM)?)?Z?$/i);
    if (!m || (!m[1] && !m[5])) return null;
    var v = m[1] ? Date.UTC(+m[1], m[2] - 1, +m[3]) / 1000 : 0;
    if (m[5]) {
      var h = +m[5], half = (m[4] || m[8] || "").toUpperCase();
      if (/오후|PM/.test(half) && h < 12) h += 12;
      if (/오전|AM/.test(half) && h === 12) h = 0;
      v += h * 3600 + m[6] * 60 + (+m[7] || 0);
    }
    return { v: v, date: !!m[1], clock: !!m[5] };
  }

  // 글자 → { head, rows }. 앞에 붙은 설명 줄은 건너뛰고 제목 줄을 찾아요.
  function parse(text) {
    text = text.replace(/^\ufeff/, "");
    return table(split(text, sepOf(text)));
  }
  function table(all) {
    // 엑셀에서 표를 B열부터 만들었거나 사이를 띄운 경우: 통째로 빈 칸은 빼요
    var some = [];
    all.forEach(function (r) { r.forEach(function (c, i) { if (c) some[i] = true; }); });
    all = all.map(function (r) { return r.filter(function (_, i) { return some[i]; }); });
    if (!all.length) throw new Error("파일이 비어 있어요");
    var isData = function (r) {
      return r.filter(Boolean).length >= 2 && r.slice(1).some(function (c) { return number(c); });
    };
    var at = all.findIndex(function (r, i) { return isData(r) && (!all[i + 1] || isData(all[i + 1])); });
    if (at < 0) at = all.findIndex(isData);
    if (at < 0) throw new Error("숫자가 있는 칸을 못 찾았어요. 첫 칸은 조건이나 시간, 다음 칸은 잰 값으로 만들어 주세요");
    // 첫 줄의 값이 비었거나 "없음"이면 제목 줄로 착각하지 않게 위로 올라가며 확인해요
    var names = new Set(all.slice(at).map(function (r) { return r[0]; }).filter(Boolean));
    while (at > 0) {
      var up = all[at - 1], vals = up.slice(1);
      var lost = up[0] && vals.length && vals.every(function (c) { return /^(|-+|없음|실패|오류|x|n\/?a|nan|null)$/i.test(c); });
      if (up.length < 2 || !(number(up[0]) || time(up[0]) || names.has(up[0]) || lost)) break;
      at--;
    }
    var first = all[at], head;
    // "천,1,2,3" 이나 "시간,10,20"처럼 숫자가 섞인 제목 줄
    var seq = first.length > 2 && !number(first[0]) && first.slice(1).every(function (c, i) { return c === String(i + 1); });
    var body = all.slice(at + 1);
    var overNumbers = first[0] && !number(first[0]) && !time(first[0]) && body.length > 0 && body.every(function (r) { return number(r[0]) || time(r[0]); });
    if (seq || overNumbers) {
      head = first.map(function (c, i) { return seq && i ? c + "회" : c; }); at++;
    } else if (at > 0 && all[at - 1].filter(Boolean).length >= 2) {
      head = all[at - 1].slice();
      var unitRow = head.every(function (c) { return !c || /^[(\[].*[)\]]$/.test(c); });
      if (unitRow && at > 1) head = head.map(function (c, i) { return (all[at - 2][i] || "") + c; });
    } else head = [];
    var rows = all.slice(at);
    var w = Math.max.apply(null, [head.length].concat(rows.map(function (r) { return r.length; })));
    while (w > 1 && !head[w - 1] && rows.every(function (r) { return !r[w - 1]; })) w--;
    var full = function (r) { r = r.slice(0, w); while (r.length < w) r.push(""); return r; };
    return { head: full(head).map(function (c, i) { return c || (i + 1) + "번째 칸"; }), rows: rows.map(full) };
  }
  function flip(t) {
    var grid = [t.head].concat(t.rows);
    var turned = grid[0].map(function (_, c) { return grid.map(function (r) { return r[c]; }); });
    return { head: turned[0].map(function (c, i) { return c || (i + 1) + "번째 칸"; }), rows: turned.slice(1) };
  }

  // ───── 칸(열) 살펴보기 ─────
  function unitOf(head) {
    var m = head.match(/^(.*?)\s*[(\[]\s*([^()\[\]]+?)\s*[)\]]$/);
    return m && UNIT.test(m[2]) ? { base: m[1].trim(), unit: m[2] } : { base: head, unit: "" };
  }
  function column(c) {
    var cells = state.rows.map(function (r) { return r[c]; });
    var full = cells.filter(Boolean), ns = cells.map(number), count = {};
    ns.forEach(function (n) { if (n && n.u) count[n.u] = (count[n.u] || 0) + 1; });
    var u = Object.keys(count).sort(function (a, b) { return count[b] - count[a]; })[0] || "";
    // 단위가 섞여 있으면(500 g, 1 kg) 가장 많은 단위만 숫자로 봐요
    var vals = ns.map(function (n) { return n && (!n.u || n.u === u) ? n.v : null; });
    var good = vals.filter(function (v) { return v != null; }).length;
    var h = unitOf(state.head[c]);
    var col = { i: c, head: state.head[c], base: h.base, unit: h.unit || u, cells: cells, vals: vals, kind: "text",
      bad: full.length - good, isNum: good > 0 && good >= full.length / 2, uniq: new Set(full).size };
    if (full.length && good === full.length) col.kind = "num";
    else {
      var ts = cells.map(time), ok = ts.filter(Boolean);
      var same = ok.every(function (x) { return x.date === ok[0].date && x.clock === ok[0].clock; });
      if (full.length && ok.length === full.length && same) {
        var add = 0, prev = null;
        col.kind = "time"; col.date = ok[0].date; col.clock = ok[0].clock; col.isNum = false;
        col.xs = ts.map(function (x) {
          if (!x) return null;
          if (!x.date && prev != null && prev - x.v > 43200) add += 86400; // 자정을 넘긴 기록
          prev = x.v; return x.v + add;
        });
      }
    }
    if (col.kind === "num") col.xs = vals;
    return col;
  }
  var cols = [];
  function readCols() {
    cols = state.head.map(function (_, i) { return column(i); });
    // 온도(A), 온도(B)처럼 이름이 같으면 괄호 안은 단위가 아니라 구별 이름이에요
    cols.forEach(function (a) {
      if (cols.some(function (b) { return b !== a && b.base === a.base && b.head !== a.head; })) { a.twin = true; }
    });
    cols.forEach(function (a) { if (a.twin) { a.base = a.head; a.unit = ""; } });
  }
  // 선을 껐다 켜도 남은 선의 색이 바뀌지 않게, 색은 파일 속 칸 순서로 정해요
  function colorOf(ys) {
    var nums = cols.filter(function (c) { return c.isNum; }), used = {}, out = {};
    ys.forEach(function (c) {
      var k = nums.indexOf(c) - (nums[0].i === state.x ? 1 : 0);
      k = Math.max(k, 0) % COLORS.length;
      while (used[k]) k = (k + 1) % COLORS.length;
      used[k] = true; out[c.i] = COLORS[k];
    });
    return out;
  }
  // 단위가 같은 칸끼리만 평균을 낼 수 있어요
  function canAvg() {
    return state.ys.length > 1 && state.ys.every(function (i) { return cols[i].unit === cols[state.ys[0]].unit; });
  }
  function isTrial(c) { return TRIAL.test(c.base); }
  function choose() {
    readCols();
    var pick = cols.filter(function (c) { return !INDEX.test(c.base); });
    if (pick.length < 2) pick = cols;
    var x = pick.find(function (c) { return c.uniq > 1; }) || pick[0];
    // 뒤쪽에 잰 값이 하나도 안 남으면 첫 칸을 가로축으로
    var ysFor = function (x) { return pick.filter(function (c) { return c !== x && c.isNum; }); };
    var ys = ysFor(x);
    if (!ys.length) { x = cols[0]; ys = cols.filter(function (c) { return c !== x && c.isNum; }); }
    if (!ys.length) throw new Error("그래프로 그릴 숫자 칸을 못 찾았어요");
    var plain = ys.filter(function (c) { return !SUMMARY.test(c.base); });
    var trials = plain.filter(isTrial);
    state.avg = trials.length > 1 && trials.every(function (c) { return c.unit === trials[0].unit; });
    if (state.avg) ys = trials; else if (plain.length) ys = plain;
    state.x = x.i;
    state.ys = ys.slice(0, state.avg ? ys.length : MAX_SERIES).map(function (c) { return c.i; });
    state.type = x.kind === "text" ? "bar" : "line";
  }

  // ───── 그래프에 쓸 값 만들기 ─────
  function mean(a) { return a.reduce(function (p, q) { return p + q; }, 0) / a.length; }
  function fmt(v) {
    if (v === 0) return "0";
    var a = Math.abs(v);
    if (a >= 1e9 || a < 1e-4) return v.toExponential(2);
    return String(+v.toFixed(a >= 100 ? 1 : a >= 1 ? 2 : 5));
  }
  function clip(s, n) { return s.length > n ? s.slice(0, Math.max(1, n - 1)) + "…" : s; }
  function two(n) { return (n < 10 ? "0" : "") + n; }
  function timeText(v, c, step) {
    var d = new Date(v * 1000), hm;
    var day = (d.getUTCMonth() + 1) + "/" + d.getUTCDate();
    if (!c.clock) return day;
    var h = c.date ? d.getUTCHours() : Math.floor(v / 3600) % 24;
    hm = h + ":" + two(d.getUTCMinutes()) + (step < 60 ? ":" + two(d.getUTCSeconds()) : "");
    if (!c.date) return hm;
    return step >= 86400 ? day : step ? hm : day + " " + hm + ":" + two(d.getUTCSeconds());
  }

  function build() {
    var x = cols[state.x], ys = state.ys.map(function (i) { return cols[i]; });
    var cat = x.kind === "text" || state.type === "bar";
    var keys = [], pos = new Map();
    state.rows.forEach(function (_, r) {
      var k = x.kind === "text" ? x.cells[r] : x.xs[r];
      if (k === "" || k == null || pos.has(k)) return;
      pos.set(k, 0); keys.push(k);
    });
    if (x.kind !== "text") keys.sort(function (a, b) { return a - b; });
    keys.forEach(function (k, i) { pos.set(k, i); });
    var label = keys.map(function (k) { return x.kind === "time" ? timeText(k, x, 0) : x.kind === "num" ? fmt(k) : k; });
    var repeated = false, gone = 0;
    function series(name, list, color) {
      var g = keys.map(function () { return []; });
      list.forEach(function (c) {
        c.vals.forEach(function (v, r) {
          var k = x.kind === "text" ? x.cells[r] : x.xs[r];
          if (v != null && pos.has(k)) g[pos.get(k)].push(v);
        });
        gone += c.bad;
      });
      if (list.length === 1 && g.some(function (a) { return a.length > 1; })) repeated = true;
      return { name: name, color: color, raw: g, v: g.map(function (a) { return a.length ? mean(a) : null; }) };
    }
    var panels = [];
    if (state.avg && ys.length > 1) {
      var units = ys.map(function (c) { return c.unit; });
      panels.push({ title: units[0] ? "평균 (" + units[0] + ")" : "평균", series: [series("평균", ys, COLORS[0])] });
      if (raw()) panels[0].title = units[0] ? "잰 값 (" + units[0] + ")" : "잰 값";
    } else {
      // 단위가 다르면 세로축을 같이 쓸 수 없어서 그래프를 나눠요
      var size = ys.map(function (c) { return c.vals.reduce(function (m, v) { return v == null ? m : Math.max(m, Math.abs(v)); }, 0); });
      var big = Math.max.apply(null, size), small = Math.min.apply(null, size);
      var apart = !ys.some(function (c) { return c.unit; }) && small > 0 && big / small >= 10;
      var by = {}, color = colorOf(ys);
      ys.forEach(function (c) {
        var key = apart ? "#" + c.i : "u" + c.unit;
        if (!by[key]) { by[key] = { list: [], unit: c.unit }; panels.push(by[key]); }
        by[key].list.push(series(c.base, [c], color[c.i]));
      });
      panels = panels.map(function (p) {
        var one = p.list.length === 1;
        return { title: one ? p.list[0].name + (p.unit ? " (" + p.unit + ")" : "") : p.unit ? "잰 값 (" + p.unit + ")" : "잰 값", series: p.list };
      });
    }
    return { x: x, cat: cat, keys: keys, label: label, panels: panels, repeated: repeated, gone: gone };
  }

  // ───── 그리기 ─────
  function niceStep(raw) {
    var p = Math.pow(10, Math.floor(Math.log10(raw))), n = raw / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
  }
  function ticks(lo, hi, count, isTime) {
    var raw = (hi - lo) / count, step = niceStep(raw);
    if (isTime) {
      var steps = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 10800, 21600, 43200, 86400];
      step = steps.find(function (s) { return s >= raw; }) || Math.ceil(raw / 86400) * 86400;
    }
    var out = [];
    for (var i = Math.ceil(lo / step - 1e-9); i * step <= hi + step * 1e-9; i++) out.push(+(i * step).toPrecision(12));
    return { at: out, step: step };
  }
  function txt(x, y, s, o) {
    o = o || {};
    return '<text x="' + x + '" y="' + y + '" text-anchor="' + (o.a || "middle") + '" font-size="' + (o.s || 13) + '" fill="' + (o.f || MUTED) + '"' + (o.b ? ' font-weight="700"' : "") + (o.t ? ' transform="' + o.t + '"' : "") + ">" + esc(s) + "</text>";
  }
  function drawPanel(host, d, p) {
    var W = Math.max(280, Math.round(host.clientWidth || 640)), H = Math.max(320, Math.min(480, Math.round(W * 0.45))), T = 26, B = 56, R = 18;
    var all = [];
    p.series.forEach(function (s) { (raw() ? [].concat.apply([], s.raw) : s.v).forEach(function (v) { if (v != null) all.push(v); }); });
    // 추세선·반비례 곡선: 점들에 가장 가까운 선. 세로 눈금에 곡선 끝도 들어가게 먼저 계산해요
    var fits = [], notes = [];
    if (/^(fit|inverse)$/.test(state.type)) p.series.forEach(function (s, j) {
      if (d.x.kind === "text") return;
      var pts = [], t0 = d.x.kind === "time" ? d.keys[0] : 0;
      s.raw.forEach(function (a, i) { a.forEach(function (v) { pts.push([d.keys[i] - t0, v]); }); });
      var f = pts.length && (state.type === "fit" ? G.fitLine : G.fitInverse)(pts);
      if (!f) return;
      var a = pts[0][0], b = pts[pts.length - 1][0];
      fits[j] = []; for (var i = 0; i <= 60; i++) { var v = a + (b - a) * i / 60; fits[j].push([v + t0, f.f(v)]); all.push(f.f(v)); }
      if (d.x.kind === "num") notes.push((p.series.length > 1 ? s.name + ": " : "") + f.eq + (f.far ? " (점들이 곡선에서 멀어요. 반비례가 아닐 수도 있어요)" : ""));
    });
    if (!all.length) { host.innerHTML = '<p class="empty">그릴 숫자가 없어요</p>'; return; }
    var lo = all.reduce(function (a, b) { return Math.min(a, b); }), hi = all.reduce(function (a, b) { return Math.max(a, b); });
    if (state.type === "bar") { lo = Math.min(0, lo); hi = Math.max(0, hi); }
    if (lo === hi) { var pad = Math.abs(lo) * 0.1 || 1; if (state.type !== "bar" || !lo) { lo -= state.type === "bar" ? 0 : pad; } hi += pad; }
    var yt = ticks(lo, hi, 5);
    lo = Math.min(lo, Math.floor(lo / yt.step + 1e-9) * yt.step); hi = Math.max(hi, Math.ceil(hi / yt.step - 1e-9) * yt.step);
    yt = ticks(lo, hi, (hi - lo) / yt.step);
    var ylab = yt.at.map(fmt);
    var L = 34 + Math.max.apply(null, ylab.map(function (s) { return s.length; })) * 8;
    var y = function (v) { return +(T + (H - T - B) * (hi - v) / (hi - lo)).toFixed(1); };
    var n = d.keys.length, band = (W - L - R) / n, x0 = d.keys[0], x1 = d.keys[n - 1];
    var X = function (i) {
      if (d.cat || x0 === x1) return +(L + band * (i + 0.5)).toFixed(1);
      return +(L + 10 + (W - L - R - 20) * (d.keys[i] - x0) / (x1 - x0)).toFixed(1);
    };
    var XV = function (v) { return +(L + 10 + (W - L - R - 20) * (v - x0) / (x1 - x0)).toFixed(1); };
    var s = "";
    yt.at.forEach(function (v, i) {
      s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="#f5e08a"/>' + txt(L - 8, y(v) + 4, ylab[i], { a: "end", s: 12 });
    });
    if (d.cat || x0 === x1) {
      var longest = Math.max.apply(null, d.label.map(function (l) { return l.length; }));
      var every = Math.max(1, Math.ceil(Math.min(longest, 5) * 13 / band));
      d.label.forEach(function (l, i) { if (i % every === 0) s += txt(X(i), H - B + 20, clip(l, Math.floor(band * every / 12)), { f: INK }); });
    } else {
      var xt = ticks(x0, x1, Math.max(2, Math.floor((W - L) / 80)), d.x.kind === "time");
      xt.at.forEach(function (v) {
        var px = L + 10 + (W - L - R - 20) * (v - x0) / (x1 - x0);
        s += txt(px.toFixed(1), H - B + 20, d.x.kind === "time" ? timeText(v, d.x, xt.step) : fmt(v), { f: INK });
      });
    }
    var k = p.series.length;
    p.series.forEach(function (se, j) {
      if (state.type === "bar") {
        var gap = 2, w = Math.min((band * 0.72 - gap * (k - 1)) / k, 90); if (w < 1) { w = Math.max(band * 0.8 / k, 0.5); gap = 0; }
        se.v.forEach(function (v, i) {
          if (v == null) return;
          var left = X(i) - (w * k + gap * (k - 1)) / 2 + j * (w + gap), top = y(Math.max(v, 0)), h = y(Math.min(v, 0)) - top;
          var r = Math.min(4, w / 2, h), up = v >= 0;
          s += '<path fill="' + se.color + '" d="' + (up
            ? "M" + left + " " + (top + h) + "v" + (r - h) + "q0 " + -r + " " + r + " " + -r + "h" + (w - 2 * r) + "q" + r + " 0 " + r + " " + r + "v" + (h - r) + "z"
            : "M" + left + " " + top + "v" + (h - r) + "q0 " + r + " " + r + " " + r + "h" + (w - 2 * r) + "q" + r + " 0 " + r + " " + -r + "v" + (r - h) + "z") + '"/>';
          if (n * k <= 16 && fmt(v).length * 8 <= w + 14) s += txt(left + w / 2, up ? top - 6 : top + h + 16, fmt(v), { f: INK, b: 1 });
        });
      } else if (raw()) {
        // 점이 많아도 빠르게: 길이 0인 둥근 선 = 점
        var dots = "";
        se.raw.forEach(function (a, i) { a.forEach(function (v) { dots += "M" + X(i) + " " + y(v) + "h0"; }); });
        s += '<path d="' + dots + '" fill="none" stroke="' + se.color + '" stroke-opacity=".75" stroke-width="' + (all.length > 400 ? 5 : 9) + '" stroke-linecap="round"/>';
        if (fits[j]) s += '<path d="M' + fits[j].map(function (q) { return XV(q[0]) + " " + y(q[1]); }).join("L") + '" fill="none" stroke="' + se.color + '" stroke-width="2.5" stroke-linecap="round"/>';
      } else {
        var pts = [];
        se.v.forEach(function (v, i) { if (v != null) pts.push([X(i), y(v), v]); });
        s += '<path d="' + (state.type === "curve" ? G.smooth(pts) : "M" + pts.map(function (q) { return q[0] + " " + q[1]; }).join("L")) + '" fill="none" stroke="' + se.color + '" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>';
        if (pts.length <= 40) pts.forEach(function (q) { s += '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="5" fill="' + se.color + '" stroke="' + SURFACE + '" stroke-width="2"/>'; });
        if (k === 1 && pts.length <= 12) pts.forEach(function (q) { s += txt(q[0], q[1] - 11, fmt(q[2]), { f: INK, b: 1 }); });
      }
    });
    var base = y(Math.max(lo, Math.min(hi, 0)));
    s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + (state.type === "bar" ? base : H - B) + '" y2="' + (state.type === "bar" ? base : H - B) + '" stroke="#a86f00" stroke-width="1.5"/>';
    var xname = d.x.base + (d.x.unit ? " (" + d.x.unit + ")" : "");
    s += txt((W + L) / 2, H - 10, clip(xname, Math.floor((W - L) / 13)));
    var mid = T + (H - T - B) / 2;
    s += txt(16, mid, clip(p.title, 20), { t: "rotate(-90 16 " + mid + ")" });
    s += '<g class="csv-cross" visibility="hidden"><line y1="' + T + '" y2="' + (H - B) + '" stroke="' + INK + '" stroke-opacity=".45"/></g>';
    var typeName = G.typeOf(state.type)[2];
    host.innerHTML = (k > 1 ? '<div class="csv-legend">' + p.series.map(function (se) { return '<span><i style="background:' + se.color + '"></i>' + esc(se.name) + "</span>"; }).join("") + "</div>" : "") +
      '<svg class="chart" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc(xname + "에 따른 " + p.series.map(function (se) { return se.name; }).join(", ") + " " + typeName) + '">' + s + '</svg><div class="csv-tip" hidden></div>' + (notes.length ? '<p class="g-note">' + esc(notes.join(" · ")) + "</p>" : "");

    // 손가락이나 마우스를 올리면 가장 가까운 값을 보여 줘요
    var svg = host.querySelector("svg"), tip = host.querySelector(".csv-tip"), cross = host.querySelector(".csv-cross");
    var hide = function () { tip.hidden = true; cross.setAttribute("visibility", "hidden"); };
    var show = function (e) {
      var box = svg.getBoundingClientRect(), mx = (e.clientX - box.left) * W / box.width, a = 0, b = n - 1;
      while (a < b) { var m = (a + b) >> 1; if ((X(m) + X(m + 1)) / 2 < mx) a = m + 1; else b = m; }
      cross.firstChild.setAttribute("x1", X(a)); cross.firstChild.setAttribute("x2", X(a)); cross.setAttribute("visibility", "visible");
      tip.innerHTML = "<b>" + esc(d.label[a]) + (d.x.unit ? " " + esc(d.x.unit) : "") + "</b>" + p.series.map(function (se) {
        var raw = se.raw[a], t = !raw.length ? "없음" : /^(dot|fit|inverse)$/.test(state.type) ? raw.slice(0, 6).map(fmt).join(", ") + (raw.length > 6 ? " …" : "") : fmt(se.v[a]);
        return '<span><i style="background:' + se.color + '"></i>' + esc(se.name) + " <b>" + t + "</b></span>";
      }).join("");
      tip.hidden = false;
      var px = X(a) * box.width / W, half = tip.offsetWidth / 2;
      tip.style.left = Math.max(half, Math.min(box.width - half, px)) + "px";
      tip.style.top = box.top - host.getBoundingClientRect().top + 6 + "px";
    };
    svg.addEventListener("pointermove", show); svg.addEventListener("pointerdown", show); svg.addEventListener("pointerleave", hide);
  }

  // ───── 화면 ─────
  var box = $("csv-box"), charts = $("csv-charts");
  function drawCharts() {
    if (!state) return;
    var d = build();
    charts.innerHTML = "";
    d.panels.forEach(function (p) {
      var h = document.createElement("div"); h.className = "csv-panel"; charts.appendChild(h); drawPanel(h, d, p);
    });
    var notes = (state.notes || []).slice();
    if (state.avg && state.ys.length > 1 && !raw()) notes.push("여러 번 잰 값 " + state.ys.length + "칸을 평균 내서 그렸어요.");
    else if (d.repeated && !raw()) notes.push("같은 조건이 여러 번 나와서 평균으로 그렸어요. 점그래프를 고르면 잰 값이 모두 보여요.");
    if (d.x.kind === "text" && /^(fit|inverse)$/.test(state.type)) notes.push("가로축이 숫자가 아니라서 " + (state.type === "fit" ? "추세선" : "반비례 곡선") + "은 못 그렸어요.");
    if (d.gone) notes.push("숫자로 읽을 수 없는 칸 " + d.gone + "개는 빼고 그렸어요.");
    if (d.panels.length > 1) notes.push("단위나 크기가 달라서 그래프를 나눠 그렸어요.");
    $("csv-notes").innerHTML = notes.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("");
    $("csv-move").hidden = !tableRows();
    var many = d.panels.reduce(function (n, p) { return n + p.series.length; }, 0);
    $("csv-board").hidden = d.keys.length > G.MAX_ROWS;
    $("csv-board").textContent = "위 그래프 칸에 넣기" + (many > 1 ? " (" + many + "개)" : "");
  }
  function drawControls() {
    $("csv-name").textContent = "📄 " + state.name + " · " + state.rows.length + "줄";
    $("csv-x").innerHTML = cols.map(function (c) { return '<option value="' + c.i + '"' + (c.i === state.x ? " selected" : "") + ">" + esc(c.head) + "</option>"; }).join("");
    $("csv-ys").innerHTML = cols.filter(function (c) { return c.isNum && c.i !== state.x; }).map(function (c) {
      return '<input type="checkbox" id="csv-y' + c.i + '" value="' + c.i + '"' + (state.ys.indexOf(c.i) >= 0 ? " checked" : "") + '><label for="csv-y' + c.i + '">' + esc(c.head) + "</label>";
    }).join("");
    document.querySelectorAll("input[name=csv-type]").forEach(function (r) { r.checked = r.value === state.type; });
    $("csv-avg").checked = state.avg;
    $("csv-avg-row").hidden = !canAvg();
    var most = 200;
    $("csv-data").innerHTML = '<thead><tr>' + state.head.map(function (h) { return '<th scope="col">' + esc(h) + "</th>"; }).join("") + "</tr></thead><tbody>" +
      state.rows.slice(0, most).map(function (r) { return "<tr>" + r.map(function (c) { return "<td>" + esc(c) + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody>";
    $("csv-more").textContent = state.rows.length > most ? "처음 " + most + "줄만 보여요." : "";
  }
  function render() {
    box.classList.toggle("no-print", !state);
    $("csv-out").hidden = !state;
    $("csv-pick-text").textContent = state ? "다른 파일로 바꾸기" : "엑셀·CSV 파일 고르기";
    if (!state) return;
    drawControls(); drawCharts();
  }
  function keep() {
    store.set("csv", state);
    var saved = store.get("csv", null);
    return !!saved && saved.name === state.name && saved.rows.length === state.rows.length;
  }
  function say(msg) { $("csv-err").textContent = msg || ""; }

  function take(name, table) {
    var before = state, beforeCols = cols, notes = [];
    try {
      state = { name: name, head: table.head, rows: table.rows, notes: notes };
      readCols();
      // 줄이 하나뿐인 가로 표(조건이 옆으로 늘어선 표)는 돌려서 읽어요
      if (table.rows.length === 1 && cols.length > 2 && !cols.slice(1).some(isTrial)) {
        var t = flip(table); state.head = t.head; state.rows = t.rows;
      }
      var total = state.rows.length, size = JSON.stringify(state.rows).length;
      if (size > MAX_SAVE) {
        var skip = Math.ceil(size / MAX_SAVE);
        state.rows = state.rows.filter(function (_, i) { return i % skip === 0; });
        notes.push("파일이 커서 " + total + "줄 가운데 " + skip + "줄마다 한 줄씩 골라 그렸어요.");
      }
      choose();
    } catch (e) { state = before; cols = beforeCols; throw e; }
  }
  // 시트가 여러 개인 엑셀: 그릴 수 있는 시트만 모아 두고 고르게 해요 (파일을 연 동안만)
  var sheets = [], sheetAt = 0;
  function drawSheets() {
    $("csv-sheet-row").hidden = sheets.length < 2;
    $("csv-sheet").innerHTML = sheets.map(function (s, i) { return '<option value="' + i + '"' + (i === sheetAt ? " selected" : "") + ">" + esc(s.name) + "</option>"; }).join("");
  }
  function done() {
    var ok = keep();
    drawSheets(); render();
    toast(ok ? "그래프를 그렸어요 📈" : "그래프는 그렸지만 저장 공간이 모자라요. 바로 인쇄해 주세요!");
  }
  function openBook(name, book) {
    var good = [], why = null;
    book.forEach(function (s) {
      var before = state, beforeCols = cols;
      try {
        var t = table(s.rows);
        take(name, t); // 그릴 수 있는 시트인지 미리 해 봐요
        good.push({ name: s.name, file: name, table: t });
      } catch (e) { why = why || e; }
      state = before; cols = beforeCols;
    });
    if (!good.length) throw why || new Error("엑셀 파일이 비어 있어요");
    sheets = good; sheetAt = 0;
    take(name, good[0].table);
  }
  $("csv-sheet").addEventListener("change", function () {
    sheetAt = +this.value;
    take(sheets[sheetAt].file, sheets[sheetAt].table);
    done();
  });
  function open(file) {
    say("");
    if (file.size > MAX_FILE) { say("파일이 너무 커요. 5MB보다 작은 파일을 올려 주세요."); return; }
    file.arrayBuffer().then(function (buf) {
      var b = new Uint8Array(buf);
      // 이름 대신 파일 앞부분을 보고 종류를 알아내요. PK = .xlsx, D0 CF = 옛날 .xls나 비밀번호가 걸린 엑셀
      if (b[0] === 0x50 && b[1] === 0x4b) return readXlsx(buf).then(function (book) { openBook(file.name, book); });
      if (b[0] === 0xd0 && b[1] === 0xcf) throw new Error("옛날 엑셀(.xls)이거나 비밀번호가 걸린 파일이에요. 엑셀에서 비밀번호를 풀고 [다른 이름으로 저장] → 'Excel 통합 문서(.xlsx)'로 저장한 다음 올려 주세요");
      take(file.name, parse(decode(buf)));
      sheets = [];
    }).then(done).catch(function (e) {
      console.warn(e);
      say("그래프를 그리지 못했어요. " + (/[가-힣]/.test(e.message) ? e.message + "." : "엑셀(.xlsx)이나 CSV 파일이 맞는지 확인해 주세요."));
    });
  }
  $("csv-file").addEventListener("change", function () { var f = this.files[0]; if (f) open(f); this.value = ""; });
  var drop = $("csv-drop");
  ["dragenter", "dragover"].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.add("over"); }); });
  ["dragleave", "drop"].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.remove("over"); }); });
  drop.addEventListener("drop", function (e) { var f = e.dataTransfer.files[0]; if (f) open(f); });

  $("csv-x").addEventListener("change", function () {
    state.x = +this.value;
    state.ys = state.ys.filter(function (i) { return i !== state.x; });
    if (!state.ys.length) {
      var c = cols.find(function (c) { return c.isNum && c.i !== state.x; });
      if (c) state.ys = [c.i];
    }
    if (!canAvg()) state.avg = false;
    state.type = cols[state.x].kind === "text" ? "bar" : state.type;
    keep(); render();
  });
  $("csv-ys").addEventListener("change", function (e) {
    var on = [].map.call(this.querySelectorAll("input:checked"), function (i) { return +i.value; });
    if (!on.length) { e.target.checked = true; toast("하나는 골라야 해요"); return; }
    if (on.length > MAX_SERIES && !state.avg) { e.target.checked = false; toast("한 번에 " + MAX_SERIES + "개까지 그릴 수 있어요"); return; }
    state.ys = on;
    if (!canAvg()) { state.avg = false; state.ys = on.slice(0, MAX_SERIES); }
    keep(); render();
  });
  document.querySelectorAll("input[name=csv-type]").forEach(function (r) {
    r.addEventListener("change", function () { state.type = r.value; keep(); drawCharts(); });
  });
  $("csv-avg").addEventListener("change", function () {
    state.avg = this.checked;
    if (!state.avg) state.ys = state.ys.slice(0, MAX_SERIES);
    keep(); render();
  });
  $("csv-flip").addEventListener("click", function () {
    try { take(state.name, flip(state)); keep(); render(); say(""); }
    catch (e) { say("가로와 세로를 바꾸면 그릴 숫자가 없어요."); }
  });

  // ───── ② 결과 표로 옮기기: 조건별로 1~5번 잰 표일 때만 ─────
  function tableRows() {
    var ys = state.ys.map(function (i) { return cols[i]; });
    if (ys.length > 1 && !state.avg) return null;
    var x = cols[state.x], by = new Map();
    state.rows.forEach(function (r, i) {
      if (!r[x.i]) return;
      if (!by.has(r[x.i])) by.set(r[x.i], []);
      ys.forEach(function (c) { if (c.vals[i] != null) by.get(r[x.i]).push(String(c.vals[i])); });
    });
    var out = [], most = 0;
    by.forEach(function (v, k) { out.push([k].concat(v)); most = Math.max(most, v.length); });
    return out.length && out.length <= 20 && most >= 1 && most <= 5 ? { rows: out, trials: most } : null;
  }
  $("csv-move").addEventListener("click", function () {
    var t = tableRows(); if (!t) return;
    if (resultsTable.used() && !confirm("② 결과 표에 이미 적은 내용이 있어요. 파일 내용으로 바꿀까요?\n(전에 적은 숫자는 지워져요)")) return;
    var x = cols[state.x], y = cols[state.ys[0]];
    var unit = function (n, u) { return n + (u ? "(" + u + ")" : ""); };
    resultsTable.fill(t.rows, t.trials, unit(x.base, x.unit), state.ys.length > 1 ? "" : unit(y.base, y.unit));
    toast("② 결과 표로 옮겼어요 🧮");
    $("s2").scrollIntoView({ behavior: "smooth" });
  });

  // ───── 위 그래프 칸(5개까지)에 넣기: 선 하나가 그래프 하나. 제출과 조 보고서에도 들어가요 ─────
  $("csv-board").addEventListener("click", function () {
    var d = build(), list = [];
    d.panels.forEach(function (p) {
      p.series.forEach(function (s) {
        var c = cols[state.ys[0]], unit = (cols.filter(function (x) { return state.ys.indexOf(x.i) >= 0 && x.base === s.name; })[0] || c).unit;
        var rows = [];
        d.label.forEach(function (l, i) {
          (raw() ? s.raw[i] : [s.v[i]]).forEach(function (v) { if (v != null) rows.push([l, String(+v.toPrecision(10))]); });
        });
        list.push({ t: "", type: state.type, src: "own", xn: d.x.base + (d.x.unit ? "(" + d.x.unit + ")" : ""), yn: s.name + (unit ? "(" + unit + ")" : ""), rows: rows });
      });
    });
    if (list.some(function (g) { return g.rows.length > G.MAX_ROWS; })) { toast("값이 " + G.MAX_ROWS + "개보다 많아서 넣을 수 없어요"); return; }
    var n = resultsTable.addGraphs(list);
    if (!n) { toast("그래프는 " + G.MAX + "개까지예요. 하나를 지우고 넣어 주세요"); return; }
    toast(n < list.length ? "자리가 모자라서 " + n + "개만 넣었어요" : "그래프 칸에 넣었어요");
    $("g-grid").scrollIntoView({ behavior: "smooth", block: "center" });
  });

  // 창 크기가 바뀌면 글씨 크기가 유지되게 다시 그려요
  var wide = 0, timer;
  window.addEventListener("resize", function () {
    clearTimeout(timer);
    timer = setTimeout(function () { if (charts.clientWidth && charts.clientWidth !== wide) { wide = charts.clientWidth; drawCharts(); } }, 150);
  });

  // 저장해 둔 그래프 다시 보여 주기
  var old = store.get("csv", null);
  if (old && old.head && old.rows && old.ys) {
    try {
      state = old; readCols();
      if (!cols[state.x] || !state.ys.length || !state.ys.every(function (i) { return cols[i]; })) choose();
    } catch (e) { console.warn(e); state = null; }
  }
  render();
})();
