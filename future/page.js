// 내가 그리는 미래: 어른이 되어 가지고 싶은 것과, 그 과정에서 보고 듣고 느낄 것을 적어요.
// - 이 기기: store "future" = { at, base, dirty, done, data }. data = { goal, why, s1_when, s1_do, s1_see, s1_hear, s1_feel, s2_…, s3_… }
//   base = 마지막으로 계정과 맞춘 글의 at, dirty = 아직 계정에 못 보낸 글이 있음, done = "제출하기"를 누름(읽기 모양으로 보여요)
// - 내 계정: scienceCloud "future"(users/{uid}/saves/future) = { at, done, data }. 보안 규칙에 따라 본인과 선생님만 읽어요.
// - 선생님 통과: users/{uid}/saves/future_ok = { of: 통과시킨 글의 at }. 글을 고치면 at이 달라져서 통과가 저절로 풀리고, 선생님이 다시 통과시켜요.
// - 삭제: 보안 규칙상 저장 문서는 선생님만 지울 수 있어서, 학생이 삭제하면 글을 빈 내용으로 덮어써요. 전에 쓴 글은 남지 않아요.
// - 선생님(관리자) 계정으로 열면 학생들이 쓴 글 목록이 먼저 보여요.
(function () {
  var KEY = "future", OK = "future_ok", WAIT = 4000; // 글쓰기를 멈추고 4초 뒤에 계정에 저장해요
  var $ = function (id) { return document.getElementById(id); };
  var form = $("ft-form"), fields = [].slice.call(form.querySelectorAll("[name]"));
  var ASKS = [["do", "하고 있는 일"], ["see", "보이는 것"], ["hear", "들리는 것"], ["feel", "느끼는 것"]];
  var SCENES = [].map.call(form.querySelectorAll(".ft-scene h3"), function (h) { return h.textContent; });
  var local = store.get(KEY, null) || { at: 0, base: 0, dirty: false, data: {} };
  var timer = null, saving = null, loaded = false, rev = 0;   // rev = 이 화면에서 글이 바뀐 횟수
  var sends = [].slice.call(document.querySelectorAll("[data-send]")); // 제출하기 단추: 맨 위와 글 맨 아래
  var ready = false, editing = false, passOf = 0;             // editing = 제출한 글에서 "수정"을 누름

  function state(msg, bad) { $("ft-state").textContent = msg; $("ft-state").classList.toggle("bad", !!bad); }
  function clock(t) { var d = new Date(t); return d.getHours() + ":" + ("0" + d.getMinutes()).slice(-2); }

  // ---------- 쓰기 화면 ----------
  function grow(el) {
    if (el.tagName !== "TEXTAREA" || !el.offsetParent) return;
    el.style.height = "auto"; el.style.height = el.scrollHeight + 2 + "px";
  }
  function growAll() { fields.forEach(grow); }
  function fill() { fields.forEach(function (el) { el.value = local.data[el.name] || ""; }); growAll(); }
  function keep() { store.set(KEY, local); }
  function wrote(d) { return Object.keys(d).some(function (k) { return String(d[k] || "").trim(); }); }
  function touch() { local.dirty = true; rev++; keep(); }

  // 제출했거나 통과한 글은 읽기 모양으로 보여 주고, "수정"을 누르면 다시 쓸 수 있어요
  function buttons() {
    var has = wrote(local.data), passed = has && passOf && passOf === local.at;
    var lock = has && !editing && (local.done || passed);
    form.classList.toggle("ft-locked", !!lock);
    fields.forEach(function (el) { el.readOnly = !!lock; });
    $("ft-edit").hidden = !lock; $("ft-del").hidden = !has;
    $("ft-save").hidden = $("ft-done").hidden = !!lock;
    $("ft-save").disabled = !ready; sends.forEach(function (b) { b.disabled = !ready; });
    var note = !has ? "" : passed ? "선생님이 통과시켰어요. 잘했어요!"
      : lock ? (passOf ? "고친 글을 다시 제출했어요. 선생님이 다시 확인해요." : "선생님께 제출했어요. 고치고 싶으면 수정을 눌러 주세요.")
      : editing || passOf ? "다 고치면 제출하기를 다시 눌러 주세요." : "";
    $("ft-pass").hidden = !note; $("ft-pass").textContent = note;
    $("ft-pass").classList.toggle("again", !passed);
    growAll();
  }

  form.addEventListener("submit", function (e) { e.preventDefault(); });
  form.addEventListener("input", function (e) {
    local.data[e.target.name] = e.target.value;
    var had = !$("ft-del").hidden, was = local.done;
    if (local.done || passOf === local.at) editing = true;
    local.at = Date.now(); local.done = false; touch(); grow(e.target);
    if (was || passOf || had !== wrote(local.data)) buttons();
    if (!loaded) return;
    state("쓰는 중이에요…");
    clearTimeout(timer); timer = setTimeout(save, WAIT);
  });

  // 계정에 있는 글과 이 기기의 글을 맞춰요. 둘 다 바뀌었으면 나중에 쓴 글을 따르고, 빈칸은 다른 쪽 글로 채워요.
  function meet(cloud) {
    if (!cloud || !cloud.data) return;
    if (!local.dirty) { local = { at: cloud.at, base: cloud.at, dirty: false, done: !!cloud.done, data: cloud.data }; return; }
    if (cloud.at === local.base) return;
    var late = local.at >= cloud.at ? local.data : cloud.data, early = late === local.data ? cloud.data : local.data, both = {};
    fields.forEach(function (el) { both[el.name] = late[el.name] || early[el.name] || ""; });
    local = { at: Date.now(), base: cloud.at, dirty: true, done: false, data: both };
  }
  function load() {
    return window.scienceCloud.load(KEY).then(function (cloud) {
      meet(cloud); loaded = true; keep(); fill();
      window.scienceCloud.load(OK).then(function (o) { passOf = (o && o.of) || 0; buttons(); }, function (e) { console.warn("통과 확인 실패", e); });
      if (local.dirty) return save();
      state(local.at ? "계정에 저장되어 있어요" : "쓰면 저절로 저장돼요");
    });
  }
  function save() {
    clearTimeout(timer);
    if (saving) return saving.then(function () { return local.dirty ? save() : undefined; });
    var at = local.at, n = rev;
    state("저장하는 중이에요…");
    saving = window.scienceCloud.save(KEY, { at: at, done: !!local.done, data: local.data }).then(function () {
      local.base = at;
      if (rev === n) { local.dirty = false; state(wrote(local.data) ? "계정에 저장했어요 · " + clock(Date.now()) : "쓰면 저절로 저장돼요"); }
      keep(); return true;
    }, function (e) {
      console.warn(e); state("계정에 저장하지 못했어요. 인터넷 연결을 확인하고 임시저장을 눌러 주세요", true); return false;
    }).then(function (ok) { saving = null; return ok; });
    return saving;
  }
  function saveNow() {
    if (!ready) return;
    if (!loaded) { load().then(function () { toast("저장했어요"); }, offline); return; }
    if (!wrote(local.data) && !local.dirty) { toast("아직 쓴 글이 없어요"); return; }
    save().then(function (ok) { if (ok !== false) toast("저장했어요"); });
  }
  function lockUp() { editing = false; buttons(); window.scrollTo(0, 0); $("ft-edit").focus(); }
  function submit() {
    if (!ready) return;
    if (!wrote(local.data)) { toast("먼저 내가 그리는 미래를 써 주세요"); $("ft-goal").focus(); return; }
    if (!loaded) { load().then(submit, offline); return; }
    if (local.done && !local.dirty) { lockUp(); return; } // 고친 것 없이 다시 누름
    local.done = true; touch();
    sends.forEach(function (b) { b.disabled = true; });
    save().then(function (ok) {
      if (ok === false) { local.done = false; touch(); toast("제출하지 못했어요. 다시 눌러 주세요"); }
      if (local.done) { lockUp(); toast("선생님께 제출했어요"); } else buttons();
    });
  }
  sends.forEach(function (b) { b.addEventListener("click", submit); });
  $("ft-edit").addEventListener("click", function () { editing = true; buttons(); $("ft-goal").focus(); });
  $("ft-del").addEventListener("click", function () {
    if (!ready || !confirm("내가 쓴 미래를 모두 삭제할까요?\n삭제하면 되돌릴 수 없어요.")) return;
    local.data = {}; local.done = false; local.at = Date.now(); touch();
    editing = false; passOf = 0; fill(); buttons(); $("ft-goal").focus();
    if (!loaded) { offline("삭제한 것을 아직 계정에 못 보냄"); return; }
    save().then(function (ok) { if (ok !== false) toast("삭제했어요"); });
  });
  function offline(e) {
    console.warn(e);
    state("계정을 불러오지 못했어요. 지금은 이 기기에만 저장돼요. 임시저장을 누르면 다시 해 봐요", true);
  }
  $("ft-save").addEventListener("click", saveNow);
  document.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s" && !form.hidden) { e.preventDefault(); saveNow(); }
  });
  // 다른 화면으로 넘어갈 때 아직 못 보낸 글을 바로 보내요
  document.addEventListener("visibilitychange", function () { if (document.hidden && loaded && local.dirty) save(); });
  $("ft-print").addEventListener("click", function () { window.print(); });
  window.addEventListener("beforeprint", growAll);
  window.addEventListener("resize", growAll);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(growAll);

  window.siteAuth.ready.then(function (a) {
    var p = a.profile;
    $("ft-who").textContent = [p.year ? p.year + "학년도" : "", p.sid, p.name].filter(Boolean).join(" ");
    if (!p.year) teacher(a);
    return load().catch(function (e) { fill(); offline(e); }).then(function () { form.inert = false; ready = true; buttons(); });
  });

  // ---------- 선생님: 학생들이 쓴 미래 ----------
  function teacher(a) {
    var fs, db, rows = [], turn = 0;
    import(window.siteAuth.sdkBase + "firebase-firestore.js").then(function (m) {
      fs = m; db = fs.getFirestore(a.app);
      return fs.getDoc(fs.doc(db, "admins", a.user.uid));
    }).then(function (s) {
      if (!s.exists()) return;
      $("ft-tabs").hidden = false;
      var now = new Date(), y = Math.max(2026, now.getFullYear() - (now.getMonth() < 2 ? 1 : 0)), h = "";
      for (var i = y; i >= 2026; i--) h += '<option value="' + i + '">' + i + "학년도</option>";
      $("ft-year").innerHTML = h;
      show("list"); read();
    }).catch(function (e) { console.warn("선생님 확인 실패", e); });

    function show(t) {
      document.querySelectorAll("[data-ft]").forEach(function (b) { b.setAttribute("aria-selected", String(b.dataset.ft === t)); });
      form.hidden = t === "list"; $("ft-list").hidden = t !== "list";
      document.querySelector(".ft-top").classList.toggle("ft-only", t === "list");
      growAll();
    }
    $("ft-tabs").addEventListener("click", function (e) { var b = e.target.closest("[data-ft]"); if (b) show(b.dataset.ft); });

    // 그 학년도 학생마다 글을 하나씩 읽어요. (무료 사용량을 아끼려고 저절로 새로고침하지는 않아요)
    function read() {
      var mine = ++turn;
      $("ft-reload").disabled = true; $("ft-count").textContent = "불러오는 중이에요…"; $("ft-count").classList.remove("bad");
      fs.getDocs(fs.query(fs.collection(db, "users"), fs.where("year", "==", +$("ft-year").value))).then(function (snap) {
        return Promise.all(snap.docs.map(function (u) {
          return fs.getDoc(fs.doc(db, "users", u.id, "saves", KEY)).then(function (s) {
            var saved = null;
            if (s.exists()) try { saved = JSON.parse(s.data().json); } catch (e) { console.warn(e); }
            var r = { uid: u.id, sid: String(u.data().sid || ""), name: u.data().name || "", year: u.data().year || 0, at: saved && saved.at, done: !!(saved && saved.done), of: 0, data: (saved && saved.data) || {} };
            if (!wrote(r.data)) return r;
            return fs.getDoc(okRef(r)).then(function (o) {
              if (o.exists()) try { r.of = JSON.parse(o.data().json).of || 0; } catch (e) { console.warn(e); }
              return r;
            });
          });
        }));
      }).then(function (list) {
        if (mine !== turn) return;
        rows = list.sort(function (x, y) { return x.sid.localeCompare(y.sid, "ko", { numeric: true }); });
        fillClasses(); draw();
      }).catch(function (e) {
        if (mine !== turn) return;
        console.warn(e); $("ft-count").textContent = "불러오지 못했어요. 새로고침을 눌러 주세요"; $("ft-count").classList.add("bad");
      }).then(function () { if (mine === turn) $("ft-reload").disabled = false; });
    }
    // 반: 학번 5자리면 첫 자리 = 학년, 다음 두 자리 = 반 (관리 화면과 같아요)
    function classOf(r) { return /^[0-9]{5}$/.test(r.sid) ? r.sid[0] + "학년 " + Number(r.sid.slice(1, 3)) + "반" : "반 모름"; }
    function fillClasses() {
      var sel = $("ft-class"), cur = sel.value, names = rows.map(classOf).filter(function (c, i, all) { return all.indexOf(c) === i; });
      sel.innerHTML = '<option value="">모든 반</option>' + names.map(function (c) { return "<option>" + esc(c) + "</option>"; }).join("");
      sel.value = names.indexOf(cur) >= 0 ? cur : "";
    }
    function okRef(r) { return fs.doc(db, "users", r.uid, "saves", OK); }
    function passed(r) { return !!r.of && r.of === r.at; }
    // 통과(on)·통과 취소. 지금 화면에서 읽은 글에만 통과를 붙여서, 그사이 학생이 고쳤으면 통과가 되지 않아요
    function pass(r, on, btn) {
      var of = on ? r.at : 0, now = Date.now();
      btn.disabled = true;
      fs.setDoc(okRef(r), { json: JSON.stringify({ of: of }), time: now, savedAt: fs.serverTimestamp(), sid: r.sid, name: r.name, year: r.year, page: OK }).then(function () {
        r.of = of; draw(); toast(r.name + (on ? " 학생 글을 통과시켰어요" : " 학생 글의 통과를 취소했어요"));
      }, function (e) { console.warn(e); btn.disabled = false; toast("저장하지 못했어요. 다시 눌러 주세요"); });
    }
    $("ft-rows").addEventListener("click", function (e) {
      var b = e.target.closest("[data-pass]"); if (!b) return;
      e.preventDefault(); // 줄이 펼쳐지지 않게
      var r = rows.filter(function (x) { return x.uid === b.dataset.uid; })[0];
      if (r) pass(r, b.dataset.pass === "1", b);
    });
    function text(v) { return v ? esc(v) : "–"; }
    function draw() {
      var c = $("ft-class").value, q = $("ft-search").value.replace(/\s/g, "").toLowerCase();
      var list = rows.filter(function (r) { return (!c || classOf(r) === c) && (!q || (r.sid + r.name).replace(/\s/g, "").toLowerCase().indexOf(q) >= 0); });
      var done = list.filter(function (r) { return wrote(r.data); }), not = list.filter(function (r) { return !wrote(r.data); });
      var opened = [].map.call($("ft-rows").querySelectorAll("details[open]"), function (d) { return d.dataset.id; }); // 펼쳐 둔 줄은 그대로
      $("ft-count").textContent = "학생 " + list.length + "명 중 " + done.length + "명이 썼어요. 제출 " + done.filter(function (r) { return r.done; }).length + "명, 통과 " + done.filter(passed).length + "명";
      $("ft-rows").innerHTML = (done.map(function (r) {
        var d = r.data, when = r.at ? new Date(r.at) : null;
        var id = ' data-uid="' + esc(r.uid) + '"', open = opened.indexOf(r.uid) >= 0 ? " open" : "";
        return '<details data-id="' + esc(r.uid) + '"' + open + "><summary><b>" + esc(r.sid + " " + r.name) + "</b><span>" + (d.goal ? esc(d.goal) : "가지고 싶은 것은 아직 안 썼어요") + "</span><i>" +
          (r.of && !passed(r) ? '<em class="ft-again">통과 뒤에 고침</em> · ' : passed(r) ? "" : r.done ? "제출함 · " : "쓰는 중 · ") +
          (when ? (when.getMonth() + 1) + "월 " + when.getDate() + "일" : "") + "</i>" +
          (passed(r) ? '<em class="ft-ok">통과</em>' : '<button class="btn small" type="button" data-pass="1"' + id + ' aria-label="' + esc(r.name) + ' 글 통과시키기">통과시키기</button>') + '</summary><div class="ft-read"><dl><dt>왜 가지고 싶을까</dt><dd>' + text(d.why) + '</dd></dl><div class="ft-road">' +
          SCENES.map(function (name, i) {
            var s = "s" + (i + 1) + "_";
            return '<section class="ft-scene"><h3>' + esc(name) + "</h3><dl><dt>언제쯤</dt><dd>" + text(d[s + "when"]) + "</dd>" +
              ASKS.map(function (k) { return "<dt>" + k[1] + "</dt><dd>" + text(d[s + k[0]]) + "</dd>"; }).join("") + "</dl></section>";
          }).join("") + "</div>" + (passed(r) ? '<div class="row"><button class="btn ghost small" type="button" data-pass="0"' + id + ">통과 취소</button></div>" : "") + "</div></details>";
      }).join("") || '<p class="empty"><span class="e">🐥</span>아직 쓴 학생이 없어요.</p>') +
        (not.length ? '<details data-id="none"' + (opened.indexOf("none") >= 0 ? " open" : "") + "><summary><b>아직 안 쓴 학생</b><span>" + not.length + '명</span></summary><p class="ft-read">' + not.map(function (r) { return esc(r.sid + " " + r.name); }).join(", ") + "</p></details>" : "");
    }
    $("ft-year").addEventListener("change", read);
    $("ft-reload").addEventListener("click", read);
    $("ft-class").addEventListener("change", draw);
    $("ft-search").addEventListener("input", draw);
  }
})();
