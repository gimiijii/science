// 🗂️ 선생님이 정해 둔 탐구 주제 (assets/reports.js보다 먼저 불러요)
// Firestore settings/topics { list: [{ no: 3, title: "온도와 용해도", old: ["고치기 전 이름"], share: 같이 쓸 내용(assets/share.js) }] }. 선생님은 review/ 화면에서 적어요(review/topics.js).
// 주제마다 보고서 번호(No.)가 정해져 있고 늘 먼저예요. 아이들이 스스로 정한 주제는 나머지 빈 번호를 써요(아래 number).
// 보이는 번호와 저장 자리는 달라요. 저장 자리(주소의 ?no=, window.REPORT_NO, 제출 문서 id)는 한번 정하면 안 바뀌고,
// 보이는 번호만 바뀌어요. 그래서 번호가 바뀌어도 쓴 글·사진·제출본·피드백은 옮기지 않아요.
// window.scienceTopics = { list(), at(번호), of(주제 글), number(보고서 목록), label(), ready(목록을 받으면 끝나는 Promise) }, 목록이 바뀌면 "topics:change" 이벤트
(function () {
  if (window.GROUP_CODE) return; // 조별 탐구는 선생님이 조를 만들 때 주제를 정해요
  var list = [];
  function text(x) { return String(x == null ? "" : x).trim(); }
  function at(no) { return list.filter(function (t) { return t.no === no; })[0]; }
  // 선생님이 이름을 고친 주제는 예전 이름으로 적은 보고서도 같은 주제로 봐요
  function of(title, topics) { title = text(title); return title ? (topics || list).filter(function (t) { return t.title === title || (t.old || []).indexOf(title) >= 0; })[0] : undefined; }
  function use(a) {
    list = (Array.isArray(a) ? a : []).filter(function (t) { return t && t.no > 0 && text(t.title); }).sort(function (x, y) { return x.no - y.no; });
  }
  // 보고서마다 보이는 번호를 정해요: { 저장 자리: 보이는 번호 }. reports = [{ no(저장 자리), title, gone, num(전에 보이던 번호), kind("topic"|"own") }]
  // 선생님 화면(review/teacher.js)도 이 함수를 쓰고, 드라이브 앱스크립트(Code.gs의 number_)에도 같은 규칙이 있어요. 고치면 같이 고쳐요.
  function number(reports, topics) {
    topics = topics || list;
    var out = {}, used = {}, n = 1;
    var rs = reports.filter(function (r) { return !r.gone; }).sort(function (a, b) { return a.no - b.no; });
    function give(r, num) { out[r.no] = num; used[num] = true; }
    // 1) 선생님 주제로 쓰는 보고서는 정한 번호. 아무도 안 쓰는 주제의 번호도 비워 둬요.
    topics.forEach(function (t) {
      var a = rs.filter(function (r) { return of(r.title, topics) === t; });
      var r = a.filter(function (x) { return x.num === t.no; })[0] || a.filter(function (x) { return x.no === t.no; })[0] || a[0] ||
        rs.filter(function (x) { return x.no === t.no && !x.title && x.kind !== "own"; })[0]; // 아직 아무것도 안 쓴 보고서
      used[t.no] = true;
      if (r) give(r, t.no);
    });
    // 2) 나머지는 전에 보이던 번호를 그대로 쓰고, 선생님 번호와 겹치면 비어 있는 가장 작은 번호로 비켜나요.
    rs.forEach(function (r) { if (!out[r.no] && r.num && !used[r.num]) give(r, r.num); });
    rs.forEach(function (r) { if (!out[r.no] && !r.num && !used[r.no]) give(r, r.no); });
    rs.forEach(function (r) { if (out[r.no]) return; while (used[n]) n++; give(r, n); });
    return out;
  }
  function here() { return store.get("reports", []).filter(function (r) { return r.no === window.REPORT_NO; })[0] || {}; }
  function label() { return here().num || window.REPORT_NO; } // 지금 보고서의 보이는 번호 (assets/reports.js가 적어 둬요)
  use(store.get("topics", [])); // 지난번에 받은 목록을 먼저 쓰고, 새 목록을 받으면 바꿔요

  // 선생님이 정한 번호의 보고서는 주제 칸을 채워 두고 못 고치게 해요. 이미 다른 주제를 적은 보고서는 그대로 둬요.
  function fill() {
    var inp = document.querySelector("#design [name=topic]"); if (!inp) return;
    var no = document.querySelector("#design [name=no]");
    var before = inp.value + (no ? no.value : "");
    if (no) { no.value = label(); no.readOnly = true; }
    // 자유 주제를 적다가 우연히 선생님 주제와 같아졌을 때는 잠그지 않아요
    var t = at(label()), blank = !text(inp.value), mine = !!t && (blank || (of(inp.value) === t && (here().kind === "topic" || window.REPORT_NO === t.no)));
    if (mine) inp.value = t.title;
    inp.readOnly = mine;
    inp.title = mine ? "선생님이 정한 주제예요" : "";
    if (window.renderOverview && before !== inp.value + (no ? no.value : "")) window.renderOverview(); // 탐구 설계의 한눈에 보기도 새 번호와 주제로
  }
  document.addEventListener("topic:fill", fill); // 페이지가 칸을 다시 채웠을 때 (design/page.js, pro/page.js)

  var ready = new Promise(function (ok) {
    (function wait(n) {
      if (window.siteAuth && window.siteAuth.ready) ok(window.siteAuth.ready); else if (n) setTimeout(function () { wait(n - 1); }, 200);
    })(100);
  }).then(function (a) {
    return import("https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js").then(function (fs) {
      return fs.getDoc(fs.doc(fs.getFirestore(a.app), "settings", "topics"));
    });
  }).then(function (s) {
    var a = s.exists() ? s.data().list || [] : [];
    store.set("topics", a); use(a);
    document.dispatchEvent(new Event("topics:change")); // 번호부터 새로 정하고 주제 칸을 채워요
    fill();
  }).catch(function (e) { console.warn("탐구 주제 목록을 불러오지 못했어요", e); }); // 규칙을 게시하기 전이면 예전처럼 직접 적어요
  window.scienceTopics = { use: function (a) { store.set("topics", a); use(a); }, list: function () { return list; }, at: at, of: of, number: number, label: label, ready: ready };
})();
