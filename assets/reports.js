// 📚 내 탐구 보고서 번호 고르기 (탐구 설계·결과 정리에서 common.js 다음, page.js보다 먼저 불러요)
// 같은 번호의 탐구 설계와 결과 정리가 한 보고서예요. 번호마다 저장 자리가 다른 것은 common.js의 store가 맡아요.
// 번호 목록: 이 기기 store "reports" + 내 계정 users/{uid}/saves/reports = { list: [{ no, title, at, cut, gone, num, kind }] }
// no = 저장 자리(안 바뀜), num = 보이는 번호(선생님 지정 번호가 생기면 비켜나요, topics.js의 number), kind = "topic"(선생님 주제로 만듦) | "own"(자유 주제로 만듦)
// 지우기: 내용은 정말 지우고 목록에는 gone 표시만 남겨요. 모두 지우면 "＋ 새 보고서"만 보여요.
// 지운 번호는 새 보고서에 다시 써요. cut(마지막으로 지운 시각)이 이 기기 것보다 나중이면, 이 기기에 남은 그 번호의 글은
// 지우기 전 글이라 버려요. 그래서 옛 글이 새 보고서에 섞이거나 지운 번호가 되살아나지 않아요.
(function () {
  if (window.REVIEW_VIEW || window.GROUP_CODE) return; // 조 모드에서는 조 보고서 하나만 써요
  var NO = window.REPORT_NO, MAX = window.REPORT_MAX;
  var PAGES = ["design", "results"]; // 한 보고서에 들어가는 계정 저장·제출 종류
  var list = [];

  function text(x) { return String(x == null ? "" : x).trim(); }
  function find(no) { return list.filter(function (r) { return r.no === no; })[0]; }
  function live() { return list.filter(function (r) { return !r.gone; }); }
  // 목록 합치기. 지운 시각(cut)이 나중인 쪽이 맞고, 같으면 다시 만든 쪽(gone 아님)이 맞아요.
  // fromCloud: 계정에서 온 것. 이 기기가 모르던 지우기면 이 기기에 남은 글도 버려요. (같은 기기의 다른 탭 것은 이미 정리돼 있어요)
  function add(r, fromCloud) {
    var num = r.num, kind = r.kind;
    r = { no: r.no, title: r.title || "", at: r.at || 0, cut: r.cut || (r.gone ? r.at : 0) || 0, gone: !!r.gone };
    if (!r.gone && num) r.num = num;
    if (!r.gone && kind) r.kind = kind;
    var old = find(r.no), cut = old ? old.cut : 0;
    if (!old || r.cut > cut || (r.cut === cut && old.gone && !r.gone)) {
      list = list.filter(function (x) { return x !== old; }).concat(r);
      if (fromCloud && r.cut > cut) store.of(r.no).wipe();
    } else if (r.cut === cut && !r.gone) {
      if (r.at > old.at || !old.title) { old.title = r.title || old.title; old.at = Math.max(r.at, old.at); }
      if (r.num) old.num = r.num;
      if (r.kind) old.kind = r.kind;
    }
    list.sort(function (a, b) { return a.no - b.no; });
  }
  function addAll(a, fromCloud) { (a || []).forEach(function (r) { add(r, fromCloud); }); }
  // 이 기기에 적힌 제목으로 목록을 고쳐요. 다른 기기에서 더 나중에 저장한 제목은 그대로 둬요.
  function readTitles() {
    live().forEach(function (r) {
      var s = store.of(r.no), f = s.get("design:final", null) || {}, d = s.get("design:draft", null) || {}, e = [s.get("results:final:form:results", null), s.get("form:results", null)].filter(function (x) { return x && text(x.title); })[0] || {};
      var title = [f.topic, d.topic, f.question, d.question, e.title].map(text).filter(Boolean)[0];
      var at = Math.max(s.get("design:savedAt", 0), s.get("results:savedAt", 0));
      if (title && title !== r.title && (at >= r.at || !r.title)) { r.title = title.slice(0, 60); r.at = at; }
    });
  }
  // 보이는 번호를 새로 정해요. 글은 저장 자리에 그대로 있고, 설계에 적힌 "탐구 No."만 같이 고쳐요.
  var moved = 0; // 지금 보고서의 번호가 바뀌었으면 새 번호 (draw가 알려 줘요)
  function renumber() {
    var m = T.number(list);
    live().forEach(function (r) {
      if (r.no === NO && (r.num || r.no) !== m[r.no]) moved = m[r.no];
      r.num = m[r.no];
      var s = store.of(r.no);
      ["draft", "final"].forEach(function (v) {
        var d = s.get("design:" + v, null);
        if (d && /^\s*\d+\s*$/.test(d.no) && +d.no !== r.num) { d.no = String(r.num); s.set("design:" + v, d); }
      });
    });
  }
  function label(no) { var r = find(no); return (r && r.num) || no; }
  // 지운 번호를 열었으면 남아 있는 가까운 번호로 가요. 남은 것이 없으면 새로 열어서 빈 화면을 보여 줘요.
  function leaveGone() {
    var to = live().sort(function (a, b) { return Math.abs(a.no - NO) - Math.abs(b.no - NO); })[0];
    location.replace(location.pathname + "?no=" + (to ? to.no : NO));
  }
  var T = window.scienceTopics;
  addAll(store.get("reports", []));
  if (!list.length) add({ no: 1 });
  if (!find(NO)) add({ no: NO });
  if (find(NO).gone && live().length) { leaveGone(); return; }
  var empty = !live().length, myCut = find(NO).cut;
  // 불편함 기록소에서 질문을 들고 왔는데 보고서가 없으면, 새 보고서를 만들 때 넘겨줘요
  var carry = empty && new URLSearchParams(location.search).get("q");
  renumber();
  // 선생님이 정한 주제의 번호를 열어 둔 채 불편함 기록소에서 넘어왔으면, 스스로 정한 주제니까 빈 번호에 새 보고서를 만들어요
  var ownQ = !empty && T.at(label(NO)) && new URLSearchParams(location.search).get("q");
  if (ownQ) { carry = ownQ; history.replaceState(null, "", location.pathname + "?no=" + NO); }
  if (empty) {
    document.documentElement.classList.add("rp-empty");
    // 쓰는 칸과 제출 상자를 숨겨요. style.css에 두면 브라우저에 옛 style.css가 남았을 때 제출 상자만 남아 보여서 여기에 적어요
    var hide = document.createElement("style");
    hide.textContent = ".rp-empty #rp-bar ~ *, .rp-empty .pro .content, .rp-empty .save-fab { display: none !important; }";
    document.head.appendChild(hide);
    if (carry) history.replaceState(null, "", location.pathname + "?no=" + NO);
    window.addEventListener("keydown", function (e) { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  }

  var bar = document.createElement("section");
  bar.className = "box rp-bar no-print"; bar.id = "rp-bar";
  bar.innerHTML = '<h2>내 탐구 보고서</h2><div class="rp-list" id="rp-list"></div>' +
    '<button class="btn ghost small" type="button" id="rp-new">＋ 새 보고서</button><div class="rp-pick" id="rp-pick" hidden></div>' +
    '<p class="ex">번호를 누르면 그 보고서를 이어서 써요. 같은 번호의 탐구 설계와 결과 정리는 한 보고서예요.</p>';
  document.querySelector("main .page-head").insertAdjacentElement("afterend", bar);
  function draw() {
    addAll(store.get("reports", [])); // 이 기기의 다른 탭에서 만들거나 지운 번호
    readTitles();
    renumber(); store.set("reports", list);
    if (moved) { toast("이 보고서 번호가 No." + moved + "로 바뀌었어요. 쓴 글은 그대로예요"); moved = 0; document.dispatchEvent(new Event("topic:fill")); }
    // 결과 정리: 같은 번호의 탐구 설계를 불러온다는 것을 버튼에도 적어 줘요
    var imp = document.getElementById("r-import");
    if (imp) imp.textContent = "탐구 설계 No." + label(NO) + "에서 불러오기";
    document.getElementById("rp-list").innerHTML = live().sort(function (a, b) { return a.num - b.num; }).map(function (r) {
      var t = T.of(r.title) || (!r.title && T.at(r.num)), title = t ? t.title : r.title; // 이름이 바뀐 주제, 아직 안 쓴 선생님 주제
      return '<div class="rp-row"><a class="rp-item" href="?no=' + r.no + '" data-no="' + r.no + '"' + (r.no === NO ? ' aria-current="true"' : "") + "><b>No." + r.num + "</b><span>" + (esc(title) || "<i>아직 제목이 없어요</i>") + "</span></a>" +
        '<button class="btn ghost small rp-del" type="button" data-del="' + r.no + '" aria-label="No.' + r.num + ' 보고서 삭제">삭제</button></div>';
    }).join("") || '<p class="rp-none">보고서가 없어요. 아래 단추를 눌러 새로 시작해요.</p>';
    drawPick();
    document.getElementById("rp-new").hidden = live().length >= MAX;
  }

  // ---------- 새 보고서: 선생님 지정 주제 / 자유 주제 고르기 ----------
  var pick = ""; // "" 닫힘, "kind" 둘 중 고르기, "topic" 선생님 주제 고르기
  // 이 선생님 주제로 쓰는 보고서 (선생님 번호는 그 주제의 보고서만 써요)
  function using(t) { return live().filter(function (r) { return r.num === t.no; })[0]; }
  function drawPick() {
    var box = document.getElementById("rp-pick"), had = box.contains(document.activeElement) && document.activeElement.dataset.key;
    if (pick && !T.list().length) pick = "";
    box.hidden = !pick;
    document.getElementById("rp-new").setAttribute("aria-expanded", String(!!pick));
    box.innerHTML = !pick ? "" : '<p class="rp-ask">어떤 주제로 쓸까요?</p><div class="rp-kinds">' +
      '<button type="button" class="rp-item" data-kind="topic" data-key="topic" aria-expanded="' + (pick === "topic") + '"><b>선생님 지정 주제</b><span>선생님이 정해 둔 주제에서 골라요</span></button>' +
      '<button type="button" class="rp-item" data-kind="own" data-key="own"><b>자유 주제</b><span>내가 궁금한 것을 정해서 써요</span></button></div>' +
      (pick !== "topic" ? "" : '<div class="rp-topics">' + T.list().map(function (t) {
        var r = using(t);
        return '<button type="button" class="rp-item" data-topic="' + t.no + '" data-key="t' + t.no + '"><b>No.' + t.no + "</b><span>" + esc(t.title) + "</span><em>" + (r ? r.no === NO ? "지금 쓰는 중" : "이어서 쓰기" : "시작하기") + "</em></button>";
      }).join("") + "</div>");
    if (had) { var el = box.querySelector('[data-key="' + had + '"]'); if (el) el.focus(); }
  }
  document.addEventListener("topics:change", function () { if (!leaving) draw(); });

  function wait(p, ms) { return Promise.race([p, new Promise(function (ok, no) { setTimeout(function () { no(new Error("시간 초과")); }, ms); })]); }
  var leaving = false;
  // fresh: 방금 만든 보고서예요. 탐구 주제를 정하는 칸부터 열어요 (결과 정리에서 만들었으면 탐구 설계로 가요)
  function go(no, fresh) {
    if (leaving) return; leaving = true;
    var done = function () { location.href = (fresh && !document.getElementById("design") ? new URL("../design/index.html", location.href).pathname : location.pathname) +
      "?no=" + no + (fresh ? "&start=1" : "") + (carry ? "&q=" + encodeURIComponent(carry) : ""); };
    wait(window.reportSave ? window.reportSave(empty) : Promise.resolve(), 4000).then(done, function (e) { console.warn(e); done(); });
  }
  bar.addEventListener("click", function (e) {
    var a = e.target.closest("[data-no]"), del = e.target.closest("[data-del]");
    if (del) return remove(+del.dataset.del, del);
    var tp = e.target.closest("[data-topic]");
    if (tp) {
      var t = T.at(+tp.dataset.topic), r = using(t);
      if (!r) return create(t, true);
      if (r.no !== NO) go(r.no); else { pick = ""; draw(); }
      return;
    }
    var kind = e.target.closest("[data-kind]");
    if (kind) {
      if (kind.dataset.kind === "own") return create(null, true);
      pick = pick === "topic" ? "kind" : "topic"; draw(); return;
    }
    if (a) {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return; // 새 탭으로 열기
      e.preventDefault(); if (+a.dataset.no !== NO) go(+a.dataset.no);
    } else if (e.target.id === "rp-new") {
      if (!T.list().length) return create(); // 선생님이 정한 주제가 없으면 바로 만들어요
      pick = pick ? "" : "kind"; draw();
    }
  });

  // ---------- 내 계정과 맞추기 ----------
  function cloud() { var c = window.scienceCloud; return c && c.user() ? c : null; }
  // 쓰기 전에 늘 계정의 목록을 먼저 읽고 합쳐요. 다른 기기에서 만든 번호가 빠지지 않게요.
  function leaveIfGone() { // 열어 둔 보고서를 다른 탭이나 기기에서 지웠거나, 지운 뒤 새로 만든 경우
    var r = find(NO);
    if (r.gone ? empty && !live().length : !empty && r.cut === myCut) return false;
    leaving = true; if (window.reportSave) window.reportSave(true);
    leaveGone(); return true;
  }
  function pull(c) {
    return c.load("reports").then(function (v) {
      var before = JSON.stringify((v && v.list) || []);
      addAll(store.get("reports", [])); addAll(v && v.list, true);
      draw(); if (leaveIfGone()) throw new Error("지운 보고서");
      return before;
    });
  }
  function sync() {
    var c = cloud(); if (!c) return;
    // 선생님 주제 목록을 받은 다음 번호를 정해서 저장해요
    pull(c).then(function (before) { return wait(T.ready, 5000).catch(function () {}).then(function () { if (!leaving) draw(); return before; }); }).then(function (before) {
      if (leaving) return;
      var only1 = list.length === 1 && !list[0].title && !list[0].cut;
      if (!only1 && JSON.stringify(list) !== before) return c.save("reports", { list: list });
    }).catch(function (e) { console.warn("보고서 목록 맞추기 실패", e); });
  }
  // topic: 선생님이 정한 주제. 없으면 스스로 정하는 보고서예요. auto: 다시 묻지 않고 만들어요(주제를 골라서 눌렀거나 불편함 기록소에서 넘어옴)
  function create(topic, auto) {
    var c = cloud();
    if (!c) { toast("로그인이 끝나면 다시 눌러 주세요"); return; }
    if (!empty && !auto && !confirm("새 탐구 보고서를 만들까요?\n지금 쓰던 No." + label(NO) + " 보고서는 그대로 남아 있어요.")) return;
    var btn = document.getElementById("rp-new"), made;
    btn.disabled = true; document.getElementById("rp-pick").inert = true;
    function clear(no) { return Promise.all(PAGES.map(function (p) { return c.save(window.reportKey(p, no), {}); })); }
    // 저장 자리 고르기: 보이는 번호와 되도록 같게, 선생님 주제는 정한 번호부터, 자유 주제는 선생님 번호가 아닌 곳부터 찾아요.
    // 지운 자리면 다시 쓰고, 목록에 없는데 계정에 글이 있는 자리면 목록에 되살리고 다음으로 가요.
    function free(spots) {
      if (!spots.length) throw new Error("full");
      var n = spots[0], r = find(n), rest = spots.slice(1);
      if (r && r.gone) return clear(n).then(function () { return { no: n, cut: r.cut }; });
      if (r) return free(rest);
      return Promise.all(PAGES.map(function (p) { return c.load(window.reportKey(p, n)); })).then(function (d) {
        if (!d.some(function (x) { return x && Object.keys(x).length; })) return { no: n };
        add({ no: n }); return free(rest);
      });
    }
    function spots() {
      var all = []; for (var n = 1; n <= MAX; n++) all.push(n);
      function set(n) { return !!T.at(n); }
      return (topic ? [topic.no] : []).concat(all.filter(function (n) { return !set(n); }), all.filter(set));
    }
    wait(Promise.all([pull(c), T.ready]).then(function () { return free(spots()); }).then(function (r) {
      made = { no: r.no, title: "", at: 0, cut: r.cut || 0, gone: false, kind: topic ? "topic" : "own" };
      return c.save("reports", { list: list.filter(function (x) { return x.no !== r.no; }).concat(made) });
    }), 15000).then(function () {
      if (made.cut) store.of(made.no).wipe();
      // 선생님 주제는 적어 둔 채로 열어요. 저장 자리가 정한 번호와 달라도 어떤 주제인지 알 수 있게요
      if (topic) { store.of(made.no).set("design:draft", { no: String(topic.no), topic: topic.title }); made.title = topic.title; }
      add(made); store.set("reports", list); go(made.no, true);
    }, function (e) {
      if (leaving) return;
      console.warn(e); draw(); btn.disabled = false; document.getElementById("rp-pick").inert = false;
      toast(e.message === "full" ? "보고서는 " + MAX + "개까지 만들 수 있어요" : "새 보고서를 만들지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요");
    });
  }
  // ---------- 지우기 ----------
  function dropSubmissions(no) { // 선생님께 낸 것과 피드백도 지워요 (보안 규칙: 자기 것만)
    return window.siteAuth.ready.then(function (a) {
      return import(window.siteAuth.sdkBase + "firebase-firestore.js").then(function (fs) {
        var db = fs.getFirestore(a.app), id = function (p) { return a.user.uid + "_" + window.reportKey(p, no); };
        return Promise.all(PAGES.map(function (p) { return fs.deleteDoc(fs.doc(db, "submissions", id(p))); })
          // 결과 정리와 함께 낸 사진도 지워요 (review/submit.js가 submissionPhotos에 따로 보내요)
          .concat(fs.deleteDoc(fs.doc(db, "submissionPhotos", id("results"))).catch(function (e) {
            if (e.code !== "permission-denied") throw e; // 사진 규칙을 게시하기 전이면 낸 사진도 없으니 보고서는 그대로 지워요
          })));
      });
    });
  }
  function remove(no, btn) {
    var c = cloud(), r = find(no);
    if (leaving) return;
    if (!c) { toast("로그인이 끝나면 다시 눌러 주세요"); return; }
    if (!confirm("No." + label(no) + (r.title ? " \"" + r.title + "\"" : "") + " 보고서를 지워요.\n탐구 설계와 결과 정리가 함께 지워지고, 선생님께 제출했다면 선생님 화면과 피드백에서도 사라져요.\n\n되돌릴 수 없으니 정말 지우시겠습니까?")) return;
    btn.disabled = true;
    var shown = label(no);
    // 제출한 것 → 계정에 저장한 글 → 번호 목록 → 이 기기 순서로 지워요. 중간에 실패하면 이 기기의 글은 그대로 있어요.
    wait(pull(c).then(function () { return dropSubmissions(no); }).then(function () {
      return Promise.all(PAGES.map(function (p) { return c.save(window.reportKey(p, no), {}); }));
    }).then(function () {
      // 지운 시각은 기기 시계가 달라도 늘 앞의 것보다 나중이게
      var gone = { no: no, title: "", at: 0, cut: Math.max(Date.now(), find(no).cut + 1), gone: true };
      return c.save("reports", { list: list.map(function (x) { return x.no === no ? gone : x; }) }).then(function () { return gone; });
    }), 15000).then(function (gone) {
      if (no === NO) { leaving = true; if (window.reportSave) window.reportSave(true); }
      add(gone, true); store.set("reports", list);
      if (no === NO) leaveGone(); else { draw(); toast("No." + shown + " 보고서를 지웠어요"); }
    }, function (e) {
      if (leaving) return;
      console.warn("보고서 지우기 실패", e); btn.disabled = false;
      toast(/permission/i.test(e.code || "") ? "지우지 못했어요. 선생님께 알려 주세요 (권한)" : "지우지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요");
    });
  }
  window.siteAuth.ready.then(function () { setTimeout(ownQ ? function () { create(null, true); } : sync, 0); }); // scienceCloud.user()는 ready 바로 다음에 채워져요
  document.addEventListener("report:saved", sync);
  document.addEventListener("topic:fill", function () { renumber(); store.set("reports", list); }); // 계정에서 불러온 설계에 옛 번호가 적혀 있으면 고쳐요
  // 열어 둔 채로 있던 화면에도 지운 번호가 남지 않게: 다른 탭에서 바뀌면 바로, 다시 이 화면을 보면 계정과 맞춰요
  function catchUp() { if (!leaving) { draw(); leaveIfGone(); } }
  window.addEventListener("storage", function (e) { if (e.key && /:reports$/.test(e.key)) catchUp(); });
  var synced = Date.now();
  function comeBack() {
    if (document.hidden) return;
    catchUp();
    if (!leaving && Date.now() - synced > 15000) { synced = Date.now(); sync(); } // 무료 읽기 한도를 아껴요
  }
  document.addEventListener("visibilitychange", comeBack);
  window.addEventListener("focus", comeBack);
  window.addEventListener("pageshow", function (e) { if (e.persisted) { leaving = false; synced = 0; comeBack(); } });
  var t;
  document.addEventListener("input", function () { clearTimeout(t); t = setTimeout(draw, 600); });
  draw();
  var qs = new URLSearchParams(location.search);
  if (qs.get("start") && !empty) {
    qs.delete("start"); history.replaceState(null, "", location.pathname + "?" + qs); // 새로고침할 때 또 열리지 않게
    window.addEventListener("load", function () {
      var el = document.querySelector("#design [name=topic]"); if (!el) return;
      if (window.designReveal) window.designReveal(el); // 탐구 설계: 닫힌 단계를 열어요
      setTimeout(function () { el.focus(); }, 60);
    });
  }
  // 번호가 많으면 목록 안에서만 스크롤해요: 지금 쓰는 번호가 보이게 맞춰요
  var box = document.getElementById("rp-list"), cur = box.querySelector("[aria-current]");
  if (cur) box.scrollTop = cur.offsetTop - box.offsetTop - box.clientHeight / 2 + cur.offsetHeight / 2;
})();
