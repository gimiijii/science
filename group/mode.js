// 🤝 조 모드: 탐구 설계·결과 정리를 조 코드로 함께 쓰게 해 줘요. (page.js보다 먼저 불러요)
//
// - 그냥 열면: 혼자 쓰는 페이지 그대로예요. 위에 "조 코드로 함께 쓰기" 상자만 보여요.
// - "?g=공유코드"로 열면: store를 조 보고서(Firestore groups/{코드}.f)와 이어요.
//   혼자 쓴 글(이 기기의 myStore, 내 계정 임시저장)은 불러올 때 읽기만 하고 절대 바꾸지 않아요.
// - 페이지는 평소처럼 store.get/set만 쓰면 돼요. set은 바뀐 칸만 찾아 저장하고, 조원이 고친 칸은 화면에 넣어요.
(function () {
  if (window.REVIEW_VIEW) return; // 선생님이 제출본을 보는 화면(review/teacher.js)에서는 조 상자를 안 띄워요
  var S = window.groupSync, code = window.GROUP_CODE;
  var page = /\/design\//.test(location.pathname) ? "design" : "results";
  var here = document.currentScript.src;
  var css = document.createElement("link"); css.rel = "stylesheet"; css.href = new URL("mode.css?v=3", here).href; document.head.appendChild(css);
  var head = document.querySelector("main .page-head");
  function t(x) { return String(x == null ? "" : x).trim(); }

  // ---------- 혼자 쓰는 중: 코드 넣는 상자 ----------
  if (!code) {
    var join = document.createElement("details");
    join.className = "box gm-join no-print";
    join.innerHTML = '<summary>조 코드로 함께 쓰기</summary><form><input type="text" maxlength="9" aria-label="공유코드 6글자" placeholder="공유코드 6글자" autocomplete="off" autocapitalize="characters" spellcheck="false">' +
      '<button class="btn small" type="submit">조로 들어가기</button><a href="../group/index.html">내가 들어간 조 보기</a></form>' +
      '<p class="tip">혼자 쓴 글은 그대로 남아 있어요. 조에서 쓰는 글은 따로 저장돼요.</p><p class="gm-err" role="alert"></p>';
    head.insertAdjacentElement("afterend", join);
    join.querySelector("form").addEventListener("submit", function (e) {
      e.preventDefault();
      var btn = join.querySelector("button"), err = join.querySelector(".gm-err"); err.textContent = ""; btn.disabled = true;
      S.join(join.querySelector("input").value).then(function (c) { location.href = location.pathname + "?g=" + c; }, function (x) { err.textContent = x.message; btn.disabled = false; });
    });
    return;
  }

  // ---------- 조 모드 ----------
  var room = null, mem = window.store, main = document.querySelector("main");
  var FORMS = {
    "form:results": { date: "date", title: "question", hypothesis: "r_hypothesis", xname: "iv", yname: "dv", cv: "cv" },
    "form:results-obs": { observe: "observe", odd: "r_odd", caption: "r_caption" },
    "form:results-text": { found: "found", conclusion: "conclusion", improve: "improve", next: "r_next", feeling: "r_feeling" }
  };
  var ONE_LINE = { title: 1, xname: 1, yname: 1, cv: 1 };
  var SHARED = { topic: 1, date: 1, question: 1, materials: 1 }; // 탐구 설계와 조 보고서가 같은 이름으로 쓰는 칸
  var NAMES = ["no", "date", "topic", "qThing", "qDir", "qRes", "qResult", "question", "ivTerm", "ivTool", "ivUnit", "iv1", "iv2", "iv3", "dvTerm", "dvTool", "dvUnit", "dvHow", "cv1", "cv2", "cv3", "cv4", "cv5", "cv6", "materials", "reps", "safetyEtc"];
  var SAFE = ["s1", "s2", "s3", "s4", "s5", "s6"];
  // 조 보고서에는 한 칸, 탐구 설계에는 여러 칸인 것: { 보고서 칸: 설계 칸들 }
  var GROUPS = { iv: ["ivTerm", "ivUnit"], dv: ["dvTerm", "dvUnit"], cv: ["cv1", "cv2", "cv3", "cv4", "cv5", "cv6"] };
  function v(k) { return (room && room.val[k]) || ""; }
  function put(k, x) { if (v(k) !== x) S.edit(k, x); }
  function stepLines(x) { return String(x || "").split("\n").map(function (s) { return s.replace(/^\s*\d+[.)]\s+/, ""); }); }
  function noBlank(a) { return a.filter(function (s) { return s.trim(); }); } // 빈 줄은 저장하지 않아요
  function toReport(k, o) { // 설계 칸들 → 보고서 한 칸
    if (k === "cv") return GROUPS.cv.map(function (n) { return t(o[n]); }).filter(Boolean).join(", ");
    var a = t(o[GROUPS[k][0]]), u = t(o[GROUPS[k][1]]); return a + (a && u ? "(" + u + ")" : "");
  }
  function fromReport(k) { // 보고서에 먼저 쓴 조는 설계에도 나눠서 보여 줘요
    if (k === "cv") {
      var a = v("cv").split(/[,，\n]/).map(t).filter(Boolean);
      return a.length > 6 ? a.slice(0, 5).concat(a.slice(5).join(", ")) : a;
    }
    var m = v(k).match(/^(.*?)\s*\(([^()]*)\)\s*$/); return m ? [m[1], m[2]] : [v(k)];
  }
  function design() {
    var o = { safe: SAFE.filter(function (s) { return v("d_safe_" + s) === "1"; }), steps: noBlank(stepLines(v("steps"))) };
    NAMES.forEach(function (n) { o[n] = v(SHARED[n] ? n : "d_" + n); });
    Object.keys(GROUPS).forEach(function (k) {
      if (GROUPS[k].some(function (n) { return room && room.val["d_" + n] !== undefined; })) return;
      fromReport(k).forEach(function (x, i) { o[GROUPS[k][i]] = x; });
    });
    o.reps = o.reps || "3";
    return o;
  }
  function setDesign(o) {
    var was = design();
    NAMES.forEach(function (n) {
      if (o[n] == null || String(o[n]) === was[n]) return;
      Object.keys(GROUPS).forEach(function (k) { // 나눠 보여 주던 칸을 처음 고치면 나머지 칸도 같이 저장
        if (GROUPS[k].indexOf(n) >= 0) GROUPS[k].forEach(function (m) { if (room.val["d_" + m] === undefined) S.edit("d_" + m, was[m]); });
      });
      put(SHARED[n] ? n : "d_" + n, String(o[n]));
    });
    SAFE.forEach(function (s) {
      var on = (o.safe || []).indexOf(s) >= 0; if (on !== (was.safe.indexOf(s) >= 0)) put("d_safe_" + s, on ? "1" : "");
    });
    var steps = noBlank(stepLines((o.steps || []).join("\n")));
    if (steps.join("\n") !== was.steps.join("\n")) put("steps", steps.join("\n"));
    // 보고서의 조작·종속·통제 변인 칸은, 비어 있거나 설계에서 온 글일 때만 따라 바꿔요 (직접 쓴 글은 그대로)
    Object.keys(GROUPS).forEach(function (k) {
      var a = toReport(k, was), b = toReport(k, Object.assign({}, was, o));
      if (a !== b && (!v(k).trim() || v(k) === a)) put(k, b);
    });
  }
  function form(key) {
    var o = {}; Object.keys(FORMS[key]).forEach(function (n) { var x = v(FORMS[key][n]); o[n] = ONE_LINE[n] ? x.replace(/\n/g, " ") : x; }); return o;
  }
  function table() {
    var a = []; if (!room) return [["", "", "", "", "", ""]];
    for (var i = 0, n = S.rowsOf(room.val); i < n; i++) { a.push([]); for (var j = 0; j <= 5; j++) a[i].push(v("c" + i + "_" + j)); }
    return a;
  }
  // 그래프(results/graph.js): 하나가 한 칸(g0~g4). g0은 1번 그래프의 제목만이에요
  function graphs() {
    var a = [{ t: window.scienceGraph.unpack(v("g0")).t }];
    for (var i = 1; i < 5; i++) if (v("g" + i)) a.push(window.scienceGraph.unpack(v("g" + i)));
    return a;
  }
  function setGraphs(a) { for (var i = 0; i < 5; i++) put("g" + i, window.scienceGraph.pack(a[i], i)); }
  function setTable(list) {
    if (list.length > S.MAX_ROWS) { toast("조 표는 " + S.MAX_ROWS + "줄까지 쓸 수 있어요"); list = list.slice(0, S.MAX_ROWS); }
    var old = table();
    for (var i = 0; i < Math.max(old.length, list.length); i++) for (var j = 0; j <= 5; j++) put("c" + i + "_" + j, String((list[i] || [])[j] || ""));
    if (list.length !== old.length) put("rows", String(list.length));
  }
  window.store = {
    get: function (k, d) {
      if (/^records:/.test(k)) return window.myStore.get(k, d); // 불편함 기록소의 "나도!" 표시
      if (!room) return mem.get(k, d);
      if (k === "design:draft") return design();
      if (FORMS[k]) return form(k);
      if (k === "rows") return table();
      if (k === "trials") return S.trialsOf(room.val);
      if (k === "gtype") return v("gtype") || "bar";
      if (k === "graphs") return graphs();
      if (k === "match") return v("r_match");
      return mem.get(k, d);
    },
    set: function (k, x) {
      if (/^records:/.test(k)) return window.myStore.set(k, x);
      var mapped = k === "design:draft" || FORMS[k] || /^(rows|trials|gtype|match|graphs)$/.test(k);
      if (!mapped) return mem.set(k, x);
      if (!room || !S.canWrite(room)) return;
      if (k === "design:draft") setDesign(x);
      else if (FORMS[k]) { var was = form(k); Object.keys(FORMS[k]).forEach(function (n) { if (x[n] != null && String(x[n]) !== was[n]) put(FORMS[k][n], String(x[n])); }); }
      else if (k === "rows") setTable(x);
      else if (k === "graphs") setGraphs(x);
      else if (k === "trials") { if (+x !== S.trialsOf(room.val)) put("trials", String(x)); }
      else if (k === "gtype") { if (x !== (v("gtype") || "bar")) put("gtype", x); }
      else put("r_match", String(x || ""));
    }
  };
  // 내 계정 임시저장(scienceCloud)은 조 모드에서 꺼요. auth.js가 나중에 넣는 값은 불러오기(읽기)에만 써요.
  var myCloud = null, off = { user: function () { return null; }, save: function () { return Promise.reject(new Error("조 모드")); }, load: function () { return Promise.resolve(null); }, onChange: function () {} };
  Object.defineProperty(window, "scienceCloud", { get: function () { return off; }, set: function (c) { myCloud = c; } });

  // ---------- 화면 ----------
  document.documentElement.classList.add("group-mode", "group-" + page);
  main.inert = true;
  S.menu(code);
  document.querySelectorAll('main a[href*="/design/index.html"], main a[href*="/results/index.html"]').forEach(function (a) { a.href = a.href.split("?")[0] + "?g=" + code; });
  // 혼자 쓴 보고서의 보이는 번호 (assets/reports.js가 num에 적어 둬요)
  var solo = window.myStore.get("reports", []).filter(function (r) { return r.no === window.REPORT_NO; })[0], soloNo = (solo && solo.num) || window.REPORT_NO;
  var bar = document.createElement("section");
  bar.className = "box gm-bar";
  bar.innerHTML = '<div class="gm-top"><h2 id="gm-title">우리 조를 여는 중이에요…</h2><span class="gm-save" id="gm-save" role="status"></span></div>' +
    '<ul class="gm-people" id="gm-people"></ul><div class="gm-links no-print"><button class="btn small" type="button" data-gsave>임시저장</button><a class="btn ghost small" href="../group/index.html?g=' + code + '">조 보고서 보기</a>' +
    '<button class="btn ghost small" type="button" id="gm-import">혼자 쓴 ' + (page === "design" ? "설계" : "결과") + " No." + soloNo + ' 불러오기</button>' +
    '<a class="btn ghost small" href="' + location.pathname + '">혼자 쓰기로 돌아가기</a></div>' +
    (page === "results" ? '<p class="tip no-print">사진과 CSV 파일은 조원에게 보이지 않아요. CSV는 "② 결과 표로 옮기기"나 "위 그래프 칸에 넣기"를 누르면 함께 볼 수 있어요.</p>' : "");
  head.insertAdjacentElement("afterend", bar);
  function $(id) { return document.getElementById(id); }
  function say(x, bad) { $("gm-save").textContent = x; $("gm-save").classList.toggle("bad", !!bad); }

  var formsOf = function () { return page === "design" ? { design: "design:draft" } : { results: "form:results", "results-text": "form:results-text" }; };
  function eachField(cb) {
    if (page === "design") { var f = $("design"); [].forEach.call(f.elements, function (el) { if (el.name) cb(el, "design:draft"); }); return; }
    document.querySelectorAll("form[data-autosave]").forEach(function (f) {
      var k = "form:" + f.dataset.autosave;
      [].forEach.call(f.elements, function (el) { if (el.name && FORMS[k] && FORMS[k][el.name]) cb(el, k); });
    });
  }
  function keyOf(el) { // 지금 쓰는 칸 → 조 보고서의 칸 이름
    if (!el || !el.closest || el.readOnly || el.disabled) return "";
    if (el.dataset.r != null && el.dataset.c != null) return "c" + el.dataset.r + "_" + el.dataset.c;
    if (el.closest("#proc")) return "steps";
    if (el.dataset.gr) return "g" + el.closest(".g-card").dataset.g;
    if (el.closest("#g-edit")) return "g" + document.querySelector("#g-grid .g-card.on").dataset.g;
    var f = el.closest("form"); if (!el.name || !f) return "";
    if (page === "design") return f.id !== "design" ? "" : SHARED[el.name] ? el.name : NAMES.indexOf(el.name) >= 0 ? "d_" + el.name : "";
    var m = FORMS["form:" + f.dataset.autosave]; return (m && m[el.name]) || "";
  }
  function paintSteps(list) {
    var ol = $("proc"), els = [].slice.call(ol.querySelectorAll("textarea"));
    var now = els.map(function (e) { return e.value; });
    if (noBlank(stepLines(now.join("\n"))).join("\n") === list.join("\n")) return;
    // 쓰고 있던 줄이 다른 번호로 밀렸으면 커서도 따라가요
    var at = els.indexOf(document.activeElement), to = -1, caret = at >= 0 ? els[at].selectionStart : 0;
    if (at >= 0) list.forEach(function (x, i) { if (x === now[at] && x && (to < 0 || Math.abs(i - at) < Math.abs(to - at))) to = i; });
    if (at >= 0 && !now[at].trim()) to = Math.max(at, list.length); // 빈 줄에 막 쓰려던 참이면 빈 줄에 그대로 있게
    while (els.length < Math.max(list.length, to + 1)) {
      var li = document.createElement("li");
      li.innerHTML = '<textarea rows="2" aria-label="실험 과정"></textarea><button type="button" class="x" aria-label="이 줄 지우기">✖</button>';
      ol.appendChild(li); els.push(li.firstChild);
    }
    els.forEach(function (e, i) { S.put(e, list[i] || ""); });
    if (to >= 0 && to !== at) { els[to].focus({ preventScroll: true }); els[to].setSelectionRange(caret, caret); }
  }
  function paint() {
    var o = {};
    eachField(function (el, k) {
      var d = o[k] || (o[k] = window.store.get(k));
      if (el.type === "checkbox") el.checked = d.safe.indexOf(el.value) >= 0;
      else if (el.type === "radio") el.checked = el.value === d[el.name];
      else if (el.tagName === "SELECT") { if (el.value !== d[el.name]) el.value = d[el.name]; }
      else S.put(el, d[el.name] || "");
    });
    if (page === "design") paintSteps(o["design:draft"].steps);
    else window.resultsTable.sync({ rows: table(), trials: S.trialsOf(room.val), gtype: v("gtype") || "bar", match: v("r_match"), graphs: graphs() });
    // 페이지가 자기 요약(카드, 점검, 그래프)을 다시 그리게 해요
    Object.keys(formsOf()).forEach(function (id) { $(id).dispatchEvent(new Event("input")); });
    lock();
  }
  var EDITORS = "[data-save], [data-gsave], #r-save, #r-save-fab, #q-make, #mat-fill, #proc-add, #to-results, #cv-pick button, #proc .x, #r-import, #r-add, #r-body .del-row, .frame, #csv-move, #csv-board";
  function lock() {
    var no = !S.canWrite(room);
    document.querySelectorAll("#design input, #design textarea, #design select, form[data-autosave] input, form[data-autosave] textarea, #r-body input, #r-trials input").forEach(function (el) {
      if (/^(text|date|textarea)$/.test(el.type)) el.readOnly = no; else el.disabled = no;
    });
    document.querySelectorAll(EDITORS).forEach(function (b) { b.disabled = no; });
    if (page === "results") window.resultsTable.lock(no);
    $("gm-import").hidden = no;
    if (no) say(S.admin ? "선생님은 읽기만 할 수 있어요." : "선생님이 쓰기를 닫았어요. 읽기만 할 수 있어요.");
  }

  var WHERE = { topic: "탐구 주제", date: "날짜", roles: "역할 나누기", question: "탐구 질문", iv: "조작 변인", dv: "종속 변인", cv: "통제 변인", materials: "준비물", steps: "실험 과정", observe: "관찰한 것", found: "알게 된 것", conclusion: "결론", improve: "아쉬운 점", r_hypothesis: "가설", r_odd: "예상과 다른 일", r_next: "더 궁금한 것", r_feeling: "느낀 점", r_caption: "사진 설명" };
  function where(k) { return WHERE[k] || (/^c\d/.test(k) ? "결과 표" : /^g\d$/.test(k) ? "그래프" : /^d_iv/.test(k) ? "조작 변인" : /^d_dv/.test(k) ? "종속 변인" : /^d_cv/.test(k) ? "통제 변인" : /^d_q/.test(k) ? "질문 만들기" : /^me_/.test(k) ? "한 일과 느낀 점" : "탐구 설계"); }
  function people() {
    if (!room || !room.g) return;
    var g = room.g, at = {}, by = {};
    S.writing(room).forEach(function (w) { at[w.u] = w.k; by[w.k] = w.u; });
    $("gm-title").textContent = g.cls + " " + g.name + "가 함께 쓰는 중" + (g.task ? " · " + g.task : "");
    $("gm-people").innerHTML = S.people(g).map(function (p) {
      return '<li style="--c:' + S.color(g, p.uid) + '"><i></i>' + esc(p.name) + (p.uid === S.uid ? " (나)" : "") + (at[p.uid] ? " <small>✏️ " + where(at[p.uid]) + " 쓰는 중</small>" : "") + "</li>";
    }).join("");
    var mark = function (el, u) {
      el.classList.toggle("gm-on", !!u);
      if (u) { el.style.setProperty("--c", S.color(g, u)); el.title = S.name(g, u) + " 쓰는 중"; } else if (/ 쓰는 중$/.test(el.title)) el.title = "";
    };
    eachField(function (el) { mark(el, by[keyOf(el)]); });
    if (page === "design") mark($("proc"), by.steps);
    else document.querySelectorAll("#r-body input").forEach(function (el) { mark(el, by[keyOf(el)]); });
  }
  setInterval(people, 30000);
  document.addEventListener("focusin", S.sendHere); document.addEventListener("focusout", S.sendHere);

  // 임시저장 버튼과 Ctrl+S는 조 저장으로 (혼자 쓰는 저장 기능이 움직이지 않게 먼저 가로채요)
  function saveNow(e) { e.preventDefault(); e.stopImmediatePropagation(); S.saveNow(); }
  window.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("[data-save], [data-gsave], #r-save, #r-save-fab")) saveNow(e); }, true);
  window.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") return saveNow(e);
    // 실험 과정은 한 줄에 한 가지: 엔터를 치면 다음 줄로 가요
    if (e.key !== "Enter" || e.isComposing || !e.target.closest || !e.target.closest("#proc textarea")) return;
    e.preventDefault();
    var next = e.target.parentNode.nextElementSibling;
    if (next) next.querySelector("textarea").focus(); else $("proc-add").click();
  }, true);

  // ---------- 혼자 쓴 글 불러오기: 읽기만 하고, 조의 빈칸에만 넣어요 ----------
  function filled(o) { return !!o && Object.keys(o).some(function (k) { return k !== "reps" && (Array.isArray(o[k]) ? o[k].join("").trim() : typeof o[k] === "string" && o[k].trim()); }); }
  function mine() {
    var my = window.myStore, local;
    if (page === "design") {
      local = [my.get("design:final", null), my.get("design:draft", null)].filter(filled)[0];
      return local ? Promise.resolve(local) : cloud("design").then(function (c) { return c && [c.final, c.draft].filter(filled)[0]; });
    }
    // 결과도 최종안에 쓴 글이 있으면 최종안을, 아니면 초안을 가져와요 (저장 자리는 results/page.js)
    local = ["results:final:", ""].map(function (p) {
      var o = { rows: my.get(p + "rows", []), trials: my.get(p + "trials", 3), match: my.get(p + "match", ""), gtype: my.get(p + "gtype", ""), graphs: my.get(p + "graphs", []) };
      Object.keys(FORMS).forEach(function (k) { o[k] = my.get(p + k, {}); });
      return o;
    }).filter(wrote)[0];
    if (local) return Promise.resolve(local);
    return cloud("results").then(function (c) {
      if (!c || !c.data) return null;
      return [c.data.final, c.data].filter(Boolean).map(fromCloud).filter(wrote)[0] || fromCloud(c.data);
    });
  }
  function wrote(o) { return Object.keys(FORMS).some(function (k) { return filled(o[k]); }) || used(o.rows) || o.graphs.length > 1; }
  function fromCloud(d) {
    return { rows: (d.rows || []).map(function (r) { return r && r.v ? r.v : r; }), trials: d.trials || 3, match: d.match || "", gtype: d.gtype || "", graphs: JSON.parse(d.graphs || "[]"), "form:results": d.form_results || {}, "form:results-obs": d.form_results_obs || {}, "form:results-text": d.form_results_text || {} };
  }
  function cloud(k) { return myCloud ? myCloud.load(window.reportKey(k)) : Promise.resolve(null); }
  function used(rows) { return (rows || []).some(function (r) { return r.join("").trim(); }); }
  function blanks(now, from) { // now의 빈칸만 from으로 채운 새 묶음
    var o = Object.assign({}, now), n = 0;
    Object.keys(now).forEach(function (k) { if (typeof now[k] === "string" && k !== "reps" && !now[k].trim() && t(from[k])) { o[k] = String(from[k]); n++; } });
    return { o: o, n: n };
  }
  $("gm-import").addEventListener("click", function () {
    var btn = this; btn.disabled = true;
    mine().then(function (d) {
      if (!d) { toast("혼자 쓴 글이 아직 없어요"); return; }
      var n = 0;
      if (page === "design") {
        var b = blanks(design(), d); n = b.n;
        if (!b.o.steps.length && noBlank(d.steps || []).length) { b.o.steps = d.steps.map(function (s) { return t(s).replace(/\s*\n\s*/g, " "); }); n++; }
        if (!b.o.safe.length && (d.safe || []).length) { b.o.safe = d.safe; n++; }
        if (n && d.reps && !v("d_reps")) b.o.reps = String(d.reps);
        setDesign(b.o);
      } else {
        Object.keys(FORMS).forEach(function (k) { var x = blanks(form(k), d[k] || {}); if (x.n) { window.store.set(k, x.o); n += x.n; } });
        if (!used(table()) && used(d.rows)) { setTable(d.rows); window.store.set("trials", d.trials); n++; }
        if (graphs().length < 2 && d.graphs.length > 1) { setGraphs(d.graphs); if (!v("gtype") && d.gtype) put("gtype", d.gtype); n++; }
        if (!v("r_match") && d.match) { put("r_match", d.match); n++; }
      }
      paint(); S.flush();
      toast(n ? "조의 빈칸에 넣었어요. 혼자 쓴 글도 그대로 있어요 🐥" : "조에 빈칸이 없어서 넣지 않았어요");
    }).catch(function (e) { console.warn(e); toast("불러오지 못했어요. 다시 눌러 주세요."); }).then(function () { btn.disabled = false; });
  });

  // 인쇄할 때 혼자 이름과 "초안" 대신 조 이름이 나오게 해요 (page.js가 먼저 그린 뒤에 바꿔요)
  window.addEventListener("load", function () {
    window.addEventListener("beforeprint", function () {
      if (!room || !room.g) return;
      var who = room.g.cls + " " + room.g.name + " · " + S.people(room.g).map(function (p) { return p.name; }).join(", ");
      document.querySelectorAll("#print-title, .ov-title").forEach(function (el) { el.textContent = "탐구 설계하기 · " + who; });
    });
  });

  // ---------- 시작 ----------
  function out() { location.replace("../group/index.html?g=" + code); } // 조원이 아니거나 없어진 조: 들어가기 화면으로
  S.init().then(function () {
    S.open(code, {
      data: function (r, first) {
        room = r;
        if (first) { main.inert = false; say("저절로 저장되지만, 다 쓰면 임시저장도 눌러 주세요."); }
        paint(); people();
      },
      save: say,
      focusKey: function () { return keyOf(document.activeElement); },
      gone: out, fail: out
    });
  }).catch(function (e) { console.warn(e); $("gm-title").textContent = "조를 열지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요."; });
})();
