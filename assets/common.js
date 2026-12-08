// 모든 페이지 공통: 윗줄 메뉴, 저장 도우미, 알림. (전체 디자인 담당 쓰레드만 고쳐요)
(function () {
  var me = document.currentScript && document.currentScript.src;
  var base = me ? new URL("../", me).href : "./";   // 사이트 맨 위 주소 (…/science/)
  window.SITE_BASE = base;
  var pages = [
    ["index.html", "🏠 처음"],
    ["records/index.html", "😣 불편함 기록소"],
    ["design/index.html", "📝 탐구 설계"],
    ["results/index.html", "📊 탐구 결과 정리"],
    ["games/index.html", "🎮 과학 게임"]
  ];
  var here = location.href.split(/[?#]/)[0].replace(/index\.html$/, "");
  var brand = document.querySelector(".brand");
  if (brand) brand.href = base + "index.html";
  var nav = document.querySelector(".menu");
  if (nav) {
    nav.innerHTML = pages.map(function (p) {
      var url = base + p[0];
      var cur = here === url.replace(/index\.html$/, "");
      return '<a href="' + url + '"' + (cur ? ' aria-current="page"' : "") + ">" + p[1] + "</a>";
    }).join("");
  }
  // 브라우저 저장: store.get("키", 기본값), store.set("키", 값). 모든 키 앞에 "science:"가 붙어요.
  window.store = {
    get: function (k, d) { try { var v = localStorage.getItem("science:" + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem("science:" + k, JSON.stringify(v)); } catch (e) {} }
  };
  var t = document.createElement("div");
  t.className = "toast"; t.setAttribute("role", "status");
  document.body.appendChild(t);
  var timer;
  window.toast = function (msg) {
    t.textContent = msg; t.classList.add("on");
    clearTimeout(timer); timer = setTimeout(function () { t.classList.remove("on"); }, 1800);
  };
  window.esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; });
  };
  // 폼 자동 저장: <form data-autosave="키"> 안의 글 칸(name 있는 것)을 저장해요. 라디오·체크박스는 각 페이지에서 직접.
  function ok(el) { return el.name && !/^(radio|checkbox|button|submit|reset|file)$/.test(el.type); }
  document.querySelectorAll("form[data-autosave]").forEach(function (f) {
    var key = "form:" + f.dataset.autosave;
    var saved = store.get(key, {});
    Array.prototype.forEach.call(f.elements, function (el) { if (ok(el) && saved[el.name] != null) el.value = saved[el.name]; });
    f.addEventListener("input", function () {
      var o = {};
      Array.prototype.forEach.call(f.elements, function (el) { if (ok(el)) o[el.name] = el.value; });
      store.set(key, o);
    });
  });
})();
