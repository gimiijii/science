// 🗂️ 선생님이 정해 둔 탐구 주제 (assets/reports.js보다 먼저 불러요)
// Firestore settings/topics { list: [{ no: 3, title: "온도와 용해도", old: ["고치기 전 이름"], share: 같이 쓸 내용(assets/share.js) }] }. 선생님은 review/ 화면에서 적어요(review/topics.js).
// 주제마다 보고서 번호가 정해져 있어요. 아이들이 스스로 정한 주제는 나머지 빈 번호를 써요(assets/reports.js의 create).
// window.scienceTopics = { list(), at(번호), of(주제 글), ready(목록을 받으면 끝나는 Promise) }, 목록이 바뀌면 "topics:change" 이벤트
(function () {
  if (window.GROUP_CODE) return; // 조별 탐구는 선생님이 조를 만들 때 주제를 정해요
  var list = [];
  function text(x) { return String(x == null ? "" : x).trim(); }
  function at(no) { return list.filter(function (t) { return t.no === no; })[0]; }
  // 선생님이 이름을 고친 주제는 예전 이름으로 적은 보고서도 같은 주제로 봐요
  function of(title) { title = text(title); return title ? list.filter(function (t) { return t.title === title || (t.old || []).indexOf(title) >= 0; })[0] : undefined; }
  function use(a) {
    list = (Array.isArray(a) ? a : []).filter(function (t) { return t && t.no > 0 && text(t.title); }).sort(function (x, y) { return x.no - y.no; });
  }
  use(store.get("topics", [])); // 지난번에 받은 목록을 먼저 쓰고, 새 목록을 받으면 바꿔요

  // 선생님이 정한 번호의 보고서는 주제 칸을 채워 두고 못 고치게 해요. 이미 다른 주제를 적은 보고서는 그대로 둬요.
  function fill() {
    var inp = document.querySelector("#design [name=topic]"); if (!inp) return;
    var t = at(window.REPORT_NO), mine = !!t && (!text(inp.value) || of(inp.value) === t);
    if (mine) inp.value = t.title;
    inp.readOnly = mine;
    inp.title = mine ? "선생님이 정한 주제예요" : "";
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
    store.set("topics", a); use(a); fill();
    document.dispatchEvent(new Event("topics:change"));
  }).catch(function (e) { console.warn("탐구 주제 목록을 불러오지 못했어요", e); }); // 규칙을 게시하기 전이면 예전처럼 직접 적어요
  window.scienceTopics = { use: function (a) { store.set("topics", a); use(a); }, list: function () { return list; }, at: at, of: of, ready: ready };
})();
