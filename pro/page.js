// 🚀 탐구 고급: 설계와 결과 정리를 한 화면에서 순서 없이 써요. (results/page.js보다 먼저 불러요)
//
// 저장하는 자리는 탐구 설계·결과 정리와 똑같아요(같은 번호 = 같은 보고서). 그래서 제출, 선생님 화면, 번호별 보고서가 그대로 돼요.
//   설계: store "design:draft" / "design:final" → 최종안을 쓴 보고서는 최종안을, 아니면 초안을 열어요. 이 화면에 없는 칸은 건드리지 않아요.
//   결과: results/page.js와 csv.js를 그대로 같이 써요. 초안·최종안도 같은 방법으로 열어요 (store는 results/page.js가 지금 보는 쪽으로 이어 줘요).
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var f = $("design"), info = $("results"), stepsEl = $("p-steps");
  var LINKED = ["title", "date", "xname", "yname", "cv"];
  function text(x) { return String(x == null ? "" : x).trim(); }

  // 아주 예전 페이지에 적어 둔 설계가 있으면 초안으로 옮겨요 (design/page.js와 같아요)
  (function migrate() {
    var old = store.get("form:design", null);
    if (!old || old._v2 || store.get("design:draft", null)) return;
    store.set("design:draft", {
      name: old.name || "", date: old.date || "", question: old.question || "",
      ivTerm: old.iv || "", dvTerm: old.dv || "", cv1: old.cv || "",
      materials: old.materials || "", safetyEtc: old.safety || "", steps: toSteps(old.procedure)
    });
  })();

  // ---------- 설계 읽고 쓰기 ----------
  function toSteps(s) {
    return String(s || "").split(/\n/).map(function (x) { return x.replace(/^\s*\d+[.)]\s+/, "").trim(); }).filter(Boolean);
  }
  function hasContent(d) {
    return !!d && Object.keys(d).some(function (k) {
      if (k === "reps" || k === "no") return false;
      return Array.isArray(d[k]) ? d[k].some(text) : text(d[k]);
    });
  }
  function get(v) { return store.get("design:" + v, null) || {}; }
  // 결과 쪽이 따라가는 설계: 결과 정리의 "불러오기"처럼 최종안 먼저, 없으면 초안
  function main() { return hasContent(get("final")) ? "final" : "draft"; }
  var ver = main();

  function fill() {
    var d = get(ver);
    Array.prototype.forEach.call(f.elements, function (el) {
      if (!el.name) return;
      if (el.type === "checkbox") el.checked = (d.safe || []).indexOf(el.value) >= 0;
      else el.value = d[el.name] == null ? "" : d[el.name];
    });
    stepsEl.value = (d.steps || []).filter(text).join("\n");
    $("p-ver").hidden = !hasContent(get("final"));
    document.querySelectorAll("[data-ver]").forEach(function (b) { b.setAttribute("aria-selected", b.dataset.ver === ver ? "true" : "false"); });
    document.dispatchEvent(new Event("topic:fill")); // 선생님이 정한 주제면 assets/topics.js가 채워요
  }
  function write(v, d) {
    if (!text(d.no)) d.no = String(window.scienceTopics.label());
    if (!text(d.reps)) d.reps = String(store.get("trials", 3));
    store.set("design:" + v, d);
  }
  f.addEventListener("input", function (e) {
    var el = e.target, d = get(ver);
    if (el.form !== f) return; // 가설은 결과 쪽 칸이에요
    if (el === stepsEl) d.steps = toSteps(el.value);
    else if (el.type === "checkbox") d[el.name] = [].filter.call(f.elements, function (x) { return x.name === el.name && x.checked; }).map(function (x) { return x.value; });
    else if (el.name) d[el.name] = el.value;
    write(ver, d);
    link();
  });
  // 폼 상자 밖에 놓인 칸(가설)도 자기 폼에 저장되게 알려 줘요
  document.addEventListener("input", function (e) {
    var el = e.target;
    if (el.form && !el.form.contains(el)) el.form.dispatchEvent(new Event("input"));
  });
  document.querySelectorAll("[data-ver]").forEach(function (b) {
    b.addEventListener("click", function () { ver = b.dataset.ver; fill(); });
  });

  // ---------- 설계 → 결과: 같은 내용을 두 번 적지 않게 이어 줘요 ----------
  // 비어 있거나 설계에서 따라온 그대로인 칸만 바꿔요. 결과 정리에서 다르게 적은 칸은 그대로 두고 화면에 보여 줘요.
  function derive() {
    var d = get(main()), unit = text(d.ivUnit);
    function withUnit(t, u) { return text(d[t]) ? text(d[t]) + (text(d[u]) ? "(" + text(d[u]) + ")" : "") : ""; }
    return {
      title: text(d.question) || text(d.topic),
      date: /^\d{4}-\d{2}-\d{2}$/.test(text(d.date)) ? text(d.date) : "",
      xname: withUnit("ivTerm", "ivUnit"), yname: withUnit("dvTerm", "dvUnit"),
      cv: [1, 2, 3, 4, 5, 6].map(function (i) { return text(d["cv" + i]); }).filter(Boolean).join(", "),
      conds: text(d.iv2).split(/[,，、\/]/).map(function (p) { // results/page.js의 designConds와 같아요
        p = p.trim(); if (!p) return "";
        var m = p.match(/(-?\d+(?:\.\d+)?)\s*([^\d\s]*)$/);
        return m ? m[1] + ((m[2] || unit) ? " " + (m[2] || unit) : "") : p;
      }).filter(Boolean)
    };
  }
  var last = derive();
  function names(rows) { return rows.map(function (r) { return text(r[0]); }).filter(Boolean); }
  function measured(rows) { return rows.some(function (r) { return r.slice(1).some(text); }); }
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function link() {
    var now = derive(), changed = false;
    LINKED.forEach(function (k) {
      var el = info[k], v = el.value;
      if (v !== now[k] && (!v || v === last[k])) { el.value = now[k]; changed = true; }
    });
    if (changed) info.dispatchEvent(new Event("input"));
    // 표의 조건: 잰 숫자가 하나라도 있으면 줄이 어긋나지 않게 건드리지 않아요
    var rows = store.get("rows", []), n = names(rows);
    if (!measured(rows) && !same(n, now.conds) && (!n.length || same(n, last.conds))) {
      rows = now.conds.length ? now.conds.map(function (c) { return [c, "", "", "", "", ""]; }) : [1, 2, 3].map(function () { return ["", "", "", "", "", ""]; });
      store.set("rows", rows);
      table(rows, store.get("trials", 3));
    }
    last = now;
    showLinked();
  }
  function table(rows, trials) {
    window.resultsTable.sync({ rows: rows, trials: trials, gtype: store.get("gtype", "bar"), match: store.get("match", ""), graphs: store.get("graphs", []) });
  }
  function showLinked(keep) {
    var any = false;
    LINKED.forEach(function (k) {
      var row = info[k].closest(".linked");
      row.hidden = row !== keep && (!info[k].value || info[k].value === last[k]);
      if (!row.hidden) any = true;
    });
    info.hidden = !any;
  }
  info.addEventListener("change", function () { showLinked(); });
  // 제출 상자의 "이 칸 보기": 숨어 있는 칸이면 열어 줘요
  window.designReveal = function (el) { var row = el.closest(".linked"); if (row) showLinked(row); };

  // ---------- 임시저장: results/page.js가 결과를 저장·불러올 때 설계도 같이 해요 ----------
  function hasDesign() { return hasContent(get("draft")) || hasContent(get("final")); }
  function hasResults() { // 설계에서 저절로 따라온 내용은 빼고 봐요
    var rows = store.get("rows", []), r = store.get("form:results", {});
    return window.resultsVersions.has("final") || measured(rows) || (names(rows).length > 0 && !same(names(rows), last.conds)) ||
      Object.keys(r).some(function (k) { return text(r[k]) && r[k] !== last[k]; }) ||
      ["form:results-obs", "form:results-text"].some(function (k) { return hasContent(store.get(k, {})); }) ||
      !!(store.get("match", "") || store.get("photo", "") || store.get("csv", null) || store.get("graphs", []).length > 1);
  }
  function hhmm(ms) { return new Date(ms).toLocaleString("ko-KR", { month: "long", day: "numeric", hour: "numeric", minute: "2-digit" }); }
  window.withDesign = {
    state: function () { return JSON.stringify([get("draft"), get("final")]); },
    // 계정에 있는 글을 확인하기 전에는 계정에 덮어쓰지 않아요
    ask: function (cloud, checked) {
      if (!cloud) return true;
      if (!checked) { toast("이 기기에는 저장돼 있어요. 계정과 연결되면 다시 눌러 주세요"); return false; }
      if ($("r-cloud").hidden) return true;
      if (!confirm("내 계정에 더 나중에 저장한 글이 있어요.\n그 글을 지금 화면의 글로 바꿀까요?")) return false;
      $("r-cloud-skip").onclick();
      return true;
    },
    save: function () {
      if (!hasDesign()) return Promise.resolve();
      var d = { draft: get("draft"), final: get("final"), time: Date.now() };
      return window.scienceCloud.save(window.reportKey("design"), d).then(function () { store.set("design:savedAt", d.time); });
    },
    load: function () { var c = window.scienceCloud; return c && c.user() ? c.load(window.reportKey("design")) : Promise.resolve(null); },
    offer: function (r, d, restore) {
      var newR = r && r.at > store.get("results:savedAt", 0) && r.at !== store.get("results:skipAt", 0);
      var newD = d && +d.time > store.get("design:savedAt", 0) && d.time !== store.get("design:skipAt", 0);
      $("r-cloud").hidden = true;
      function checked() { document.dispatchEvent(new Event("design:checked")); }
      if (!newR && !newD) { checked(); return; }
      function bring() {
        if (newD) { store.set("design:draft", d.draft || {}); store.set("design:final", d.final || {}); store.set("design:savedAt", d.time); }
        if (newR) { store.set("results:savedAt", r.at); store.set("results:savedWhere", "cloud"); }
        var ok = (!newD || store.get("design:savedAt", 0) === d.time) && (!newR || store.get("results:savedAt", 0) === r.at);
        if (!ok) return; // 저장 공간이 없으면 새로고침을 되풀이하지 않아요
        if (newR) restore(r.data); else location.reload();
      }
      // 이 기기에 쓴 글이 없으면 묻지 않고 바로 불러와요
      if (!(newD && hasDesign()) && !(newR && hasResults())) { bring(); return; }
      $("r-cloud-msg").textContent = "내 계정에 " + hhmm(Math.max(newR ? r.at : 0, newD ? d.time : 0)) + "에 저장한 글이 있어요. 불러오면 지금 화면의 글이 그 글로 바뀌어요.";
      $("r-cloud").hidden = false;
      $("r-cloud-load").onclick = bring;
      $("r-cloud-skip").onclick = function () {
        if (newR) store.set("results:skipAt", r.at);
        if (newD) store.set("design:skipAt", d.time);
        $("r-cloud").hidden = true;
        checked();
      };
    }
  };

  fill();
  // 선생님이 나눠 준 내용이 빈칸에 채워졌을 때 (assets/share.js)
  document.addEventListener("design:refill", function () { fill(); link(); });
  document.addEventListener("results:ver", link); // 결과의 초안·최종안을 바꿔 볼 때
  // results/page.js가 다 준비된 다음에 이어요
  document.addEventListener("DOMContentLoaded", function () {
    var reps = parseInt(get(main()).reps, 10), rows = store.get("rows", []);
    if (reps >= 1 && reps <= 5 && store.get("trials", null) == null) { // 측정 횟수를 아직 안 골랐으면 설계의 반복 횟수로
      store.set("trials", reps);
      table(rows.length ? rows : [["", "", "", "", "", ""], ["", "", "", "", "", ""], ["", "", "", "", "", ""]], reps);
    }
    $("r-trials").addEventListener("change", function () { var v = main(), d = get(v); d.reps = String(store.get("trials", 3)); write(v, d); });
    link();
  });
})();
