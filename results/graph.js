// 보고서 그래프 공통: 그래프 종류와 그리는 법. 결과 정리·탐구 고급·조별 탐구·선생님 화면이 같이 써요.
//
// 한 보고서에 그래프는 5개까지예요. store "gtype" = 1번 그래프 모양(늘 ② 결과 표의 평균),
// store "graphs" = [{ t }, { t, type, src: "own" | "table", xn, yn, rows: [[가로, 세로], …] }, …]  (0번은 1번 그래프의 제목만)
window.scienceGraph = (function () {
  var MAX = 5, MAX_ROWS = 50;
  var INK = "#3a2e05", MUTED = "#7a6a2c", AXIS = "#a86f00", GRID = "#f5e08a", DOT = "#f08c00", LINE = "#fab005", FIT = "#257de0";
  var BARS = ["#ffd43b", "#ffa94d", "#ff8787", "#74c0fc", "#8ce99a", "#b197fc", "#f783ac"];
  var SLICES = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17"], REST = "#adb5bd";
  var TYPES = [
    ["bar", "막대", "막대그래프", "종류를 비교할 때 좋아요. 예) 천의 종류에 따른 물의 양"],
    ["line", "꺾은선", "꺾은선그래프", "시간이 지나거나 양이 늘어날 때 어떻게 변하는지 볼 때 좋아요."],
    ["curve", "부드러운 곡선", "부드러운 곡선 그래프", "잰 점을 모두 지나며 부드럽게 이어요. 가로축은 숫자로 적어요. 예) 식어 가는 물의 온도"],
    ["inverse", "반비례 곡선", "반비례 그래프", "한쪽이 2배, 3배가 되면 다른 쪽이 ½배, ⅓배가 될 때 써요. 점들에 가장 가까운 반비례 곡선을 그려요. 예) 압력과 기체의 부피"],
    ["dot", "점", "점그래프", "잇지 않고 잰 값을 점으로만 보여 줘요. 두 값이 관계가 있는지 볼 때 좋아요."],
    ["fit", "점과 추세선", "추세선 그래프", "점들에 가장 가까운 직선을 그려요. 예) 추의 무게와 용수철이 늘어난 길이"],
    ["pie", "원", "원그래프", "전체에서 저마다 얼마나 차지하는지 볼 때 좋아요. 예) 공기를 이루는 기체"]
  ];
  function typeOf(k) { return TYPES.filter(function (t) { return t[0] === k; })[0] || TYPES[0]; }
  function text(x) { return String(x == null ? "" : x).trim(); }
  function num(v) { return parseFloat(String(v).replace(",", ".")); }
  function nice(v) { return Math.round(v * 100) / 100; }
  function fmt(v) { // 작은 수도 0으로 보이지 않게
    var a = Math.abs(v);
    return String(!a || a >= 1 ? nice(v) : +v.toPrecision(3));
  }

  // ───── 저장된 내용 → 그릴 그래프 목록 [{ t, type, xn, yn, data: [{ name, v }] }] ─────
  function average(rows, trials) {
    return (rows || []).map(function (r) {
      var n = r.slice(1, trials + 1).map(num).filter(function (v) { return !isNaN(v); });
      return { name: r[0] || "?", v: n.length ? nice(n.reduce(function (a, b) { return a + b; }, 0) / n.length) : null };
    }).filter(function (d) { return d.v != null; });
  }
  function list(o) {
    var table = average(o.rows, +o.trials || 3), xn = text(o.xn), yn = text(o.yn);
    var all = Array.isArray(o.graphs) ? o.graphs : [];
    return [{ t: text(all[0] && all[0].t), type: typeOf(o.gtype)[0], xn: xn, yn: yn, data: table }].concat(all.slice(1, MAX).map(function (g) {
      var own = g.src !== "table";
      return { t: text(g.t), type: typeOf(g.type)[0], xn: own ? text(g.xn) : xn, yn: own ? text(g.yn) : yn,
        data: !own ? table : (g.rows || []).map(function (r) { return { name: text(r[0]) || "?", v: num(r[1]) }; }).filter(function (d) { return !isNaN(d.v); }) };
    }));
  }
  function titleOf(g, i) { return g.t || (g.yn && g.xn ? g.xn + "에 따른 " + g.yn : g.yn) || "그래프 " + (i + 1); }

  // 조 보고서에는 그래프 하나를 여러 줄 글로 담아요. 그래야 둘이 같이 고쳐도 줄마다 합쳐져요 (group/sync.js의 merge)
  function pack(g, i) {
    var one = function (x) { return String(x == null ? "" : x).replace(/[\t\r\n]+/g, " "); };
    if (!g) return "";
    if (!i) return g.t ? "t\t" + one(g.t) : "";
    return ["type", "src", "t", "xn", "yn"].map(function (k) { return k + "\t" + one(g[k]); })
      .concat((g.rows || []).map(function (r) { return "=\t" + one(r[0]) + "\t" + one(r[1]); })).join("\n");
  }
  function unpack(s) {
    var g = { t: "", rows: [] };
    String(s || "").split("\n").forEach(function (l) {
      var p = l.split("\t");
      if (p[0] === "=") g.rows.push([p[1] || "", p[2] || ""]);
      else if (/^(type|src|t|xn|yn)$/.test(p[0])) g[p[0]] = p[1] || "";
    });
    g.rows = g.rows.slice(0, MAX_ROWS);
    return g;
  }

  // ───── 계산 ─────
  // 가로축이 숫자인가요? "10 cm", "20 cm"처럼 단위가 같을 때만 숫자로 봐요
  function numbers(data) {
    var unit = null, ok = data.length > 0;
    var xs = data.map(function (d) {
      var m = text(d.name).replace(/^[−–]/, "-").match(/^([-+]?(?:\d{1,3}(?:,\d{3})+|\d+)?(?:\.\d+)?)\s*([^\d]*)$/);
      if (!m || !/\d/.test(m[1])) { ok = false; return 0; }
      if (m[2]) { if (unit !== null && unit !== m[2]) ok = false; unit = m[2]; }
      return parseFloat(m[1].replace(/,/g, ""));
    });
    return ok ? xs : null;
  }
  // 점을 모두 지나는 부드러운 곡선. 잰 값보다 더 올라가거나 내려가지 않아요 (단조 3차 보간). 점은 가로 순서대로 [x, y]
  function smooth(p) {
    var n = p.length, i, s = [], m = [];
    if (!n) return "";
    var at = function (q) { return q[0].toFixed(1) + " " + q[1].toFixed(1); };
    if (n < 3) return "M" + p.map(at).join("L");
    for (i = 0; i < n - 1; i++) s.push((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]));
    for (i = 1; i < n - 1; i++) {
      var h0 = p[i][0] - p[i - 1][0], h1 = p[i + 1][0] - p[i][0], q = (s[i - 1] * h1 + s[i] * h0) / (h0 + h1);
      m[i] = s[i - 1] * s[i] <= 0 ? 0 : (s[i] < 0 ? -1 : 1) * Math.min(Math.abs(s[i - 1]), Math.abs(s[i]), Math.abs(q) / 2) * 2;
    }
    m[0] = (3 * s[0] - m[1]) / 2; m[n - 1] = (3 * s[n - 2] - m[n - 2]) / 2;
    if (m[0] * s[0] < 0) m[0] = 0;
    if (m[n - 1] * s[n - 2] < 0) m[n - 1] = 0;
    var d = "M" + at(p[0]);
    for (i = 0; i < n - 1; i++) {
      var h = (p[i + 1][0] - p[i][0]) / 3;
      d += "C" + at([p[i][0] + h, p[i][1] + m[i] * h]) + " " + at([p[i + 1][0] - h, p[i + 1][1] - m[i + 1] * h]) + " " + at(p[i + 1]);
    }
    return d;
  }
  // 점들에 가장 가까운 직선 y = ax + b 또는 반비례 곡선 y = a/x (최소제곱). 못 그리면 null
  function fitLine(p) {
    var n = p.length, mx = 0, my = 0, a = 0, b = 0;
    p.forEach(function (q) { mx += q[0] / n; my += q[1] / n; });
    p.forEach(function (q) { a += (q[0] - mx) * (q[1] - my); b += (q[0] - mx) * (q[0] - mx); });
    if (n < 2 || !b) return null;
    a /= b; b = my - a * mx;
    return { f: function (x) { return a * x + b; }, eq: "y = " + fmt(a) + "x " + (b < 0 ? "− " : "+ ") + fmt(Math.abs(b)) };
  }
  function fitInverse(p) {
    var a = 0, b = 0, my = 0, off = 0, all = 0;
    if (p.length < 2 || p.some(function (q) { return q[0] <= 0; }) || p.every(function (q) { return q[0] === p[0][0]; })) return null;
    p.forEach(function (q) { a += q[1] / q[0]; b += 1 / (q[0] * q[0]); my += q[1] / p.length; });
    a /= b;
    p.forEach(function (q) { off += Math.pow(q[1] - a / q[0], 2); all += Math.pow(q[1] - my, 2); });
    return { f: function (x) { return a / x; }, eq: "y = " + fmt(a) + " ÷ x", far: off > all * 0.2 };
  }

  // ───── 그리기 ─────
  function txt(x, y, s, o) {
    return '<text x="' + x + '" y="' + y + '" text-anchor="' + (o.a || "middle") + '" font-size="' + (o.s || 13) + '" fill="' + (o.f || MUTED) + '"' + (o.b ? ' font-weight="700"' : "") + (o.t ? ' transform="' + o.t + '"' : "") + ">" + esc(s) + "</text>";
  }
  function wide(s, size) { var w = 0; for (var i = 0; i < s.length; i++) w += s.charCodeAt(i) > 0x2e80 ? size : size * 0.58; return w; }
  function clip(s, size, room) {
    if (wide(s, size) <= room) return s;
    while (s.length > 1 && wide(s + "…", size) > room) s = s.slice(0, -1);
    return s + "…";
  }
  function step(lo, hi, count) {
    var raw = (hi - lo) / count, p = Math.pow(10, Math.floor(Math.log10(raw))), n = raw / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
  }
  function scale(vals, count) { // 0에서 멀지 않으면 0부터 보여 줘요
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    if (lo > 0 && lo <= hi * 0.5) lo = 0;
    if (hi < 0 && hi >= lo * 0.5) hi = 0;
    if (lo === hi) { var pad = Math.abs(lo) * 0.1 || 1; lo -= pad; hi += pad; }
    var st = step(lo, hi, count), at = [];
    lo = Math.floor(lo / st + 1e-9) * st; hi = Math.ceil(hi / st - 1e-9) * st;
    for (var i = 0; lo + i * st <= hi + st * 1e-6; i++) at.push(+(lo + i * st).toPrecision(12));
    return { lo: lo, hi: hi, at: at };
  }
  function message(W, H, a, b) {
    var s = W < 420 ? 14 : 18;
    return '<text x="' + W / 2 + '" y="' + (H / 2 - 10) + '" text-anchor="middle" font-size="' + s * 2.2 + '">🐣</text>' + txt(W / 2, H / 2 + 32, clip(a, s, W - 12), { s: s }) + (b ? txt(W / 2, H / 2 + 34 + s * 1.3, clip(b, s - 2, W - 12), { s: s - 2 }) : "");
  }

  // g = { type, xn, yn, data } → { svg: 안쪽 그림, label: 읽어 주는 글, note: 그래프 아래 설명 }
  // 640×320은 처음부터 쓰던 큰 그래프예요. 막대·꺾은선은 예전 보고서와 똑같이 그려요.
  function draw(g, W, H) {
    var data = g.data, name = typeOf(g.type)[2], none = function (a, b) { return { svg: message(W, H, a, b), label: name + ": " + a, note: "" }; };
    if (!data.length) return none(g.empty || "표에 숫자를 넣으면 그래프가 나타나요");
    var out = g.type === "pie" ? pie(g, W, H, none) : g.type === "bar" || g.type === "line" ? steps(g, W, H) : plane(g, W, H, none);
    if (!out.label) out.label = (g.xn || "조건") + "별 " + (g.yn || "평균") + " " + name + ": " + data.map(function (d) { return d.name + " " + d.v; }).join(", ");
    return out;
  }
  function axisNames(g, W, H, L, T, B) {
    var mid = T + (H - T - B) / 2;
    return txt((W + L) / 2, H - 8, clip(g.xn || "조건", 13, W - L), {}) + txt(16, mid, clip(g.yn || "평균", 13, H - 20), { t: "rotate(-90 16 " + mid + ")" });
  }
  // 막대·꺾은선 (가로축은 조건 이름을 같은 간격으로)
  function steps(g, W, H) {
    var data = g.data, big = W === 640, L = big ? 60 : 56, B = 52, T = 26, R = big ? 18 : 10, s = "";
    var vals = data.map(function (d) { return d.v; });
    var max = Math.max.apply(null, vals.concat([0])), min = Math.min.apply(null, vals.concat([0]));
    if (max === min) max = min + 1;
    max += (max - min) * 0.08;
    var y = function (v) { return T + (H - T - B) * (max - v) / (max - min); };
    var bw = (W - L - R) / data.length, cx = function (i) { return L + i * bw + bw / 2; };
    var showV = big || vals.every(function (v) { return wide(String(v), 13) <= bw + 4; });
    for (var k = 0; k <= 4; k++) {
      var val = min + (max - min) * k / 4, yy = y(val);
      s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + yy + '" y2="' + yy + '" stroke="' + GRID + '" stroke-dasharray="4 4"/>' + txt(L - 8, yy + 4, big ? nice(val) : fmt(val), { a: "end", s: 12 });
    }
    s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(0) + '" y2="' + y(0) + '" stroke="' + AXIS + '" stroke-width="2"/>';
    s += '<line x1="' + L + '" x2="' + L + '" y1="' + T + '" y2="' + (H - B) + '" stroke="' + AXIS + '" stroke-width="2"/>';
    if (g.type === "line") {
      s += '<polyline points="' + data.map(function (d, i) { return cx(i) + "," + y(d.v); }).join(" ") + '" fill="none" stroke="' + LINE + '" stroke-width="' + (big ? 4 : 3) + '" stroke-linejoin="round" stroke-linecap="round"/>';
      data.forEach(function (d, i) {
        s += '<circle cx="' + cx(i) + '" cy="' + y(d.v) + '" r="' + (big ? 8 : bw < 14 ? 3 : 5) + '" fill="#fff" stroke="' + DOT + '" stroke-width="' + (big ? 3 : 2) + '"><title>' + esc(d.name + ": " + d.v) + "</title></circle>";
        if (showV) s += txt(cx(i), y(d.v) - (big ? 14 : 10), d.v, { s: big ? 14 : 13, b: 1, f: INK });
      });
    } else {
      data.forEach(function (d, i) {
        var w = Math.min(bw * 0.64, 110), x = cx(i) - w / 2, top = y(Math.max(d.v, 0)), bot = y(Math.min(d.v, 0));
        s += '<rect x="' + x + '" y="' + top + '" width="' + w + '" height="' + Math.max(bot - top, 1) + '" rx="' + (big ? 10 : Math.min(6, w / 4)) + '" fill="' + BARS[i % BARS.length] + '" stroke="' + AXIS + '" stroke-opacity=".25" stroke-width="' + (big ? 2 : 1) + '"><title>' + esc(d.name + ": " + d.v) + "</title></rect>";
        if (showV) s += txt(cx(i), d.v >= 0 ? top - 7 : bot + 18, d.v, { s: big ? 14 : 13, b: 1, f: INK });
      });
    }
    var every = big ? 1 : Math.max(1, Math.ceil(Math.min(40, Math.max.apply(null, data.map(function (d) { return wide(d.name, 13); }))) / bw));
    data.forEach(function (d, i) {
      var n = d.name.length > 10 ? d.name.slice(0, 9) + "…" : d.name;
      if (i % every === 0) s += txt(cx(i), H - B + 20, big ? n : clip(n, 13, bw * every), { s: big ? 14 : 13, f: INK });
    });
    return { svg: s + axisNames(g, W, H, L, T, B), note: "" };
  }
  // 곡선·점·추세선 (가로축이 숫자면 숫자 크기에 맞는 자리에)
  function plane(g, W, H, none) {
    var data = g.data, xs = numbers(data), big = W === 640, needs = g.type === "fit" || g.type === "inverse", note = "", fit = null, s = "";
    if (!xs && needs) return none("가로축에 숫자를 적어 주세요", "예) 10, 20, 30 (단위는 모두 같게)");
    var pts = data.map(function (d, i) { return [xs ? xs[i] : i, d.v, d.name]; });
    if (needs) {
      fit = (g.type === "fit" ? fitLine : fitInverse)(pts);
      if (!fit) return pts.some(function (p) { return p[0] <= 0; }) && g.type === "inverse" ? none("가로축은 0보다 커야 해요", "반비례는 0으로 나눌 수 없어요") : none("가로축 값이 두 가지 넘게 있어야 해요");
      note = (g.type === "fit" ? "추세선 " : "반비례 곡선 ") + fit.eq + (fit.far ? " · 점들이 곡선에서 멀어요. 반비례가 아닐 수도 있어요." : "");
    } else if (!xs && g.type === "curve") note = "가로축이 숫자가 아니라서 같은 간격으로 놓았어요.";
    var x0 = Math.min.apply(null, pts.map(function (p) { return p[0]; })), x1 = Math.max.apply(null, pts.map(function (p) { return p[0]; })), curve = [];
    if (fit) for (var i = 0; i <= 60; i++) { var v = x0 + (x1 - x0) * i / 60; curve.push([v, fit.f(v)]); }
    var ys = scale(pts.concat(curve).map(function (p) { return p[1]; }), H < 240 ? 4 : 5), lab = ys.at.map(fmt);
    var L = 34 + Math.max.apply(null, lab.map(function (l) { return wide(l, 12); })), B = 52, T = 24, R = big ? 26 : 20;
    var xt = xs ? scale([x0, x1], Math.max(2, Math.floor((W - L - R) / 70))) : { lo: -0.5, hi: data.length - 0.5 };
    var X = function (v) { return +(L + (W - L - R) * (v - xt.lo) / (xt.hi - xt.lo)).toFixed(1); }, Y = function (v) { return +(T + (H - T - B) * (ys.hi - v) / (ys.hi - ys.lo)).toFixed(1); };
    ys.at.forEach(function (v, i) { s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="' + GRID + '" stroke-dasharray="4 4"/>' + txt(L - 8, Y(v) + 4, lab[i], { a: "end", s: 12 }); });
    if (xs) xt.at.forEach(function (v) { s += '<line x1="' + X(v) + '" x2="' + X(v) + '" y1="' + (H - B) + '" y2="' + (H - B + 5) + '" stroke="' + AXIS + '"/>' + txt(X(v), H - B + 20, fmt(v), { f: INK }); });
    else {
      var bw = (W - L - R) / data.length, every = Math.max(1, Math.ceil(40 / bw));
      data.forEach(function (d, i) { if (i % every === 0) s += txt(X(i), H - B + 20, clip(d.name, 13, bw * every), { f: INK }); });
    }
    s += '<path d="M' + L + " " + T + "V" + (H - B) + "H" + (W - R) + '" fill="none" stroke="' + AXIS + '" stroke-width="2"/>';
    if (ys.lo < 0 && ys.hi > 0) s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(0) + '" y2="' + Y(0) + '" stroke="' + AXIS + '"/>';
    if (g.type === "curve") {
      var by = {}, same = []; // 가로 값이 같은 점은 평균 자리를 지나요
      pts.forEach(function (p) { if (!by[p[0]]) { by[p[0]] = []; same.push(p[0]); } by[p[0]].push(p[1]); });
      s += '<path d="' + smooth(same.sort(function (a, b) { return a - b; }).map(function (x) { return [X(x), Y(by[x].reduce(function (a, b) { return a + b; }, 0) / by[x].length)]; })) +
        '" fill="none" stroke="' + LINE + '" stroke-width="' + (big ? 4 : 3) + '" stroke-linecap="round"/>';
    }
    if (fit) s += '<path d="M' + curve.map(function (p) { return X(p[0]) + " " + Y(p[1]); }).join("L") + '" fill="none" stroke="' + FIT + '" stroke-width="' + (big ? 3 : 2.5) + '" stroke-linecap="round"/>';
    var labels = pts.length <= (W - L) / 45;
    pts.forEach(function (p) {
      s += '<circle cx="' + X(p[0]) + '" cy="' + Y(p[1]) + '" r="' + (pts.length > 25 ? 3.5 : big ? 7 : 5) + '" fill="#fff" stroke="' + DOT + '" stroke-width="' + (big ? 3 : 2) + '"><title>' + esc(p[2] + ": " + p[1]) + "</title></circle>";
      if (!labels) return;
      // 값은 선에 가리지 않는 쪽에, 그림 밖으로 나가거나 세로 눈금과 겹치지 않게 놓아요
      var half = wide(String(p[1]), 13) / 2, px = X(p[0]) + (!fit ? 0 : fit.f(x1) > fit.f(x0) ? -half - 4 : half + 4);
      s += txt(Math.max(L + half + 6, Math.min(W - half - 3, px)), Y(p[1]) - (big ? 13 : 10), p[1], { b: 1, f: INK });
    });
    return { svg: s + axisNames(g, W, H, L, T, B), note: note };
  }
  function pie(g, W, H, none) {
    var data = g.data.filter(function (d) { return d.v !== 0; }), s = "", total = 0;
    if (!data.length || data.some(function (d) { return d.v < 0; })) return none("0보다 큰 숫자를 적어 주세요");
    data.forEach(function (d) { total += d.v; });
    if (data.length > 6) { // 조각이 많으면 뒤쪽은 "그 밖에"로 모아요
      var rest = data.slice(5), sum = 0; rest.forEach(function (d) { sum += d.v; });
      data = data.slice(0, 5).concat({ name: "그 밖에 " + rest.length + "가지", v: nice(sum), rest: true });
    }
    var r = Math.min(H / 2 - 14, W * 0.24), cx = r + W * 0.05, cy = H / 2, a = -Math.PI / 2, x = cx + r + W * 0.05, gap = Math.min(30, (H - 30) / data.length);
    data.forEach(function (d, i) {
      var b = a + d.v / total * Math.PI * 2, color = d.rest ? REST : SLICES[i], pt = function (t) { return (cx + r * Math.cos(t)).toFixed(2) + " " + (cy + r * Math.sin(t)).toFixed(2); };
      var tip = "<title>" + esc(d.name + ": " + d.v) + "</title>";
      s += data.length === 1 ? '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + color + '">' + tip + "</circle>"
        : '<path d="M' + cx + " " + cy + "L" + pt(a) + "A" + r + " " + r + " 0 " + (b - a > Math.PI ? 1 : 0) + " 1 " + pt(b) + 'Z" fill="' + color + '" stroke="#fff" stroke-width="2">' + tip + "</path>";
      a = b;
      var yy = cy + (i - (data.length - 1) / 2) * gap, share = nice(d.v / total * 100).toFixed(1).replace(/\.0$/, "") + "%";
      s += '<rect x="' + x + '" y="' + (yy - 7) + '" width="14" height="14" rx="3" fill="' + color + '"/>' +
        '<text x="' + (x + 21) + '" y="' + (yy + 5) + '" font-size="14" fill="' + INK + '">' + esc(clip(d.name, 14, W - x - 21 - wide(share, 14) - 12)) + ' <tspan font-weight="700">' + share + "</tspan></text>";
    });
    return { svg: s, note: g.yn ? g.yn + " 합계 " + fmt(total) : "" };
  }

  // ───── 그래프 여러 개를 나란히 ─────
  function columns(n, width) { return n < 2 || width < 440 ? 1 : n === 2 || n === 4 || width < 820 ? 2 : 3; }
  // 읽기만 하는 화면(조 보고서, 선생님 화면): 그래프 카드 글자
  function cards(all, W, H) {
    return all.map(function (g, i) {
      var d = draw(g, W, H);
      return '<figure class="g-card"><figcaption>' + esc(titleOf(g, i)) + " <small>" + typeOf(g.type)[2] + '</small></figcaption><svg class="chart" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc(d.label) + '">' + d.svg + "</svg>" + (d.note ? '<p class="g-note">' + esc(d.note) + "</p>" : "") + "</figure>";
    }).join("");
  }
  return { MAX: MAX, MAX_ROWS: MAX_ROWS, TYPES: TYPES, typeOf: typeOf, list: list, titleOf: titleOf, draw: draw, cards: cards, columns: columns, pack: pack, unpack: unpack, smooth: smooth, fitLine: fitLine, fitInverse: fitInverse };
})();
