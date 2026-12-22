// 📚 내 탐구 보고서 번호 고르기 (탐구 설계·결과 정리에서 common.js 다음, page.js보다 먼저 불러요)
// 같은 번호의 탐구 설계와 결과 정리가 한 보고서예요. 번호마다 저장 자리가 다른 것은 common.js의 store가 맡아요.
// 번호 목록: 이 기기 store "reports" + 내 계정 users/{uid}/saves/reports = { list: [{ no, title, at }] }
// 학생용 지우기는 없어요. 새 번호는 계정에 남은 내용이 없는 번호로만 만들어서, 쓴 글을 덮어쓰지 않아요.
(function () {
  if (window.GROUP_CODE) return; // 조 모드에서는 조 보고서 하나만 써요
  var NO = window.REPORT_NO, MAX = window.REPORT_MAX;
  var list = store.get("reports", []);

  function text(x) { return String(x == null ? "" : x).trim(); }
  function find(no) { return list.filter(function (r) { return r.no === no; })[0]; }
  function add(r) {
    var old = find(r.no);
    if (!old) list.push({ no: r.no, title: r.title || "", at: r.at || 0 });
    else if ((r.at || 0) > old.at || !old.title) { old.title = r.title || old.title; old.at = Math.max(r.at || 0, old.at); }
    list.sort(function (a, b) { return a.no - b.no; });
  }
  // 이 기기에 적힌 제목으로 목록을 고쳐요. 다른 기기에서 더 나중에 저장한 제목은 그대로 둬요.
  function readTitles() {
    list.forEach(function (r) {
      var s = store.of(r.no), f = s.get("design:final", null) || {}, d = s.get("design:draft", null) || {}, e = s.get("form:results", null) || {};
      var title = [f.topic, d.topic, f.question, d.question, e.title].map(text).filter(Boolean)[0];
      var at = Math.max(s.get("design:savedAt", 0), s.get("results:savedAt", 0));
      if (title && title !== r.title && (at >= r.at || !r.title)) { r.title = title.slice(0, 60); r.at = at; }
    });
  }
  add({ no: 1 }); add({ no: NO });

  var bar = document.createElement("section");
  bar.className = "box rp-bar no-print"; bar.id = "rp-bar";
  bar.innerHTML = '<h2>📚 내 탐구 보고서</h2><div class="rp-list" id="rp-list"></div>' +
    '<button class="btn ghost small" type="button" id="rp-new">＋ 새 보고서</button>' +
    '<p class="ex">번호를 누르면 그 보고서를 이어서 써요. 같은 번호의 탐구 설계와 결과 정리는 한 보고서예요.</p>';
  document.querySelector("main .page-head").insertAdjacentElement("afterend", bar);
  // 결과 정리: 같은 번호의 탐구 설계를 불러온다는 것을 버튼에도 적어 줘요
  var imp = document.getElementById("r-import");
  if (imp) imp.textContent = "📝 탐구 설계 No." + NO + "에서 불러오기";
  function draw() {
    readTitles(); store.set("reports", list);
    document.getElementById("rp-list").innerHTML = list.map(function (r) {
      return '<a class="rp-item" href="?no=' + r.no + '" data-no="' + r.no + '"' + (r.no === NO ? ' aria-current="true"' : "") + "><b>No." + r.no + "</b><span>" + (esc(r.title) || "<i>아직 제목이 없어요</i>") + "</span></a>";
    }).join("");
    document.getElementById("rp-new").hidden = list.length >= MAX;
  }

  function wait(p, ms) { return Promise.race([p, new Promise(function (ok, no) { setTimeout(function () { no(new Error("시간 초과")); }, ms); })]); }
  var leaving = false;
  function go(no) {
    if (leaving) return; leaving = true;
    var done = function () { location.href = location.pathname + "?no=" + no; };
    wait(window.reportSave ? window.reportSave() : Promise.resolve(), 4000).then(done, function (e) { console.warn(e); done(); });
  }
  bar.addEventListener("click", function (e) {
    var a = e.target.closest("[data-no]");
    if (a) {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return; // 새 탭으로 열기
      e.preventDefault(); if (+a.dataset.no !== NO) go(+a.dataset.no);
    } else if (e.target.id === "rp-new") create();
  });

  // ---------- 내 계정과 맞추기 ----------
  function cloud() { var c = window.scienceCloud; return c && c.user() ? c : null; }
  // 쓰기 전에 늘 계정의 목록을 먼저 읽고 합쳐요. 다른 기기에서 만든 번호가 빠지지 않게요.
  function pull(c) {
    return c.load("reports").then(function (v) {
      var before = JSON.stringify((v && v.list) || []);
      ((v && v.list) || []).forEach(add); draw();
      return before;
    });
  }
  function sync() {
    var c = cloud(); if (!c) return;
    pull(c).then(function (before) {
      var only1 = list.length === 1 && !list[0].title;
      if (!only1 && JSON.stringify(list) !== before) return c.save("reports", { list: list });
    }).catch(function (e) { console.warn("보고서 목록 맞추기 실패", e); });
  }
  function create() {
    var c = cloud();
    if (!c) { toast("로그인이 끝나면 다시 눌러 주세요"); return; }
    if (!confirm("새 탐구 보고서를 만들까요?\n지금 쓰던 No." + NO + " 보고서는 그대로 남아 있어요.")) return;
    var btn = document.getElementById("rp-new"), no;
    btn.disabled = true;
    function free(n) { // 계정에 이미 쓴 글이 있는 번호면 목록에 되살리고 다음 번호로 가요
      if (n > MAX) throw new Error("full");
      return Promise.all([c.load(window.reportKey("design", n)), c.load(window.reportKey("results", n))]).then(function (d) {
        if (!d[0] && !d[1]) return n;
        add({ no: n }); return free(n + 1);
      });
    }
    wait(pull(c).then(function () { return free(list[list.length - 1].no + 1); }).then(function (n) {
      no = n;
      return c.save("reports", { list: list.concat({ no: n, title: "", at: 0 }) });
    }), 15000).then(function () { add({ no: no }); store.set("reports", list); go(no); }, function (e) {
      console.warn(e); draw(); btn.disabled = false;
      toast(e.message === "full" ? "보고서는 " + MAX + "개까지 만들 수 있어요" : "새 보고서를 만들지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요");
    });
  }
  window.siteAuth.ready.then(function () { setTimeout(sync, 0); }); // scienceCloud.user()는 ready 바로 다음에 채워져요
  document.addEventListener("report:saved", sync);
  var t;
  document.addEventListener("input", function () { clearTimeout(t); t = setTimeout(draw, 600); });
  draw();
  // 번호가 많으면 목록 안에서만 스크롤해요: 지금 쓰는 번호가 보이게 맞춰요
  var box = document.getElementById("rp-list"), cur = box.querySelector("[aria-current]");
  box.scrollTop = cur.offsetTop - box.offsetTop - box.clientHeight / 2 + cur.offsetHeight / 2;
})();
