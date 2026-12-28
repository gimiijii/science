// 모든 페이지 공통: 왼쪽 메뉴, 저장 도우미, 알림. (전체 디자인 담당 쓰레드만 고쳐요)
(function () {
  var me = document.currentScript && document.currentScript.src;
  var base = me ? new URL("../", me).href : "./";   // 사이트 맨 위 주소 (…/science/)
  window.SITE_BASE = base;
  var pages = [
    ["index.html", "처음"],
    ["future/index.html", "내가 그리는 미래"],
    ["records/index.html", "불편함 기록소"],
    ["design/index.html", "탐구 설계"],
    ["results/index.html", "탐구 결과 정리"],
    ["pro/index.html", "탐구 고급"],
    ["group/index.html", "조별 탐구"],
    null,   // 얇은 구분선
    ["games/index.html", "과학 게임"]
  ];
  var here = location.href.split(/[?#]/)[0].replace(/index\.html$/, "");
  var brand = document.querySelector(".brand");
  if (brand) brand.href = base + "index.html";
  var nav = document.querySelector(".menu");
  // 선생님(관리자)에게만 맨 위에 보이는 메뉴. 선생님인지는 로그인한 뒤 Firestore admins로 확인하고, 다음부터 바로 보이게 이 기기에 적어 둬요.
  // 메뉴만 숨기는 게 아니라, 화면과 자료도 관리자 확인과 보안 규칙으로 막혀 있어요.
  var TEACHER = ["review/index.html", "관리"];
  function isTeacher() { var w = who(); return !!w && !!w.uid && localStorage.getItem("science:admin") === w.uid; }
  function drawMenu() {
    if (!nav) return;
    nav.innerHTML = (isTeacher() ? [TEACHER].concat(pages) : pages).map(function (p) {
      if (!p) return "<hr>";
      var url = base + p[0];
      var cur = here === url.replace(/index\.html$/, "");
      return '<a href="' + url + '"' + (cur ? ' aria-current="page"' : "") + ">" + p[1] + "</a>";
    }).join("");
  }
  drawMenu();
  if (nav) {
    // 좁은 화면: "☰ 메뉴"를 누르면 목록이 펼쳐져요 (넓은 화면에서는 단추가 숨어요)
    var topBar = document.querySelector(".top"), btn = document.createElement("button");
    btn.type = "button"; btn.className = "menu-btn"; btn.textContent = "☰ 메뉴";
    nav.id = "site-menu"; btn.setAttribute("aria-controls", "site-menu");
    var openMenu = function (on) { topBar.classList.toggle("menu-open", on); btn.setAttribute("aria-expanded", on); };
    openMenu(false);
    btn.onclick = function () { openMenu(!topBar.classList.contains("menu-open")); };
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && topBar.classList.contains("menu-open")) { openMenu(false); btn.focus(); } });
    document.addEventListener("click", function (e) { if (!topBar.contains(e.target)) openMenu(false); });
    nav.parentNode.insertBefore(btn, nav);
  }
  // ---------- 로그인 ----------
  // 로그인한 학생 정보는 "science:who"에 기억해요. 저장 공간도 학생마다 따로 써요.
  function who() { try { return JSON.parse(localStorage.getItem("science:who")); } catch (e) { return null; } }
  var me0 = who();
  var resolveAuth;
  window.siteAuth = {
    ready: new Promise(function (r) { resolveAuth = r; }),
    _resolve: function (a) { resolveAuth(a); drawUser(); },
    who: who,
    logout: function () { localStorage.removeItem("science:who"); location.reload(); },
    drawUser: drawUser
  };
  window.siteAuth.ready.then(function (a) {
    if (a.profile.year) return; // 학년도가 있으면 학생 계정이에요
    return import("https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js").then(function (fs) {
      return fs.getDoc(fs.doc(fs.getFirestore(a.app), "admins", a.user.uid));
    }).then(function (s) {
      if (s.exists()) localStorage.setItem("science:admin", a.user.uid); else localStorage.removeItem("science:admin");
      drawMenu();
    });
  }).catch(function (e) { console.warn("선생님 확인 실패", e); });
  function drawUser() {
    var top = document.querySelector(".top-inner"); if (!top) return;
    var chip = top.querySelector(".user-chip");
    var w = who();
    if (!w) { if (chip) chip.remove(); drawMenu(); return; }
    if (!chip) { chip = document.createElement("div"); chip.className = "user-chip"; top.appendChild(chip); }
    chip.innerHTML = '<span>' + (w.year ? esc(w.year) + ' · ' : '') + esc(w.sid) + ' ' + esc(w.name) + '</span><button type="button" class="btn ghost small">로그아웃</button>';
    chip.querySelector("button").onclick = function () { window.siteAuth.logout(); };
  }

  // 브라우저 저장: store.get("키", 기본값), store.set("키", 값).
  // 로그인한 학생마다 "science:학번:" 이 앞에 붙어서, 같은 기기를 써도 서로 섞이지 않아요.
  var prefix = "science:" + (me0 && me0.sid ? (me0.year ? me0.year + "_" : "") + me0.sid + ":" : "");
  // myStore = 혼자 쓰는 저장 공간. store = 페이지가 쓰는 저장 공간(보통은 myStore와 같아요).
  // 탐구 보고서 번호: 탐구 설계·결과 정리·탐구 고급은 "?no=번호"로 보고서를 골라 써요. (번호 고르는 상자는 assets/reports.js)
  // No.1은 처음부터 쓰던 키를 그대로 쓰고, No.2부터는 보고서 내용 키 앞에 "no2:"가 붙어요. 페이지는 평소처럼 store만 쓰면 돼요.
  var PER_REPORT = /^(design:|results:|form:(design|results)|(rows|trials|gtype|photo|match|csv|graphs)$)/;
  function storeOf(no) {
    function key(k) { return prefix + (no > 1 && PER_REPORT.test(k) ? "no" + no + ":" : "") + k; }
    return {
      get: function (k, d) { try { var v = localStorage.getItem(key(k)); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
      set: function (k, v) {
        try { localStorage.setItem(key(k), JSON.stringify(v)); }
        catch (e) { console.warn(e); if (window.toast) toast("이 기기의 저장 공간이 꽉 찼어요. 임시저장을 눌러 주세요"); }
      },
      of: storeOf,
      wipe: function () { // 이 번호의 보고서 내용만 이 기기에서 지워요 (다른 번호와 "나도!" 같은 기록은 그대로)
        var start = key("rows").slice(0, -4);
        Object.keys(localStorage).forEach(function (k) { if (k.indexOf(start) === 0 && PER_REPORT.test(k.slice(start.length))) localStorage.removeItem(k); });
      }
    };
  }
  var REPORT_MAX = 30; // Firestore 규칙(submissions)의 번호 범위와 같아야 해요
  function okNo(n) { n = +n; return n >= 1 && n <= REPORT_MAX && n % 1 === 0 ? n : 0; }
  var query = new URLSearchParams(location.search);
  var onReport = /\/(design|results|pro)\/(index\.html)?$/.test(location.pathname);
  var NO = (onReport && okNo(query.get("no"))) || okNo(storeOf(1).get("report:cur", 1)) || 1;
  window.REPORT_NO = NO; window.REPORT_MAX = REPORT_MAX;
  // 내 계정 임시저장(scienceCloud)의 키: "design", "design_2", …
  window.reportKey = function (k, no) { no = no || NO; return no > 1 ? k + "_" + no : k; };
  window.myStore = window.store = storeOf(NO);
  // 선생님 화면(review/teacher.js)이 학생이 낸 보고서를 학생 화면 그대로 보여 줄 때: "?rvview=1"로 iframe에서 열어요.
  // 저장 공간은 선생님이 넣어 둔 제출본(localStorage "science:rvview")을 담은 메모리만 쓰고, 이 기기·계정에는 아무것도 저장하지 않아요.
  if (onReport && query.get("rvview") && window.parent !== window) {
    window.REVIEW_VIEW = true;
    var snap = {}; try { var rv = JSON.parse(localStorage.getItem("science:rvview") || "{}"); snap = rv.store || {}; window.REVIEW_WHO = rv.who || {}; } catch (e) {} // REVIEW_WHO: 이 보고서를 쓴 학생
    var vmem = {};
    Object.keys(snap).forEach(function (k) { vmem[k] = JSON.stringify(snap[k]); });
    var vstore = {
      get: function (k, d) { return k in vmem ? JSON.parse(vmem[k]) : d; },
      set: function (k, v) { vmem[k] = JSON.stringify(v); },
      of: function () { return vstore; }, wipe: function () {}
    };
    window.myStore = window.store = vstore;
    // 계정 임시저장도 막아요 (auth.js가 나중에 넣는 scienceCloud는 무시)
    var noCloud = { user: function () { return null; }, save: function () { return Promise.resolve(); }, load: function () { return Promise.resolve(null); }, onChange: function () {} };
    try { Object.defineProperty(window, "scienceCloud", { get: function () { return noCloud; }, set: function () {}, configurable: true }); } catch (e) {}
    document.documentElement.classList.add("rv-view");
  }
  // 조 모드: 탐구 설계·결과 정리를 "?g=공유코드"로 열면 혼자 쓴 글은 읽지도 바꾸지도 않아요.
  // 여기서는 빈 임시 공간만 주고, group/mode.js가 조 보고서와 이어 줘요.
  var g = (query.get("g") || "").toUpperCase().replace(/[^0-9A-Z]/g, "");
  if (g.length === 6 && onReport && !window.REVIEW_VIEW && !/\/pro\//.test(location.pathname)) { // 탐구 고급은 혼자 쓰는 화면이에요
    window.GROUP_CODE = g;
    var mem = {};
    window.store = {
      get: function (k, d) { return k in mem ? JSON.parse(mem[k]) : d; },
      set: function (k, v) { mem[k] = JSON.stringify(v); }
    };
  }
  if (onReport && !window.GROUP_CODE && !window.REVIEW_VIEW) {
    store.set("report:cur", NO);
    // 새로고침하거나 설계와 결과 사이를 오가도 같은 번호가 열리게 주소에 적어 둬요
    query.set("no", NO); history.replaceState(null, "", location.pathname + "?" + query + location.hash);
    document.querySelectorAll('a[href*="design/index.html"], a[href*="results/index.html"], a[href*="pro/index.html"]').forEach(function (a) { a.href = a.href.split("?")[0] + "?no=" + NO; });
  }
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
  drawUser();
  if (!me0) document.documentElement.classList.add("need-login");
  var sc = document.createElement("script");
  sc.src = base + "assets/auth.js?v=9";
  document.head.appendChild(sc);
})();
