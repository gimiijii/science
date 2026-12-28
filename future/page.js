// 내가 그리는 미래: 어른이 되어 가지고 싶은 것과, 그 과정에서 보고 듣고 느낄 것을 적어요.
// - 이 기기: store "future" = { at, base, dirty, data }. data = { goal, why, s1_when, s1_do, s1_see, s1_hear, s1_feel, s2_…, s3_… }
//   base = 마지막으로 계정과 맞춘 글의 at, dirty = 아직 계정에 못 보낸 글이 있음
// - 내 계정: scienceCloud "future"(users/{uid}/saves/future) = { at, data }. 보안 규칙에 따라 본인과 선생님만 읽어요.
// - 선생님(관리자) 계정으로 열면 학생들이 쓴 글 목록이 먼저 보여요.
(function () {
  var KEY = "future", WAIT = 4000; // 글쓰기를 멈추고 4초 뒤에 계정에 저장해요
  var $ = function (id) { return document.getElementById(id); };
  var form = $("ft-form"), fields = [].slice.call(form.querySelectorAll("[name]"));
  var ASKS = [["do", "하고 있는 일"], ["see", "보이는 것"], ["hear", "들리는 것"], ["feel", "느끼는 것"]];
  var SCENES = [].map.call(form.querySelectorAll(".ft-scene h3"), function (h) { return h.textContent; });
  var local = store.get(KEY, null) || { at: 0, base: 0, dirty: false, data: {} };
  var timer = null, saving = null, loaded = false;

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

  form.addEventListener("submit", function (e) { e.preventDefault(); });
  form.addEventListener("input", function (e) {
    local.data[e.target.name] = e.target.value;
    local.at = Date.now(); local.dirty = true; keep(); grow(e.target);
    if (!loaded) return;
    state("쓰는 중이에요…");
    clearTimeout(timer); timer = setTimeout(save, WAIT);
  });

  // 계정에 있는 글과 이 기기의 글을 맞춰요. 둘 다 바뀌었으면 나중에 쓴 글을 따르고, 빈칸은 다른 쪽 글로 채워요.
  function meet(cloud) {
    if (!cloud || !cloud.data) return;
    if (!local.dirty) { local = { at: cloud.at, base: cloud.at, dirty: false, data: cloud.data }; return; }
    if (cloud.at === local.base) return;
    var late = local.at >= cloud.at ? local.data : cloud.data, early = late === local.data ? cloud.data : local.data, both = {};
    fields.forEach(function (el) { both[el.name] = late[el.name] || early[el.name] || ""; });
    local = { at: Date.now(), base: cloud.at, dirty: true, data: both };
  }
  function load() {
    return window.scienceCloud.load(KEY).then(function (cloud) {
      meet(cloud); loaded = true; keep(); fill();
      if (local.dirty) return save();
      state(local.at ? "계정에 저장되어 있어요" : "쓰면 저절로 저장돼요");
    });
  }
  function save() {
    clearTimeout(timer);
    if (saving) return saving.then(function () { return local.dirty ? save() : undefined; });
    var at = local.at;
    state("저장하는 중이에요…");
    saving = window.scienceCloud.save(KEY, { at: at, data: local.data }).then(function () {
      local.base = at;
      if (local.at === at) { local.dirty = false; state("계정에 저장했어요 · " + clock(Date.now())); }
      keep(); return true;
    }, function (e) {
      console.warn(e); state("계정에 저장하지 못했어요. 인터넷 연결을 확인하고 임시저장을 눌러 주세요", true); return false;
    }).then(function (ok) { saving = null; return ok; });
    return saving;
  }
  function saveNow() {
    if ($("ft-save").disabled) return;
    if (!loaded) { load().then(function () { toast("저장했어요"); }, offline); return; }
    if (!local.at) { toast("아직 쓴 글이 없어요"); return; }
    save().then(function (ok) { if (ok !== false) toast("저장했어요"); });
  }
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
    return load().catch(function (e) { fill(); offline(e); }).then(function () { form.inert = false; $("ft-save").disabled = false; });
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
      ["ft-state", "ft-save", "ft-print"].forEach(function (id) { $(id).hidden = t === "list"; });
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
            return { sid: String(u.data().sid || ""), name: u.data().name || "", at: saved && saved.at, data: (saved && saved.data) || {} };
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
    function wrote(r) { return Object.keys(r.data).some(function (k) { return String(r.data[k] || "").trim(); }); }
    function text(v) { return v ? esc(v) : "–"; }
    function draw() {
      var c = $("ft-class").value, q = $("ft-search").value.replace(/\s/g, "").toLowerCase();
      var list = rows.filter(function (r) { return (!c || classOf(r) === c) && (!q || (r.sid + r.name).replace(/\s/g, "").toLowerCase().indexOf(q) >= 0); });
      var done = list.filter(wrote), not = list.filter(function (r) { return !wrote(r); });
      $("ft-count").textContent = "학생 " + list.length + "명 중 " + done.length + "명이 썼어요";
      $("ft-rows").innerHTML = (done.map(function (r) {
        var d = r.data, when = r.at ? new Date(r.at) : null;
        return "<details><summary><b>" + esc(r.sid + " " + r.name) + "</b><span>" + (d.goal ? esc(d.goal) : "가지고 싶은 것은 아직 안 썼어요") + "</span><i>" +
          (when ? (when.getMonth() + 1) + "월 " + when.getDate() + "일" : "") + '</i></summary><div class="ft-read"><dl><dt>왜 가지고 싶을까</dt><dd>' + text(d.why) + '</dd></dl><div class="ft-road">' +
          SCENES.map(function (name, i) {
            var s = "s" + (i + 1) + "_";
            return '<section class="ft-scene"><h3>' + esc(name) + "</h3><dl><dt>언제쯤</dt><dd>" + text(d[s + "when"]) + "</dd>" +
              ASKS.map(function (k) { return "<dt>" + k[1] + "</dt><dd>" + text(d[s + k[0]]) + "</dd>"; }).join("") + "</dl></section>";
          }).join("") + "</div></div></details>";
      }).join("") || '<p class="empty"><span class="e">🐥</span>아직 쓴 학생이 없어요.</p>') +
        (not.length ? "<details><summary><b>아직 안 쓴 학생</b><span>" + not.length + '명</span></summary><p class="ft-read">' + not.map(function (r) { return esc(r.sid + " " + r.name); }).join(", ") + "</p></details>" : "");
    }
    $("ft-year").addEventListener("change", read);
    $("ft-reload").addEventListener("click", read);
    $("ft-class").addEventListener("change", draw);
    $("ft-search").addEventListener("input", draw);
  }
})();
