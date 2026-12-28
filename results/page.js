// 탐구 결과 정리
(function () {
  var MAXT = 5;
  var $ = function (id) { return document.getElementById(id); };
  var info = $("results"), text = $("results-text");
  var colors = ["#ffd43b", "#ffa94d", "#ff8787", "#74c0fc", "#8ce99a", "#b197fc", "#f783ac"];

  // ── 초안 / 최종안
  // 초안은 처음부터 쓰던 자리(rows, form:results …), 최종안은 앞에 "results:final:"을 붙인 자리에 저장해요. 그래서 예전에 쓴 글은 초안이에요.
  // 아래의 store는 지금 보는 쪽으로 저절로 이어져요. 사진(photo)과 엑셀·CSV 파일(csv)은 같은 실험이라 둘이 같이 써요.
  var raw = window.store, OWN = /^(form:results(-obs|-text)?|rows|trials|gtype|match|graphs)$/;
  function at(v, k) { return v === "final" && OWN.test(k) ? "results:final:" + k : k; }
  function getOf(v, k, d) { return raw.get(at(v, k), d); }
  function hasText(o) { return Object.keys(o || {}).some(function (k) { return String(o[k] || "").trim(); }); }
  function has(v) { // 이 쪽에 쓴 글이 있나요?
    return ["", "-obs", "-text"].some(function (k) { return hasText(getOf(v, "form:results" + k, {})); }) ||
      getOf(v, "rows", []).some(function (r) { return r.join("").trim(); }) || !!getOf(v, "match", "") ||
      getOf(v, "graphs", []).some(function (g, i) { return i || g.t; });
  }
  // 탐구 고급은 최종안에 쓴 글이 있으면 최종안을, 결과 정리는 마지막에 보던 쪽을 열어요. 조 모드에는 초안·최종안이 없어요
  var ver = window.GROUP_CODE ? "draft" : window.withDesign ? (has("final") ? "final" : "draft") : raw.get("results:ver", "draft") === "final" ? "final" : "draft";
  var store = raw;
  if (!window.GROUP_CODE) {
    store = window.store = { get: function (k, d) { return getOf(ver, k, d); }, set: function (k, v) { raw.set(at(ver, k), v); }, of: raw.of, wipe: raw.wipe };
    window.resultsVersions = { get: getOf, has: has }; // 제출(review/common-review.js)과 탐구 고급이 둘 다 읽을 때 써요
  }

  function blank() { var r = [""]; for (var i = 0; i < MAXT; i++) r.push(""); return r; }
  function fit(r) { r = (r || []).slice(0, MAXT + 1); while (r.length < MAXT + 1) r.push(""); return r; }
  var rows = store.get("rows", [blank(), blank(), blank()]).map(fit);
  var trials = store.get("trials", 3);
  var gtype = store.get("gtype", "bar");

  function num(v) { return parseFloat(String(v).replace(",", ".")); }
  function nums(r) {
    return r.slice(1, trials + 1).map(num).filter(function (v) { return !isNaN(v); });
  }
  function avg(r) {
    var n = nums(r);
    return n.length ? Math.round(n.reduce(function (a, b) { return a + b; }, 0) / n.length * 100) / 100 : null;
  }
  function bad(v) { return String(v).trim() !== "" && isNaN(num(v)); }
  function saveRows() { store.set("rows", rows); }

  // ── 측정 횟수 고르기
  var tBox = $("r-trials");
  for (var t = 1; t <= MAXT; t++) {
    tBox.insertAdjacentHTML("beforeend", '<input type="radio" name="trials" id="t' + t + '" value="' + t + '"' + (t === trials ? " checked" : "") + '><label for="t' + t + '">' + t + "번</label>");
  }
  tBox.addEventListener("change", function (e) {
    trials = +e.target.value; store.set("trials", trials); drawTable(); drawChart(); check();
  });

  // ── 표
  var head = $("r-head"), body = $("r-body");
  function drawTable() {
    var h = '<tr><th scope="col">' + esc(info.xname.value || "조건") + "</th>";
    for (var i = 1; i <= trials; i++) h += '<th scope="col">' + i + "회</th>";
    head.innerHTML = h + '<th scope="col" class="avg-h">평균</th><th class="no-print"><span class="sr-only">지우기</span></th></tr>';
    body.innerHTML = rows.map(function (r, i) {
      var s = '<tr><td><input type="text" data-r="' + i + '" data-c="0" value="' + esc(r[0]) + '" aria-label="' + (i + 1) + '번째 조건" placeholder="' + (i === 0 ? "예) 면" : "") + '"></td>';
      for (var j = 1; j <= trials; j++) {
        s += '<td><input type="text" inputmode="decimal" data-r="' + i + '" data-c="' + j + '" value="' + esc(r[j]) + '" aria-label="' + (i + 1) + "번째 조건 " + j + '회"' + (bad(r[j]) ? ' class="bad"' : "") + "></td>";
      }
      var a = avg(r);
      return s + '<td class="avg">' + (a == null ? "-" : a) + '</td><td class="no-print"><button type="button" class="del-row" data-del="' + i + '" aria-label="' + (i + 1) + '번째 줄 지우기">✖</button></td></tr>';
    }).join("");
  }
  body.addEventListener("input", function (e) {
    var el = e.target; if (!el.dataset.r) return;
    var r = rows[el.dataset.r]; r[el.dataset.c] = el.value; saveRows();
    if (+el.dataset.c > 0) el.classList.toggle("bad", bad(el.value));
    var a = avg(r); el.closest("tr").querySelector(".avg").textContent = a == null ? "-" : a;
    drawChart(); check();
  });
  body.addEventListener("click", function (e) {
    var b = e.target.closest("[data-del]"); if (!b) return;
    var r = rows[+b.dataset.del];
    if (r.join("") && !confirm("이 줄을 지울까요?")) return;
    rows.splice(+b.dataset.del, 1); if (!rows.length) rows.push(blank());
    saveRows(); drawTable(); drawChart(); check();
  });
  $("r-add").addEventListener("click", function () {
    rows.push(blank()); saveRows(); drawTable();
    var ins = body.querySelectorAll("tr:last-child input"); if (ins[0]) ins[0].focus();
  });

  // ── 그래프 (5개까지. 종류와 그리는 법은 graph.js, 저장 모양도 거기 적혀 있어요)
  var G = window.scienceGraph, grid = $("g-grid"), bar = $("g-types"), edit = $("g-edit");
  var graphs = readGraphs(store.get("graphs", [])), pick = 0, locked = false, lastWide = 0, only = false; // only = 표를 접고 그래프만 한 화면에
  function readGraphs(a) { a = Array.isArray(a) ? a.slice(0, G.MAX) : []; if (!a.length) a.push({ t: "" }); return a; }
  function saveGraphs() { store.set("graphs", graphs); }
  function allGraphs() { return G.list({ rows: rows, trials: trials, gtype: gtype, graphs: graphs, xn: info.xname.value, yn: info.yname.value }); }
  function ownRows(g) { return (g.rows || []).some(function (r) { return r.join("").trim(); }); }

  function drawChart() {
    var all = allGraphs(), n = all.length, room = grid.clientWidth || 640, cols = G.columns(n, room), W = 640, H = 320;
    lastWide = grid.clientWidth;
    pick = Math.min(pick, n - 1);
    if (n > 1) { // 여러 개면 한 화면에 다 들어오게 화면 높이에 맞춰요
      W = Math.max(240, Math.floor((room - 12 * (cols - 1)) / cols) - 18);
      H = Math.round(cols === 1 ? W * 0.62 : Math.max(175, Math.min(W * 0.66, n <= cols ? window.innerHeight * 0.42 : only ? (window.innerHeight - 190) / Math.ceil(n / cols) - 60 : window.innerHeight / Math.ceil(n / cols) - 230)));
    }
    grid.style.setProperty("--cols", cols);
    grid.classList.toggle("many", n > 1);
    grid.classList.toggle("tight", cols > 1 && n > cols); // 두 줄이면 표를 낮게 하고 안에서 넘겨 봐요
    while (grid.children.length > n) grid.lastElementChild.remove();
    for (var k = grid.children.length; k < n; k++) grid.insertAdjacentHTML("beforeend", '<figure class="g-card" data-g="' + k + '"><figcaption><button type="button"></button></figcaption><svg class="chart" role="img"></svg><p class="g-note"></p><div class="g-table"></div></figure>');
    all.forEach(function (g, i) {
      if (i && graphs[i].src !== "table") g.empty = "아래 칸에 숫자를 넣어 보세요";
      var d = G.draw(g, W, H), f = grid.children[i], b = f.querySelector("button"), svg = f.querySelector("svg");
      b.textContent = (n > 1 ? i + 1 + ". " : "") + G.titleOf(g, i);
      b.setAttribute("aria-pressed", i === pick);
      f.querySelector("figcaption").hidden = n < 2 && !g.t;
      f.classList.toggle("on", n > 1 && i === pick);
      svg.setAttribute("viewBox", "0 0 " + W + " " + H); svg.innerHTML = d.svg; svg.setAttribute("aria-label", d.label);
      f.querySelector(".g-note").textContent = d.note;
    });
    grid.classList.toggle("only", only && n > 1);
    $("g-only").hidden = n < 2; $("g-only").setAttribute("aria-pressed", only); $("g-only").textContent = only ? "표도 보기" : "그래프만 보기";
    $("g-add").textContent = "그래프 추가 (" + n + "/" + G.MAX + ")";
    $("g-add").disabled = locked || n >= G.MAX;
    // 고른 그래프의 모양 단추
    var now = all[pick].type;
    if (!bar.children.length) {
      bar.innerHTML = '<b id="g-which"></b><div class="chips" role="radiogroup" aria-labelledby="g-which">' + G.TYPES.map(function (t) {
        return '<input type="radio" name="gtype" id="g-' + t[0] + '" value="' + t[0] + '"><label for="g-' + t[0] + '">' + t[1] + "</label>";
      }).join("") + "</div>";
    }
    $("g-which").textContent = n > 1 ? pick + 1 + "번 그래프 모양" : "그래프 모양";
    bar.querySelectorAll("input").forEach(function (r) { r.checked = r.value === now; r.disabled = locked; });
    if ($("g-tip")) $("g-tip").textContent = G.typeOf(now)[3];
    mark();
  }

  // 고른 그래프의 제목, 축 이름, 그릴 값. 1번의 축 이름은 ① 탐구 정보와 같은 칸이에요
  function valueOf(k) { return (pick ? graphs[pick][k] : k === "xn" ? info.xname.value : k === "yn" ? info.yname.value : graphs[0][k]) || ""; }
  function drawEdit() {
    var g = graphs[pick], own = pick && g.src !== "table", off = locked ? " readonly" : "", dis = locked ? " disabled" : "";
    var field = function (k, label, ph) { return '<div><label for="g-' + k + '">' + label + '</label><input type="text" maxlength="80" id="g-' + k + '" data-gk="' + k + '" value="' + esc(valueOf(k)) + '" placeholder="' + ph + '"' + off + "></div>"; };
    var h = '<div class="g-set">' + field("t", (graphs.length > 1 ? pick + 1 + "번 " : "") + "그래프 제목", esc(G.titleOf(Object.assign(allGraphs()[pick], { t: "" }), pick)));
    var axes = field("xn", "가로축 이름", pick ? "예) 압력(기압)" : "예) 천의 종류") + field("yn", "세로축 이름", pick ? "예) 부피(mL)" : "예) 물의 무게(g)");
    if (!pick) h += axes;
    else {
      h += '<div><span class="label">그릴 값</span><div class="chips" role="radiogroup" aria-label="그릴 값">' +
        '<input type="radio" name="g-src" id="g-own" value="own"' + (own ? " checked" : "") + dis + '><label for="g-own">따로 적기</label>' +
        '<input type="radio" name="g-src" id="g-table" value="table"' + (own ? "" : " checked") + dis + '><label for="g-table">1번 표의 평균</label></div></div>';
      if (own) h += axes;
      h += '<div><button type="button" class="btn ghost small" id="g-del"' + dis + ">" + (pick + 1) + "번 그래프 지우기</button></div>";
    }
    h += "</div>" + (own ? '<p class="tip">엑셀에서 두 칸을 복사해 표에 붙여 넣어도 돼요.</p>' : "");
    edit.innerHTML = h;
  }
  // 2~5번 그래프 바로 아래의 표. 1번 카드에는 결과 표(#g-result)가 늘 있어요
  function drawTables() {
    graphs.forEach(function (g, n) {
      if (!n) return;
      var slot = grid.children[n].querySelector(".g-table");
      if (g.src === "table") { slot.innerHTML = '<p class="g-note">1번 그래프의 표를 같이 써요.</p>'; return; }
      slot.innerHTML = '<div class="table-scroll"><table class="data"><thead><tr><th scope="col">가로축 값</th><th scope="col">세로축 값</th></tr></thead><tbody>' + g.rows.map(function (r, i) {
        return "<tr>" + [0, 1].map(function (c) {
          return '<td><input type="text" maxlength="40"' + (c ? ' inputmode="decimal"' : "") + ' data-gr="' + i + '" data-gc="' + c + '" value="' + esc(r[c]) + '" aria-label="' + (n + 1) + "번 그래프 " + (i + 1) + "번째 줄 " + (c ? "세로축" : "가로축") + ' 값"' + (c && bad(r[1]) ? ' class="bad"' : "") + (locked ? " readonly" : "") + "></td>";
        }).join("") + "</tr>";
      }).join("") + '</tbody></table></div><div class="row no-print"><button type="button" class="btn small g-row"' + (locked || g.rows.length >= G.MAX_ROWS ? " disabled" : "") + ">줄 추가</button></div>";
    });
  }
  function drawGraphs() { drawChart(); drawTables(); drawEdit(); }
  function choose(i) { pick = i; drawChart(); drawEdit(); } // 표는 다시 그리지 않아요. 쓰던 칸의 커서가 사라지지 않게

  bar.addEventListener("change", function (e) {
    if (pick) { graphs[pick].type = e.target.value; saveGraphs(); } else { gtype = e.target.value; store.set("gtype", gtype); }
    drawChart();
  });
  grid.addEventListener("click", function (e) { var f = e.target.closest(".g-card"); if (f && graphs.length > 1 && +f.dataset.g !== pick) choose(+f.dataset.g); });
  grid.addEventListener("focusin", function (e) { var f = e.target.closest(".g-card"); if (f && +f.dataset.g !== pick) choose(+f.dataset.g); });
  $("g-only").addEventListener("click", function () { only = !only; drawChart(); });
  $("g-add").addEventListener("click", function () {
    if (graphs.length >= G.MAX) return;
    only = false;
    var empty = []; for (var i = 0; i < 5; i++) empty.push(["", ""]);
    graphs.push({ t: "", type: "curve", src: "own", xn: "", yn: "", rows: empty });
    saveGraphs(); pick = graphs.length - 1; drawGraphs(); grid.lastElementChild.querySelector("[data-gr]").focus();
  });
  edit.addEventListener("input", function (e) {
    var el = e.target, g = graphs[pick];
    if (!pick && /^[xy]n$/.test(el.dataset.gk)) {
      var to = info[el.dataset.gk === "xn" ? "xname" : "yname"]; to.value = el.value;
      to.dispatchEvent(new Event("input", { bubbles: true })); to.dispatchEvent(new Event("change", { bubbles: true })); return;
    }
    if (!el.dataset.gk) return;
    g[el.dataset.gk] = el.value; saveGraphs(); drawChart();
  });
  function cardOf(el) { return graphs[+el.closest(".g-card").dataset.g]; }
  grid.addEventListener("input", function (e) {
    var el = e.target; if (!el.dataset.gr) return;
    cardOf(el).rows[el.dataset.gr][el.dataset.gc] = el.value;
    if (el.dataset.gc === "1") el.classList.toggle("bad", bad(el.value));
    saveGraphs(); drawChart();
  });
  grid.addEventListener("click", function (e) {
    if (!e.target.classList.contains("g-row")) return;
    var f = e.target.closest(".g-card"), g = cardOf(e.target);
    g.rows.push(["", ""]); saveGraphs(); drawTables();
    f.querySelector('[data-gr="' + (g.rows.length - 1) + '"]').focus();
  });
  edit.addEventListener("change", function (e) {
    if (e.target.name !== "g-src") return;
    graphs[pick].src = e.target.value; saveGraphs(); drawGraphs(); $("g-" + e.target.value).focus();
  });
  edit.addEventListener("click", function (e) {
    var g = graphs[pick];
    if (e.target.id === "g-del") {
      if ((ownRows(g) || g.t) && !confirm(pick + 1 + "번 그래프를 지울까요? 여기에 적은 값도 지워져요.")) return;
      graphs.splice(pick, 1); saveGraphs(); pick--; drawGraphs();
    }
  });
  // 엑셀에서 여러 칸을 복사해 붙여 넣기
  grid.addEventListener("paste", function (e) {
    var el = e.target, t = (e.clipboardData || { getData: function () { return ""; } }).getData("text/plain").replace(/[\r\n]+$/, "");
    if (locked || !el.dataset.gr || !/[\t\n]/.test(t)) return;
    e.preventDefault();
    var g = cardOf(el), r0 = +el.dataset.gr, c0 = +el.dataset.gc, lines = t.split(/\r\n|\r|\n/), cut = r0 + lines.length > G.MAX_ROWS;
    lines.slice(0, G.MAX_ROWS - r0).forEach(function (l, i) {
      while (g.rows.length <= r0 + i) g.rows.push(["", ""]);
      l.split("\t").slice(0, 2 - c0).forEach(function (v, j) { g.rows[r0 + i][c0 + j] = v.trim().slice(0, 40); });
    });
    saveGraphs(); drawGraphs();
    if (cut) toast("값은 " + G.MAX_ROWS + "줄까지만 넣을 수 있어요");
  });
  // 폭이 바뀌면 글씨 크기가 유지되게 다시 그려요
  function resized() { if (grid.clientWidth && (graphs.length > 1 || !lastWide) && grid.clientWidth !== lastWide) drawChart(); }
  if (window.ResizeObserver) new ResizeObserver(resized).observe(grid); else window.addEventListener("resize", resized);

  // ── 초안 / 최종안 바꿔 보기
  var VER_TIP = {
    draft: "실험하고 나서 먼저 혼자 힘으로 정리해 보세요. 틀려도 괜찮아요!",
    final: "초안을 다시 읽고 고쳐 써요. '초안 내용 불러오기'를 누르면 초안에서 시작할 수 있어요. 사진과 엑셀·CSV 파일은 초안과 같이 써요."
  };
  function eachField(cb) {
    document.querySelectorAll("form[data-autosave]").forEach(function (f) {
      var o = store.get("form:" + f.dataset.autosave, {});
      Array.prototype.forEach.call(f.elements, function (el) { if (el.name && !/^(radio|checkbox|button|submit|file)$/.test(el.type)) cb(el, o[el.name], f); });
    });
  }
  function showTabs() {
    document.querySelectorAll("[data-rver]").forEach(function (b) { b.setAttribute("aria-selected", b.dataset.rver === ver ? "true" : "false"); });
    if ($("r-copy")) $("r-copy").hidden = ver !== "final";
    if ($("r-print-ver")) $("r-print-ver").textContent = window.GROUP_CODE ? "" : ver === "final" ? "(최종안)" : "(초안)";
    if (duo) $("r-ver").hidden = !has("final"); // 탐구 고급: 최종안을 쓴 보고서에만 탭이 보여요
  }
  function show(v) { // 저장된 그 쪽 글을 화면에 채워요
    ver = v;
    if (!duo) raw.set("results:ver", v);
    eachField(function (el, x) { el.value = x == null ? "" : x; });
    rows = store.get("rows", [blank(), blank(), blank()]).map(fit); trials = store.get("trials", 3); gtype = store.get("gtype", "bar");
    match = store.get("match", ""); graphs = readGraphs(store.get("graphs", [])); pick = 0; last = null;
    $("t" + trials).checked = true;
    text.querySelectorAll("input[name=match]").forEach(function (x) { x.checked = x.value === match; });
    showTabs(); drawTable(); drawGraphs(); showTip(); check();
    document.dispatchEvent(new Event("results:ver"));
  }
  document.querySelectorAll("[data-rver]").forEach(function (b) { b.addEventListener("click", function () { if (b.dataset.rver !== ver) show(b.dataset.rver); }); });
  if ($("r-copy")) $("r-copy").addEventListener("click", function () {
    if (!has("draft")) { toast("초안에 적은 내용이 아직 없어요"); return; }
    if (has("final") && !confirm("최종안에 적은 내용을 초안 내용으로 바꿀까요?")) return;
    FORMS.forEach(function (k) { store.set("form:" + k, getOf("draft", "form:" + k, {})); });
    store.set("rows", getOf("draft", "rows", [])); store.set("trials", getOf("draft", "trials", 3)); store.set("gtype", getOf("draft", "gtype", "bar"));
    store.set("match", getOf("draft", "match", "")); store.set("graphs", getOf("draft", "graphs", []));
    show("final");
    toast("초안을 불러왔어요. 이제 고쳐 볼까요? 🐥");
  });

  // 최종안: 초안과 달라진 곳을 빨간색으로 (탐구 고급에는 안내가 없어서 빼요)
  var marking = 0;
  function mark() { if (!duo && !window.GROUP_CODE && !marking) marking = setTimeout(markNow, 0); }
  function markNow() {
    marking = 0;
    var on = ver === "final", D = window.scienceDiff, count = 0, none = "<i>(비어 있었어요)</i>";
    function trim(x) { return String(x == null ? "" : x).trim(); }
    eachField(function (el, x, f) {
      var now = trim(el.value), was = on ? trim(getOf("draft", "form:" + f.dataset.autosave, {})[el.name]) : "", ch = on && now !== was;
      el.classList.toggle("changed", ch); if (ch) count++;
      D.box(el, ch, ch ? "<b>초안:</b> " + (was ? esc(was).replace(/\n/g, "<br>") : none) + "<br><b>바뀐 곳:</b> " + (now ? D.html(was, now) : "<i>(지웠어요)</i>") : "");
    });
    // 표: 조건 이름이 같은 초안 줄과 비교해요. 이름을 고친 줄은 같은 자리의 줄과 비교해요
    var old = on ? getOf("draft", "rows", []).map(fit) : [], oldN = getOf("draft", "trials", 3), names = rows.map(function (r) { return trim(r[0]); }), cells = 0;
    body.querySelectorAll("input[data-r]").forEach(function (el) {
      var i = +el.dataset.r, c = +el.dataset.c, same = old.filter(function (r) { return trim(r[0]) && trim(r[0]) === names[i]; })[0];
      var r = same || (old[i] && names.indexOf(trim(old[i][0])) < 0 ? old[i] : null), was = r && c <= oldN ? trim(r[c]) : "", ch = on && trim(el.value) !== was;
      el.classList.toggle("changed", ch); el.title = ch ? "초안: " + (was || "비어 있었어요") : ""; if (ch) cells++;
    });
    var used = function (a) { return a.filter(function (r) { return r.join("").trim(); }); }, tableCh = on && (cells > 0 || (used(old).length > 0 && (used(old).length !== used(rows).length || oldN !== trials)));
    if (tableCh) count++;
    D.box(body.closest(".table-scroll"), tableCh, !tableCh ? "" : "<b>초안의 표</b>" + (used(old).length ? '<div class="table-scroll"><table class="data"><thead><tr><th>' + esc(getOf("draft", "form:results", {}).xname || "조건") + "</th>" +
      [1, 2, 3, 4, 5].slice(0, oldN).map(function (n) { return "<th>" + n + "회</th>"; }).join("") + "</tr></thead><tbody>" +
      used(old).map(function (r) { return "<tr>" + r.slice(0, oldN + 1).map(function (x) { return "<td>" + esc(x) + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table></div>" : " " + none));
    // 그래프
    var i0 = getOf("draft", "form:results", {}), was = on ? G.list({ rows: old, trials: oldN, gtype: getOf("draft", "gtype", "bar"), graphs: getOf("draft", "graphs", []), xn: i0.xname, yn: i0.yname }).filter(function (g) { return g.data.length; }) : [];
    var graphCh = on && JSON.stringify(was) !== JSON.stringify(allGraphs().map(function (g) { return { t: g.t, type: g.type, xn: g.xn, yn: g.yn, data: g.data }; }).filter(function (g) { return g.data.length; }));
    if (graphCh) count++;
    D.box(grid, graphCh, !graphCh ? "" : "<b>초안의 그래프</b>" + (was.length ? '<div class="g-grid' + (was.length > 1 ? " many" : "") + '" style="--cols:' + Math.min(2, was.length) + '">' + G.cards(was, was.length > 1 ? 380 : 640, was.length > 1 ? 250 : 320) + "</div>" : " " + none));
    // 가설 비교
    var m0 = on ? getOf("draft", "match", "") : "", mCh = on && m0 !== match; if (mCh) count++;
    D.box($("m1").closest(".chips"), mCh, mCh ? "<b>초안:</b> " + (esc(m0) || "<i>(고르지 않았어요)</i>") : "");
    if ($("r-ver-tip")) $("r-ver-tip").textContent = VER_TIP[ver] + (on && has("draft") ? count ? " 초안과 달라진 곳 " + count + "군데는 빨갛게 보여요." : " 초안과 달라진 곳은 빨갛게 보여요." : "");
  }
  document.querySelectorAll("form[data-autosave]").forEach(function (f) { f.addEventListener("input", mark); });

  info.addEventListener("input", function () {
    drawChart();
    if (!pick) edit.querySelectorAll("[data-gk]").forEach(function (x) { if (x.value !== valueOf(x.dataset.gk)) x.value = valueOf(x.dataset.gk); });
    head.rows[0].cells[0].textContent = info.xname.value || "조건"; check(); });

  // ── CSV 그래프(csv.js)가 이 표를 채울 때 써요
  window.resultsTable = {
    // 조 모드(group/mode.js): 조원이 고친 표·그래프 모양·가설 비교를 화면에 넣어요. 쓰고 있는 칸은 그대로 둬요.
    sync: function (o) {
      var same = rows.length === o.rows.length && trials === o.trials && body.rows.length === o.rows.length;
      var at = document.activeElement, r = at && at.dataset ? at.dataset.r : null, c = r != null ? at.dataset.c : null;
      rows = o.rows.map(fit); trials = o.trials; gtype = o.gtype; match = o.match;
      syncGraphs(o.graphs);
      $("t" + trials).checked = true;
      text.querySelectorAll("input[name=match]").forEach(function (x) { x.checked = x.value === match; });
      if (same) {
        body.querySelectorAll("input[data-r]").forEach(function (x) {
          var v = rows[x.dataset.r][x.dataset.c];
          if (x.value !== v) x.value = v;
          if (+x.dataset.c > 0) x.classList.toggle("bad", bad(v));
        });
        rows.forEach(function (x, i) { var a = avg(x); body.rows[i].querySelector(".avg").textContent = a == null ? "-" : a; });
      } else {
        drawTable();
        var el = r != null && body.querySelector('[data-r="' + r + '"][data-c="' + c + '"]'); if (el) el.focus();
      }
      drawChart(); showTip(); check();
    },
    lock: function (no) { if (locked !== no) { locked = no; drawGraphs(); } }, // 조 모드에서 읽기만 할 때
    // csv.js: 파일로 그린 그래프를 여기에 넣어요. 넣은 개수를 돌려줘요
    addGraphs: function (list) {
      list = list.slice(0, G.MAX - graphs.length);
      if (locked || !list.length) return 0;
      graphs = graphs.concat(list); saveGraphs(); pick = graphs.length - list.length; drawGraphs();
      return list.length;
    },
    used: function () { return rows.some(function (r) { return r.join("").trim(); }); },
    fill: function (list, n, xname, yname) {
      rows = list.map(fit); trials = n;
      saveRows(); store.set("trials", trials); $("t" + n).checked = true;
      if (!info.xname.value) info.xname.value = xname;
      if (!info.yname.value) info.yname.value = yname;
      info.dispatchEvent(new Event("input"));
      drawTable(); choose(0); check();
    }
  };

  // 조원이 고친 그래프 넣기. 쓰고 있는 칸은 커서가 튀지 않게 그대로 둬요
  function syncGraphs(list) {
    if (!list) return;
    var was = graphs, shape = function (a) { return a.map(function (g) { return g.src + "/" + (g.rows || []).length; }).join(); };
    graphs = readGraphs(list);
    if (shape(was) === shape(graphs)) {
      edit.querySelectorAll("input[type=text]").forEach(function (x) {
        if (x.value !== valueOf(x.dataset.gk)) x.value = valueOf(x.dataset.gk);
      });
      grid.querySelectorAll("[data-gr]").forEach(function (x) {
        var v = cardOf(x).rows[x.dataset.gr][x.dataset.gc];
        if (x.value !== v) x.value = v;
        if (x.dataset.gc === "1") x.classList.toggle("bad", bad(v));
      });
      return;
    }
    pick = Math.min(pick, graphs.length - 1);
    var at = document.activeElement, card = at && at.dataset.gr ? at.closest(".g-card").dataset.g : "";
    var key = card ? '#g-grid [data-g="' + card + '"] [data-gr="' + at.dataset.gr + '"][data-gc="' + at.dataset.gc + '"]' : at && edit.contains(at) && at.id ? "#" + at.id : "";
    drawGraphs();
    var el = key && document.querySelector(key); if (el) el.focus();
  }

  // ── 탐구 설계 불러오기 (최종안 우선, 없으면 초안)
  function designConds(d) {
    var unit = String(d.ivUnit || "").trim();
    return String(d.iv2 || "").split(/[,，、\/]/).map(function (p) {
      p = p.trim(); if (!p) return "";
      var m = p.match(/(-?\d+(?:\.\d+)?)\s*([^\d\s]*)$/);
      return m ? m[1] + ((m[2] || unit) ? " " + (m[2] || unit) : "") : p;
    }).filter(Boolean);
  }
  $("r-import").addEventListener("click", function () {
    var fin = store.get("design:final", null), d = fin && Object.keys(fin).length ? fin : store.get("design:draft", {});
    var v = function (k) { return String(d[k] == null ? "" : d[k]).trim(); };
    var withUnit = function (t, u) { return v(t) ? v(t) + (v(u) ? "(" + v(u) + ")" : "") : ""; };
    var map = {
      title: v("question") || v("topic"),
      xname: withUnit("ivTerm", "ivUnit"),
      yname: withUnit("dvTerm", "dvUnit"),
      cv: [1, 2, 3, 4, 5, 6].map(function (i) { return v("cv" + i); }).filter(Boolean).join(", "),
      date: /^\d{4}-\d{2}-\d{2}$/.test(v("date")) ? v("date") : ""
    };
    var conds = designConds(d), reps = parseInt(v("reps"), 10);
    var keys = Object.keys(map).filter(function (k) { return map[k]; });
    if (!keys.length && !conds.length) { toast("탐구 설계에 적은 내용이 아직 없어요 📝"); return; }
    var clash = keys.some(function (k) { return info[k].value && info[k].value !== map[k]; });
    var over = clash && confirm("이미 적은 칸이 있어요. 탐구 설계 내용으로 바꿀까요?\n(취소를 누르면 빈칸만 채워요)");
    var n = 0;
    keys.forEach(function (k) { if (!info[k].value || over) { info[k].value = map[k]; n++; } });
    if (conds.length) {
      var used = rows.some(function (r) { return r.slice(1).some(function (x) { return String(x).trim(); }); });
      if (!used || confirm("표의 조건을 탐구 설계의 조건(" + conds.join(", ") + ")으로 바꿀까요?\n(전에 적은 숫자는 지워져요)")) {
        rows = conds.map(function (c) { var r = blank(); r[0] = c; return r; }); saveRows(); n++;
        if (reps >= 1 && reps <= MAXT) { trials = reps; store.set("trials", trials); var tr = $("t" + reps); if (tr) tr.checked = true; }
      }
    }
    info.dispatchEvent(new Event("input"));
    drawTable(); drawChart(); check();
    toast(n ? "탐구 설계 " + (fin && Object.keys(fin).length ? "최종안" : "초안") + "에서 가져왔어요 🐥" : "채울 빈칸이 없어요");
  });

  // ── 사진
  var pIn = $("r-photo"), pImg = $("r-photo-img"), pEmpty = $("r-photo-empty"), pDel = $("r-photo-del");
  function showPhoto(src) {
    pImg.hidden = !src; pEmpty.hidden = !!src; pDel.hidden = !src;
    pImg.closest("div").classList.toggle("no-photo", !src);
    if (src) pImg.src = src; else pImg.removeAttribute("src");
  }
  showPhoto(store.get("photo", ""));
  pIn.addEventListener("change", function () {
    var f = pIn.files[0]; if (!f) return;
    var img = new Image(), url = URL.createObjectURL(f);
    img.onload = function () {
      var k = Math.min(1, 900 / Math.max(img.width, img.height));
      var c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      var data = c.toDataURL("image/jpeg", 0.75);
      URL.revokeObjectURL(url);
      store.set("photo", data);
      showPhoto(data);
      toast(store.get("photo", "") ? "사진을 붙였어요 📷" : "사진이 너무 커서 저장은 못 했어요. 인쇄는 할 수 있어요!");
    };
    img.onerror = function () { URL.revokeObjectURL(url); toast("이 파일은 사진으로 열 수 없어요"); };
    img.src = url;
    pIn.value = "";
  });
  pDel.addEventListener("click", function () { store.set("photo", ""); showPhoto(""); });

  // ── 문장 틀
  document.querySelectorAll(".frame").forEach(function (b) {
    b.addEventListener("click", function () {
      var ta = $(b.dataset.target), start = ta.value.trim() ? ta.value.replace(/\s*$/, "\n") : "";
      ta.value = start + b.dataset.frame;
      ta.dispatchEvent(new Event("input", { bubbles: true }));
      var p = ta.value.indexOf("[  ]", start.length);
      ta.focus(); if (p >= 0) ta.setSelectionRange(p, p + 4);
    });
  });
  // 빈칸 [  ]을 누르면 통째로 골라져서, 바로 쓰면 그 자리가 바뀌어요.
  ["r-what", "r-con"].forEach(function (id) {
    var ta = $(id);
    ta.addEventListener("click", function () {
      var s = ta.selectionStart, e = ta.selectionEnd, re = /\[ *\]/g, m;
      while ((m = re.exec(ta.value))) {
        if (s >= m.index && e <= re.lastIndex) { ta.setSelectionRange(m.index, re.lastIndex); return; }
      }
    });
  });

  // ── 가설 비교
  var tips = {
    "맞았다": "좋아요! 결론에 \"가설처럼 ~했다\"라고 써 보세요.",
    "일부 맞았다": "어떤 부분이 맞고 어떤 부분이 달랐는지 나눠서 써 보세요.",
    "틀렸다": "가설이 달라도 괜찮아요! 과학자들도 자주 그래요. 왜 달랐을지 생각해 보는 게 진짜 탐구예요."
  };
  var match = store.get("match", "");
  function showTip() { var tp = $("r-match-tip"); tp.hidden = !match; tp.textContent = tips[match] || ""; }
  text.querySelectorAll("input[name=match]").forEach(function (r) {
    r.checked = r.value === match;
    r.addEventListener("change", function () { match = r.value; store.set("match", match); showTip(); check(); });
  });
  showTip();
  text.addEventListener("input", check);

  // ── 스스로 점검
  var filled = function () { return rows.filter(function (r) { return avg(r) != null; }); };
  var items = [
    ["탐구 질문을 적었어요", "", function () { return info.title.value.trim(); }],
    ["가로축과 세로축 이름을 적었어요", "잰 것 뒤에 (g), (cm), (초) 같은 단위도 붙여요", function () { return info.xname.value.trim() && info.yname.value.trim(); }],
    ["두 가지 넘는 조건을 비교했어요", "", function () { return filled().length >= 2; }],
    ["조건마다 3번 넘게 쟀어요", "한 번만 재면 실수가 섞일 수 있어요", function () { var d = filled(); return d.length && d.every(function (r) { return nums(r).length >= 3; }); }],
    ["결과에서 알게 된 규칙을 적었어요", "", function () { return text.found.value.trim(); }],
    ["가설과 비교했어요", "", function () { return match; }],
    ["결론을 한 문장으로 썼어요", "", function () { return text.conclusion.value.trim(); }],
    ["아쉬운 점이나 더 궁금한 점을 적었어요", "", function () { return text.improve.value.trim() || text.next.value.trim(); }]
  ];
  var cheers = ["시작해 볼까요? 🐣", "좋아요, 한 칸씩 채워 봐요! 🐣", "절반 넘게 왔어요! 🐥", "거의 다 왔어요! 🐥✨", "완벽해요! 멋진 꼬마 과학자 🐔🎉"];
  var last = null;
  function check() {
    var done = 0;
    $("r-check").innerHTML = items.map(function (it) {
      var ok = !!it[2](); if (ok) done++;
      return '<li class="' + (ok ? "ok" : "") + '"><span class="mark" aria-hidden="true">' + (ok ? "✔" : "") + "</span><span>" + it[0] + (it[1] ? "<small>" + it[1] + "</small>" : "") + '<span class="sr-only">' + (ok ? " (했어요)" : " (아직)") + "</span></span></li>";
    }).join("");
    var p = done / items.length;
    $("r-meter").style.width = p * 100 + "%";
    $("r-chick").style.left = Math.max(3, Math.min(97, p * 100)) + "%";
    $("r-chick").textContent = p === 1 ? "🐔" : p >= .5 ? "🐥" : "🐣";
    $("r-cheer").textContent = cheers[p === 1 ? 4 : p >= .75 ? 3 : p >= .5 ? 2 : p > 0 ? 1 : 0];
    if (p === 1 && last !== null && last < 1) toast("모두 해냈어요! 🎉");
    last = p;
    mark();
  }

  // ── 인쇄, 지우기
  function grow() { document.querySelectorAll("textarea").forEach(function (ta) { ta.style.height = "auto"; ta.style.height = ta.scrollHeight + 4 + "px"; }); }
  window.addEventListener("beforeprint", grow);
  $("r-print").addEventListener("click", function () { grow(); window.print(); });

  // ── 임시저장: 이 기기 + (로그인했으면) 내 계정 saves/{uid}/pages/results
  // 학생은 저장(덮어쓰기)만 해요. 저장본 지우기는 선생님(관리자)만 할 수 있어요.
  // 탐구 고급(pro/page.js)은 이 파일을 같이 쓰면서 window.withDesign을 먼저 만들어 둬요. 그러면 탐구 설계도 함께 저장하고 불러와요.
  //   { state(): 지금 설계 글자, ask(): 저장해도 되면 true, save(): 계정에 저장, load(): 계정에서 읽기, offer(결과 저장본, 설계 저장본, restore) }
  var duo = window.withDesign || null;
  var SDK = "https://www.gstatic.com/firebasejs/13.4.0/";
  var FORMS = ["results", "results-obs", "results-text"];
  var cloud = null; // { fs, ref }
  // 저장본: 맨 바깥 = 초안(예전 저장본과 같은 모양) + 둘이 같이 쓰는 csv, final = 최종안
  function pack(v) {
    var now = v === ver, a = now ? rows : getOf(v, "rows", [blank(), blank(), blank()]).map(fit);
    // Firestore는 배열 안의 배열을 못 담아서 줄마다 {v: [...]}로 감싸요
    var data = { rows: a.map(function (r) { return { v: r }; }), trials: now ? trials : getOf(v, "trials", 3), gtype: now ? gtype : getOf(v, "gtype", "bar"),
      match: now ? match : getOf(v, "match", ""), graphs: JSON.stringify(now ? graphs : readGraphs(getOf(v, "graphs", []))) };
    FORMS.forEach(function (k) { data["form_" + k.replace("-", "_")] = getOf(v, "form:" + k, {}); });
    return data;
  }
  function snapshot() {
    var data = pack("draft");
    data.csv = JSON.stringify(store.get("csv", null)); data.final = pack("final");
    return data;
  }
  function unpack(v, data) {
    function set(k, x) { raw.set(at(v, k), x); }
    FORMS.forEach(function (k) { var x = data["form_" + k.replace("-", "_")]; if (x) set("form:" + k, x); });
    if (data.rows) set("rows", data.rows.map(function (r) { return r && r.v ? r.v : r; }));
    if (data.trials) set("trials", data.trials);
    if (data.gtype) set("gtype", data.gtype);
    set("match", data.match || "");
    if (data.graphs) set("graphs", JSON.parse(data.graphs));
  }
  function restore(data) {
    if (!data) return;
    unpack("draft", data);
    if (data.final) unpack("final", data.final); // 최종안이 생기기 전의 저장본이면 이 기기의 최종안을 그대로 둬요
    if (data.csv) store.set("csv", JSON.parse(data.csv));
    location.reload();
  }
  function when(ms) {
    var d = new Date(ms), now = new Date();
    var t = d.toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit" });
    return d.toDateString() === now.toDateString() ? "오늘 " + t : (d.getMonth() + 1) + "월 " + d.getDate() + "일 " + t;
  }
  function showSaved() {
    var at = store.get("results:savedAt", 0), where = store.get("results:savedWhere", "");
    $("r-save-status").textContent = at ? "마지막 임시저장: " + when(at) + (where === "cloud" ? " (내 계정에 저장됨 ☁️)" : " (이 기기에 저장됨)") : (cloud ? "로그인되어 있어요. 임시저장하면 다른 기기에서도 이어 쓸 수 있어요." : "");
  }
  function state() { return JSON.stringify(snapshot()) + (duo ? duo.state() : ""); }
  function save() {
    if (duo && !duo.ask(!!cloud, checked)) return Promise.resolve();
    var at = Date.now(), data = snapshot();
    store.set("results:saved", { at: at, data: data });
    store.set("results:savedAt", at); store.set("results:savedWhere", "local");
    if (!cloud) { showSaved(); toast("이 기기에 임시저장했어요 💾"); return Promise.resolve(); }
    $("r-save").disabled = $("r-save-fab").disabled = true;
    var now = state();
    return Promise.all([cloud.save({ at: at, data: JSON.parse(JSON.stringify(data)) }), duo && duo.save()]).then(function () {
      store.set("results:savedWhere", "cloud"); asLoaded = now; showSaved(); toast("내 계정에 임시저장했어요 ☁️");
      document.dispatchEvent(new Event("report:saved"));
    }).catch(function (e) {
      console.warn(e); showSaved(); toast("계정 저장은 실패했지만 이 기기에는 저장했어요");
    }).then(function () { $("r-save").disabled = $("r-save-fab").disabled = false; });
  }
  // 다른 번호의 보고서로 넘어갈 때(assets/reports.js): 고친 내용이 있으면 계정에도 저장해요.
  // 계정에 있던 내용을 아직 확인하지 못했거나 불러올지 묻는 중이면 덮어쓰지 않아요. (이 기기에는 이미 저장돼 있어요)
  var asLoaded = state(), checked = false;
  // discard = true: 보고서를 지우는 중이라 저장하지 않고 나가요.
  window.reportSave = function (discard) {
    return !discard && checked && $("r-cloud").hidden && state() !== asLoaded ? save() : Promise.resolve();
  };
  $("r-save").addEventListener("click", save);
  $("r-save-fab").addEventListener("click", save);
  document.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); save(); }
  });

  // 계정 저장: 공통 assets/auth.js의 window.scienceCloud(users/{uid}/saves/results)를 먼저 쓰고,
  // 없으면 window.siteAuth로 직접 Firestore(saves/{uid}/pages/results)에 저장해요.
  function offer(v) {
    if (!v || !v.at || v.at <= store.get("results:savedAt", 0) || store.get("results:skipAt", 0) === v.at) { $("r-cloud").hidden = true; return; }
    $("r-cloud-msg").textContent = "내 계정에 " + when(v.at) + "에 임시저장한 내용이 있어요. 불러올까요?";
    $("r-cloud").hidden = false;
    $("r-cloud-load").onclick = function () {
      store.set("results:savedAt", v.at); store.set("results:savedWhere", "cloud"); restore(v.data);
    };
    $("r-cloud-skip").onclick = function () { store.set("results:skipAt", v.at); $("r-cloud").hidden = true; };
  }
  function ready(c) {
    cloud = c; showSaved();
    if (c && duo) Promise.all([c.load(), duo.load()]).then(function (v) { duo.offer(v[0], v[1], restore); checked = true; }).catch(function (e) { console.warn(e); });
    else if (c) c.load().then(function (v) { offer(v); checked = true; }).catch(function (e) { console.warn(e); });
    else $("r-cloud").hidden = true;
  }
  function viaScienceCloud() {
    var sc = window.scienceCloud;
    if (!sc || !sc.user) return false;
    ready(sc.user() ? { save: function (o) { return sc.save(window.reportKey("results"), o); }, load: function () { return sc.load(window.reportKey("results")); } } : null);
    return true;
  }
  function viaSiteAuth(a) {
    if (viaScienceCloud()) return;
    if (!a || !a.app || !a.user || window.REPORT_NO > 1) { // 이 예전 자리에는 No.1만 있어요
      ready(null); return; }
    import(SDK + "firebase-firestore.js").then(function (fs) {
      var ref = fs.doc(fs.getFirestore(a.app), "saves", a.user.uid, "pages", "results");
      ready({
        save: function (o) { return fs.setDoc(ref, o); },
        load: function () { return fs.getDoc(ref).then(function (s) { return s.exists() ? s.data() : null; }); }
      });
    }).catch(function (e) { console.warn(e); ready(null); });
  }
  function hook() {
    if (viaScienceCloud()) return;
    if (window.siteAuth && window.siteAuth.ready) window.siteAuth.ready.then(viaSiteAuth, function () { ready(null); });
  }
  document.addEventListener("science:auth", hook);
  (function wait(n) {
    if (window.scienceCloud || (window.siteAuth && window.siteAuth.ready)) { hook(); return; }
    if (n > 0) setTimeout(function () { wait(n - 1); }, 300);
  })(30);
  showSaved();

  // ── 작성자: 로그인 정보(학년도·학번·이름)를 그대로 보여 줘요
  function showWho(p) {
    p = window.REVIEW_WHO || p; // 선생님이 볼 때는 보고서를 쓴 학생
    var el = $("r-who");
    if (!p || (!p.sid && !p.name)) { el.textContent = "🐣 로그인하면 학번과 이름이 나와요"; el.classList.add("none"); return; }
    el.textContent = [p.year ? p.year + "학년도" : "", p.sid, p.name].filter(Boolean).join(" ");
    el.classList.remove("none");
  }
  try { showWho(window.siteAuth && window.siteAuth.who ? window.siteAuth.who() : JSON.parse(localStorage.getItem("science:who") || "null")); } catch (e) { showWho(null); }
  document.addEventListener("science:auth", function (e) { showWho(e.detail); });
  (function waitWho(n) {
    if (window.siteAuth && window.siteAuth.ready) { window.siteAuth.ready.then(function (a) { showWho(a && a.profile); }); return; }
    if (n > 0) setTimeout(function () { waitWho(n - 1); }, 300);
  })(30);

  if (ver === "final") show("final"); // assets/common.js가 초안으로 채워 둔 칸을 최종안으로 바꿔요
  else { showTabs(); drawTable(); drawGraphs(); check(); }
})();
