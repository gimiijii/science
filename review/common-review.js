// 📮 제출·피드백 공통 (제출과 피드백 쓰레드 담당)
// 탐구 설계(design)와 결과 정리(results)에서 "선생님께 제출"한 내용을 어떻게 모으고 보여 줄지 정해요.
// 학생 화면(review/submit.js)과 선생님 화면(review/teacher.js)이 같이 써요.
//
// Firestore 문서: submissions/{uid}_{page} (No.1), submissions/{uid}_{page}_{번호} (No.2부터)
//   { uid, sid, name, year, page, json(제출본), prevJson(바로 전 제출본), count(제출 횟수),
//     status: "submitted" | "resubmitted" | "feedback", submittedAt,
//     feedback: { overall: "전체 피드백", fields: { 칸 이름: "칸별 피드백" } }, feedbackAt, seen(학생이 피드백 확인함) }
(function () {
  var SDK = "https://www.gstatic.com/firebasejs/13.4.0/";
  function t(x) { return String(x == null ? "" : x).trim(); }
  function lines(x) { return esc(t(x)).replace(/\n/g, "<br>"); }

  // 사진이 바뀌었는지 알 수 있는 짧은 표시 (길이 + 간단한 해시)
  function photoSig(p) {
    p = String(p || ""); if (!p) return "";
    var h = 0; for (var i = 0; i < p.length; i += 7) h = (h * 31 + p.charCodeAt(i)) | 0;
    return "p" + p.length + "-" + (h >>> 0).toString(36);
  }

  // ---------- 지금 이 기기에 적힌 내용 모으기 (store = 공통 저장 도우미) ----------
  var COLLECT = {
    design: function () {
      return { draft: store.get("design:draft", {}), final: store.get("design:final", {}) };
    },
    // 결과: 맨 바깥 = 마지막 글(최종안을 썼으면 최종안, 아니면 초안). 최종안이 있으면 ver: "final"과 draft(초안)가 더 들어가요.
    // 이렇게 해야 예전에 낸 제출과 드라이브 앱스크립트(Code.gs)가 그대로 돼요.
    results: function () {
      var V = window.resultsVersions, last = V.has("final") ? "final" : "draft";
      var fin = store.get("design:final", null) || {}, dra = store.get("design:draft", null) || {};
      var o = pack(last);
      if (last === "final") { o.ver = "final"; o.draft = pack("draft"); delete o.draft.topic; }
      return o;
      function pack(v) { return {
        topic: t(fin.topic) || t(dra.topic), // 같은 번호 탐구 설계의 주제: 드라이브에서 주제별로 모을 때 써요
        info: V.get(v, "form:results", {}),
        obs: V.get(v, "form:results-obs", {}),
        text: V.get(v, "form:results-text", {}),
        rows: V.get(v, "rows", []).map(function (r) { return { v: r }; }),
        trials: V.get(v, "trials", 3),
        match: V.get(v, "match", ""),
        gtype: V.get(v, "gtype", "bar"),
        graphs: V.get(v, "graphs", []), // 그래프 모양과 따로 적은 값 (results/graph.js)
        photo: photoSig(store.get("photo", "")) // 사진 자체는 submissionPhotos 문서에 따로 보내고, 여기엔 바뀌었는지 알 표시만 (초안과 최종안이 같은 사진을 써요)
      }; }
    }
  };

  // ---------- 칸 목록: key = 피드백 이름, show = 선생님이 보는 글, go = 학생 화면에서 그 칸 ----------
  var DESIGN = [
    { key: "topic", label: "날짜 · 주제", go: "#design [name=topic]", show: function (d) {
      return [t(d.date) && esc(t(d.date)), t(d.topic) && "<b>" + esc(t(d.topic)) + "</b>"].filter(Boolean).join(" · "); } },
    { key: "question", label: "1. 탐구 질문", go: "#design [name=question]", show: function (d) { return lines(d.question); } },
    { key: "iv", label: "2. 조작 변인", go: "#design [name=ivTerm]", show: function (d) {
      return row3("과학 용어", d.ivTerm, "도구", d.ivTool, "단위", d.ivUnit); } },
    { key: "iv1", label: "구체화1 (무엇을 어떻게?)", go: "#design [name=iv1]", show: function (d) { return lines(d.iv1); } },
    { key: "iv2", label: "구체화2 (숫자 정하기)", go: "#design [name=iv2]", show: function (d) { return lines(d.iv2); } },
    { key: "iv3", label: "구체화3 (어떻게 바꿀까?)", go: "#design [name=iv3]", show: function (d) { return lines(d.iv3); } },
    { key: "dv", label: "2. 종속 변인", go: "#design [name=dvTerm]", show: function (d) {
      return row3("무엇을", d.dvTerm, "도구", d.dvTool, "단위", d.dvUnit) + (t(d.dvHow) ? "<br><small>측정 방법:</small> " + lines(d.dvHow) : ""); } },
    { key: "cv", label: "3. 통제 변인", go: "#design [name=cv1]", show: function (d) {
      var a = [1, 2, 3, 4, 5, 6].map(function (i) { return t(d["cv" + i]); }).filter(Boolean);
      return a.length ? "<ol>" + a.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ol>" : ""; } },
    { key: "materials", label: "4. 준비물", go: "#design [name=materials]", show: function (d) { return lines(d.materials); } },
    { key: "steps", label: "4. 실험 과정", go: "#proc textarea", show: function (d) {
      var a = (d.steps || []).map(t).filter(Boolean);
      return (a.length ? "<ol>" + a.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ol>" : "") +
        (t(d.reps) ? "<small>조건마다 " + esc(t(d.reps)) + "회 반복</small>" : ""); } },
    { key: "safety", label: "안전 수칙", go: "#design [name=safetyEtc]", show: function (d) {
      var name = { s1: "보안경", s2: "장갑", s3: "불·뜨거운 것", s4: "전선 합선", s5: "약품 맛·냄새", s6: "정리하기" };
      var a = (d.safe || []).map(function (s) { return name[s] || s; });
      if (t(d.safetyEtc)) a.push(t(d.safetyEtc));
      return esc(a.join(", ")); } }
  ];
  function row3(a, av, b, bv, c, cv) {
    return [[a, av], [b, bv], [c, cv]].filter(function (p) { return t(p[1]); })
      .map(function (p) { return "<small>" + p[0] + ":</small> " + esc(t(p[1])); }).join(" · ");
  }
  function num(v) { return parseFloat(String(v).replace(",", ".")); }
  function tableHtml(d) {
    var n = +d.trials || 3, rows = (d.rows || []).map(function (r) { return r && r.v ? r.v : r || []; })
      .filter(function (r) { return r.some(function (x) { return t(x); }); });
    if (!rows.length) return "";
    var h = '<table class="data rv-table"><thead><tr><th>' + esc(t((d.info || {}).xname) || "조건") + "</th>";
    for (var i = 1; i <= n; i++) h += "<th>" + i + "회</th>";
    h += "<th>평균</th></tr></thead><tbody>";
    rows.forEach(function (r) {
      var vals = r.slice(1, n + 1).map(num).filter(function (v) { return !isNaN(v); });
      var avg = vals.length ? Math.round(vals.reduce(function (a, b) { return a + b; }, 0) / vals.length * 100) / 100 : "-";
      h += "<tr><td>" + esc(r[0]) + "</td>";
      for (var j = 1; j <= n; j++) h += "<td>" + esc(r[j] == null ? "" : r[j]) + "</td>";
      h += "<td><b>" + avg + "</b></td></tr>";
    });
    return h + "</tbody></table>" + (t((d.info || {}).yname) ? "<small>잰 것: " + esc(t(d.info.yname)) + "</small>" : "");
  }
  // 그래프: 학생 화면과 같은 results/graph.js로 다시 그려요. 이 기능 전에 낸 제출에는 그래프 정보가 없어요
  function graphHtml(d) {
    var G = window.scienceGraph, i = d.info || {}, rows = (d.rows || []).map(function (r) { return r && r.v ? r.v : r || []; });
    if (!G || !d.gtype) return "";
    var all = G.list({ rows: rows, trials: d.trials, gtype: d.gtype, graphs: d.graphs, xn: i.xname, yn: i.yname }).filter(function (g) { return g.data.length; });
    return all.length ? '<div class="g-grid' + (all.length > 1 ? " many" : "") + '" style="--cols:' + Math.min(2, all.length) + '">' + G.cards(all, all.length > 1 ? 380 : 640, all.length > 1 ? 250 : 320) + "</div>" : "";
  }
  var RESULTS = [
    { key: "title", label: "① 탐구 질문 · 실험한 날", go: "#r-title", show: function (d) {
      var i = d.info || {}; return lines(i.title) + (t(i.date) ? " <small>(" + esc(t(i.date)) + ")</small>" : ""); } },
    { key: "hypothesis", label: "① 나의 가설", go: "#r-hypo", show: function (d) { return lines((d.info || {}).hypothesis); } },
    { key: "vars", label: "① 변인", go: "#r-x", show: function (d) {
      var i = d.info || {}; return row3("다르게 한 것", i.xname, "잰 것", i.yname, "같게 한 것", i.cv); } },
    { key: "table", label: "② 측정 결과 표", go: "#r-body input", show: tableHtml },
    { key: "graph", label: "③ 그래프", go: "#g-grid", show: graphHtml },
    { key: "observe", label: "④ 숫자로 잴 수 없는 것", go: "#r-obs", show: function (d) { return lines((d.obs || {}).observe); } },
    { key: "odd", label: "④ 예상과 다르게 일어난 일", go: "#r-odd", show: function (d) { return lines((d.obs || {}).odd); } },
    { key: "photo", label: "④ 실험 사진", go: "label.photo", show: function (d) {
      var cap = t((d.obs || {}).caption);
      // 선생님 화면이 .rv-photo 자리에 사진을 불러와 넣어요. 숨긴 표시는 지난 제출과 비교할 때만 써요.
      var h = d.photo ? '<div class="rv-photo">사진 불러오는 중…</div><i hidden>' + esc(d.photo) + "</i>" : "";
      if (cap) h += (d.photo ? "" : "<small>(사진 없음)</small><br>") + "<small>사진 설명:</small> " + esc(cap);
      return h; } },
    { key: "found", label: "⑤ 결과에서 알게 된 것", go: "#r-what", show: function (d) { return lines((d.text || {}).found); } },
    { key: "match", label: "⑤ 가설과 비교", go: "#m1", show: function (d) { return esc(t(d.match)); } },
    { key: "conclusion", label: "⑤ 결론", go: "#r-con", show: function (d) { return lines((d.text || {}).conclusion); } },
    { key: "improve", label: "⑤ 아쉬운 점", go: "#r-err", show: function (d) { return lines((d.text || {}).improve); } },
    { key: "next", label: "⑤ 더 궁금해진 것", go: "#r-next", show: function (d) { return lines((d.text || {}).next); } },
    { key: "feeling", label: "⑤ 느낀 점", go: "#r-feel", show: function (d) { return lines((d.text || {}).feeling); } }
  ];

  // 칸 목록을 [{fkey(피드백 이름), label, part(초안/최종안), html, go}] 로 펼쳐요
  function sections(page, data) {
    data = data || {};
    if (page === "results") data = data.ver === "final" ? { draft: data.draft, final: data } : { draft: data };
    var out = [];
    [["draft", "초안"], ["final", "최종안"]].forEach(function (v) {
      (page === "design" ? DESIGN : RESULTS).forEach(function (f) {
        out.push({ fkey: v[0] + "." + f.key, ver: v[0], part: v[1], label: f.label, html: f.show(data[v[0]] || {}), go: f.go });
      });
    });
    return out;
  }
  // 최종안에 쓴 글이 있는 제출인가요? (선생님 화면이 처음 여는 탭)
  function hasFinal(page, data) {
    return sections(page, data).some(function (s) { return s.ver === "final" && String(s.html).replace(/<[^>]*>/g, "").trim(); });
  }
  // 칸별 피드백. 결과에 초안·최종안이 생기기 전의 피드백("title")은 초안("draft.title")으로 봐요
  function notes(fb) {
    var o = {}, f = (fb && fb.fields) || {};
    Object.keys(f).forEach(function (k) { o[k.indexOf(".") < 0 ? "draft." + k : k] = f[k]; });
    return o;
  }
  function hasContent(page, data) {
    return sections(page, data).some(function (s) { return String(s.html).replace(/<[^>]*>/g, "").trim(); });
  }

  var STATUS = {
    none: ["rv-st-none", "아직 제출 전"],
    submitted: ["rv-st-sub", "제출함 · 선생님 확인 중"],
    resubmitted: ["rv-st-re", "다시 제출함 · 선생님 확인 중"],
    feedback: ["rv-st-back", "↩️ 되돌아왔어요 · 고쳐서 다시 내요"],
    approved: ["rv-st-ok", "✅ 통과! 잘했어요"]
  };
  var PAGE_NAME = { design: "탐구 설계", results: "탐구 결과 정리" };

  function when(ts) {
    var ms = ts && ts.toMillis ? ts.toMillis() : +ts || 0;
    if (!ms) return "";
    var d = new Date(ms), now = new Date();
    var tm = d.toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit" });
    return d.toDateString() === now.toDateString() ? "오늘 " + tm : (d.getMonth() + 1) + "월 " + d.getDate() + "일 " + tm;
  }

  // 로그인과 Firestore 준비: { fs, db, user, profile, admin }
  var readyP = null;
  function ready() {
    if (readyP) return readyP;
    readyP = new Promise(function (res) {
      (function wait(n) {
        if (window.siteAuth && window.siteAuth.ready) res(window.siteAuth.ready);
        else if (n > 0) setTimeout(function () { wait(n - 1); }, 200);
      })(100);
    }).then(function (a) {
      return import(SDK + "firebase-firestore.js").then(function (fs) {
        var db = fs.getFirestore(a.app);
        return fs.getDoc(fs.doc(db, "admins", a.user.uid)).then(function (s) { return s.exists(); }, function () { return false; })
          .then(function (admin) { return { fs: fs, db: db, user: a.user, profile: a.profile, admin: admin }; });
      });
    });
    return readyP;
  }

  // 두 제출본이 같은 내용인가요? 결과의 주제(설계에서 따라온 것)와 탐구 No.(저절로 바뀌는 것)는 빼고 봐요
  function same(page, a, b) {
    var noType = page === "results" && !(/"gtype":/.test(a) && /"gtype":/.test(b)); // 예전 제출본에는 그래프 모양이 없어요
    function strip(j) { try { var o = JSON.parse(j); if (page === "results") { delete o.topic; [o, o.draft].forEach(function (x) { if (x && !(x.graphs || []).some(function (g, i) { return i || g.t; })) delete x.graphs; }); if (noType) delete o.gtype; } [o.draft, o.final].forEach(function (d) { if (d) delete d.no; }); return JSON.stringify(o); } catch (e) { return j; } }
    return strip(a) === strip(b);
  }

  // ---------- 초안 → 통과 → 최종안 (사용자 요청 2026-12-23) ----------
  // 제출 문서의 stage: "draft"(초안을 내는 중, 없으면 이것) | "final"(초안이 통과돼 최종안을 내는 중)
  // 선생님이 초안을 통과시키면 draftApproved = true, 그때의 피드백은 draftFeedback에 남아 최종안 맨 위에 보여요.
  // 이 기능 전에 통과된 제출(stage 없음, status approved)도 초안이 통과된 것으로 봐요.
  function stageOf(sub) { return sub && sub.stage === "final" ? "final" : "draft"; }
  function draftDone(sub) { return !!(sub && (sub.draftApproved || sub.stage === "final" || (sub.status === "approved" && !sub.stage))); }
  function draftFeedback(sub) { return sub ? sub.draftFeedback || (!sub.stage && sub.status === "approved" ? sub.feedback : null) : null; }
  var STAGE_LABEL = {
    draft: { submitted: "초안 제출함", resubmitted: "초안 다시 제출함", feedback: "초안 되돌려 보냄", approved: "초안 통과 · 최종안 쓸 차례" },
    final: { submitted: "최종안 제출함", resubmitted: "최종안 다시 제출함", feedback: "최종안 되돌려 보냄", approved: "최종안 통과 🎉" }
  };
  function label(sub) { return sub ? (STAGE_LABEL[stageOf(sub)][sub.status] || "") : "아직 제출 전"; }

  // 선생님 화면: 제출본을 학생 화면(store)과 같은 모양으로 바꿔요. assets/common.js의 "?rvview=1"이 이것으로 페이지를 채워요.
  function viewStore(page, data, photo) {
    data = data || {};
    if (page === "design") return { "design:draft": data.draft || {}, "design:final": data.final || {}, "design:ver": hasFinal(page, data) ? "final" : "draft" };
    var o = { photo: photo || "" }, parts = data.ver === "final" ? [["draft", data.draft || {}], ["final", data]] : [["draft", data]];
    parts.forEach(function (p) {
      var pre = p[0] === "final" ? "results:final:" : "", d = p[1];
      o[pre + "form:results"] = d.info || {}; o[pre + "form:results-obs"] = d.obs || {}; o[pre + "form:results-text"] = d.text || {};
      o[pre + "rows"] = (d.rows || []).map(function (r) { return r && r.v ? r.v : r || []; });
      o[pre + "trials"] = d.trials || 3; o[pre + "match"] = d.match || ""; o[pre + "gtype"] = d.gtype || "bar"; o[pre + "graphs"] = d.graphs || [];
    });
    o["results:ver"] = data.ver === "final" ? "final" : "draft";
    return o;
  }

  window.scienceReview = {
    stageOf: stageOf, draftDone: draftDone, draftFeedback: draftFeedback, label: label, viewStore: viewStore,
    same: same,
    collect: function (page) { return COLLECT[page](); },
    sections: sections, hasContent: hasContent, hasFinal: hasFinal, notes: notes, STATUS: STATUS, PAGE_NAME: PAGE_NAME, when: when, ready: ready,
    photoSig: photoSig,
    docId: function (uid, page, no) { return uid + "_" + page + (no > 1 ? "_" + no : ""); },
    noOf: function (id) { var m = String(id).match(/_(\d+)$/); return m ? +m[1] : 1; }
  };
})();
