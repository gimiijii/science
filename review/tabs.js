// 🧑‍🏫 선생님 화면의 큰 탭: 제출 보기 / 지정 주제 / 학생 관리. 주소 끝의 #topics, #students로 바로 열 수 있어요.
(function () {
  var NAMES = ["submissions", "topics", "students"];
  function show() {
    var now = location.hash.slice(1); if (NAMES.indexOf(now) < 0) now = NAMES[0];
    document.querySelectorAll("[data-tab]").forEach(function (b) { b.setAttribute("aria-selected", String(b.dataset.tab === now)); });
    document.querySelectorAll("[data-panel]").forEach(function (p) { p.hidden = p.dataset.panel !== now; });
  }
  document.querySelectorAll("[data-tab]").forEach(function (b) {
    b.addEventListener("click", function () { history.replaceState(null, "", location.pathname + location.search + "#" + b.dataset.tab); show(); });
  });
  window.addEventListener("hashchange", show);
  show();
})();
