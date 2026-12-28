// 내가 그리는 미래: 어른이 되어 가지고 싶은 것과, 그 과정에서 보고 듣고 느낄 것을 적고 다 같이 봐요.
// - 쓰는 중인 글(임시저장): 이 기기 store "future" = { at, base, dirty, data } 와 내 계정 scienceCloud "future"(users/{uid}/saves/future) = { at, data }.
//   data = { goal, why, s1_when, s1_do, s1_see, s1_hear, s1_feel, s2_…, s3_… }, at = 마지막으로 고친 때,
//   base = 마지막으로 계정과 맞춘 글의 at, dirty = 아직 계정에 못 보낸 글이 있음. 이 글은 게시판에 보이지 않아요.
// - 제출한 글: Firestore futures/{uid} = { sid, name, year, json(data), rev(제출한 글의 at), likes, time }. 로그인한 사람은 모두 읽어요.
//   제출한 뒤 고치면 "제출하기"를 다시 누를 때까지 게시판에는 전에 낸 글이 그대로 보여요.
// - 선생님 통과: futurePass/{uid} = { of: 통과시킨 글의 rev, at }. 쓴 학생과 선생님만 읽어요. 고쳐서 다시 내면 rev가 달라져 저절로 풀려요.
(function () {
  var KEY = "future", WAIT = 4000; // 글쓰기를 멈추고 4초 뒤에 계정에 저장해요
  var $ = function (id) { return document.getElementById(id); };
  var form = $("ft-form"), fields = [].slice.call(form.querySelectorAll("[name]"));
  var ASKS = [["do", "하고 있는 일"], ["see", "보이는 것"], ["hear", "들리는 것"], ["feel", "느끼는 것"]];
  var SCENES = [].map.call(form.querySelectorAll(".ft-scene h4"), function (h) { return h.textContent; });
  var local = store.get(KEY, null) || { at: 0, base: 0, dirty: false, data: {} };
  var timer = null, saving = null, loaded = false, changes = 0; // changes = 이 화면에서 글이 바뀐 횟수
  var ready = false, editing = false, sending = false;          // editing = 제출한 글에서 "수정"을 누름
  var fs, db, me = null, post = null, passOf = 0;               // me = { uid, sid, name, year, admin }, post = 내가 제출한 글

  function state(msg, bad) { $("ft-state").textContent = msg; $("ft-state").classList.toggle("bad", !!bad); }
  function clock(t) { var d = new Date(t); return d.getHours() + ":" + ("0" + d.getMinutes()).slice(-2); }
  function wrote(d) { return Object.keys(d).some(function (k) { return String(d[k] || "").trim(); }); }

  // ---------- 쓰기 ----------
  function grow(el) {
    if (el.tagName !== "TEXTAREA" || !el.offsetParent) return;
    el.style.height = "auto"; el.style.height = el.scrollHeight + 2 + "px";
  }
  function growAll() { fields.forEach(grow); }
  function fill() { fields.forEach(function (el) { el.value = local.data[el.name] || ""; }); growAll(); }
  function keep() { store.set(KEY, local); }
  function touch() { local.at = Date.now(); local.dirty = true; changes++; keep(); }

  function buttons() {
    var has = wrote(local.data), same = !!post && post.rev === local.at, lock = same && !editing, passed = !!post && passOf === post.rev;
    var note = lock ? (passed ? "선생님이 통과시켰어요. 잘했어요!" : "제출했어요. 게시판에서 모두 볼 수 있어요.")
      : post ? "고친 글은 제출하기를 다시 눌러야 게시판에 보여요." : "";
    form.classList.toggle("ft-locked", lock);
    $("ft-title").textContent = lock ? "내가 그린 미래" : post ? "내 미래 고치기" : "내 미래 쓰기";
    $("ft-mine").textContent = local.data.goal || "";
    $("ft-note").hidden = !note; $("ft-note").textContent = note; $("ft-note").classList.toggle("ok", lock && passed);
    $("ft-send").hidden = $("ft-save").hidden = lock; $("ft-edit").hidden = !lock;
    $("ft-del").hidden = !has && !post; $("ft-print").hidden = !has;
    $("ft-send").disabled = sending;
    growAll();
  }

  form.addEventListener("submit", function (e) { e.preventDefault(); });
  form.addEventListener("input", function (e) {
    var first = !!post && post.rev === local.at, had = wrote(local.data);
    local.data[e.target.name] = e.target.value;
    touch(); grow(e.target);
    if (first || had !== wrote(local.data)) buttons();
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
      state(wrote(local.data) ? "계정에 저장되어 있어요" : "쓰면 저절로 임시저장돼요");
    });
  }
  function save() {
    clearTimeout(timer);
    if (saving) return saving.then(function () { return local.dirty ? save() : true; });
    var at = local.at, n = changes;
    state("저장하는 중이에요…");
    saving = window.scienceCloud.save(KEY, { at: at, data: local.data }).then(function () {
      local.base = at;
      if (changes === n) { local.dirty = false; state(wrote(local.data) ? "임시저장했어요 · " + clock(Date.now()) : "쓰면 저절로 임시저장돼요"); }
      keep(); return true;
    }, function (e) {
      console.warn(e); state("계정에 저장하지 못했어요. 인터넷 연결을 확인하고 임시저장을 눌러 주세요", true); return false;
    }).then(function (ok) { saving = null; return ok; });
    return saving;
  }
  function offline(e) {
    console.warn(e);
    state("계정을 불러오지 못했어요. 지금은 이 기기에만 저장돼요. 임시저장을 누르면 다시 해 봐요", true);
  }
  function saveNow() {
    if (!ready) return;
    if (!loaded) { load().then(function () { buttons(); toast("임시저장했어요"); }, offline); return; }
    if (!wrote(local.data) && !local.dirty) { toast("아직 쓴 글이 없어요"); return; }
    save().then(function (ok) { if (ok) toast("임시저장했어요"); });
  }

  // ---------- 제출·수정·삭제 ----------
  function submit() {
    if (!ready || sending) return;
    if (!String(local.data.goal || "").trim()) { toast("가지고 싶은 것을 먼저 써 주세요"); $("ft-goal").focus(); return; }
    if (post && post.rev === local.at) { editing = false; buttons(); return; } // 고친 것 없이 다시 누름
    if (!loaded) { load().then(submit, offline); return; }
    sending = true; buttons();
    save().then(function (ok) {
      if (!ok) throw new Error("임시저장 실패");
      return fs.getDoc(fs.doc(db, "users", me.uid)); // 글에 붙는 학번·이름은 users 문서와 같아야 해요(보안 규칙)
    }).then(function (u) {
      var p = u.data(), rev = local.at, d = { sid: p.sid, name: p.name, year: p.year || 0, json: JSON.stringify(local.data), rev: rev, time: fs.serverTimestamp() };
      var ref = fs.doc(db, "futures", me.uid);
      return fs.getDoc(ref).then(function (s) {
        if (s.exists()) return fs.updateDoc(ref, d);
        d.likes = 0; return fs.setDoc(ref, d);
      }).then(function () { post = { rev: rev }; });
    }).then(function () {
      sending = false; editing = false; buttons(); toast("제출했어요! 이제 게시판에 보여요");
      if (form.getBoundingClientRect().top < 0) form.scrollIntoView();
    }, function (e) { console.warn(e); sending = false; buttons(); toast("제출하지 못했어요. 다시 눌러 주세요"); });
  }
  function edit() { editing = true; buttons(); form.scrollIntoView({ block: "nearest" }); $("ft-goal").focus(); }
  function removeMine() {
    if (!ready || !confirm("내가 쓴 미래를 모두 삭제할까요?\n게시판에서도 없어지고, 되돌릴 수 없어요.")) return;
    // 게시판에서 먼저 지우고, 쓰던 글은 빈 내용으로 덮어써요(저장 문서 자체는 보안 규칙상 선생님만 지울 수 있어요)
    (post ? fs.deleteDoc(fs.doc(db, "futurePass", me.uid)).then(function () { return fs.deleteDoc(fs.doc(db, "futures", me.uid)); }) : Promise.resolve()).then(function () {
      post = null; passOf = 0; editing = false; local.data = {}; touch(); fill(); buttons();
      if (!loaded) { offline("삭제한 것을 아직 계정에 못 보냄"); return; }
      return save().then(function (ok) { if (ok) toast("삭제했어요"); });
    }).catch(function (e) { console.warn(e); toast("삭제하지 못했어요. 다시 눌러 주세요"); });
  }
  $("ft-save").addEventListener("click", saveNow);
  $("ft-send").addEventListener("click", submit);
  $("ft-edit").addEventListener("click", edit);
  $("ft-del").addEventListener("click", removeMine);
  $("ft-print").addEventListener("click", function () { window.print(); });
  document.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); saveNow(); }
  });
  // 다른 화면으로 넘어갈 때 아직 못 보낸 글을 바로 보내요
  document.addEventListener("visibilitychange", function () { if (document.hidden && loaded && local.dirty) save(); });
  window.addEventListener("resize", growAll);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(growAll);

  // ---------- 시작 ----------
  window.siteAuth.ready.then(function (a) {
    var p = a.profile;
    me = { uid: a.user.uid, sid: p.sid, name: p.name, year: p.year || 0, admin: false };
    $("ft-who").textContent = [p.year ? p.year + "학년도" : "", p.sid, p.name].filter(Boolean).join(" ");
    var draft = load().catch(function (e) { fill(); offline(e); });
    return import(window.siteAuth.sdkBase + "firebase-firestore.js").then(function (m) {
      fs = m; db = fs.getFirestore(a.app);
      return Promise.all([draft, watchMine(), fs.getDoc(fs.doc(db, "admins", me.uid)).then(function (s) { me.admin = s.exists(); }, function (e) { console.warn(e); })]);
    }).then(function () {
      form.inert = false; ready = true; buttons();
      if (me.admin) document.querySelectorAll("[data-teacher]").forEach(function (el) { el.hidden = false; });
      watchBoard();
    });
  }).catch(function (e) { console.warn(e); boardFailed(e); });

  // 내가 제출한 글과 통과 (바로바로 바뀌어요)
  function watchMine() {
    return new Promise(function (done) {
      fs.onSnapshot(fs.doc(db, "futures", me.uid), function (s) {
        post = s.exists() ? { rev: s.data().rev } : null;
        if (ready) buttons();
        done();
      }, function (e) { console.warn(e); done(); });
      var first = true;
      fs.onSnapshot(fs.doc(db, "futurePass", me.uid), function (s) {
        var was = passOf; passOf = s.exists() ? s.data().of : 0;
        if (!first && passOf && passOf !== was && !me.admin) toast("선생님이 통과시켰어요!");
        first = false;
        if (ready) { buttons(); draw(); }
      }, function (e) { console.warn(e); });
    });
  }

  // ---------- 게시판 ----------
  var posts = [], passes = {}, opened = {}, all = false, // opened = 하나씩 펼치거나 접은 글, all = 모두 펼치기
     liked = store.get("future:liked", {}), yearPicked = false;
  function boardFailed(e) {
    console.warn(e);
    $("ft-msg").classList.add("bad");
    $("ft-msg").textContent = me && me.admin && /permission/i.test(e.code || "") ? "새 보안 규칙을 Firebase에 게시해 주세요." : "게시판을 불러오지 못했어요. 새로고침해 주세요.";
  }
  function watchBoard() {
    fs.onSnapshot(fs.query(fs.collection(db, "futures"), fs.orderBy("time", "desc"), fs.limit(500)), function (snap) {
      posts = snap.docs.map(function (d) {
        var v = d.data({ serverTimestamps: "estimate" }), data = {};
        try { data = JSON.parse(v.json) || {}; } catch (e) { console.warn(e); }
        return { id: d.id, sid: String(v.sid || ""), name: v.name || "", year: v.year || 0, rev: v.rev, likes: v.likes || 0, time: v.time ? v.time.toMillis() : Date.now(), data: data };
      });
      $("ft-msg").textContent = ""; $("ft-msg").classList.remove("bad");
      fillYears(); fillClasses(); draw(); drawMissing();
    }, boardFailed);
    if (me.admin) fs.onSnapshot(fs.collection(db, "futurePass"), function (snap) {
      passes = {}; snap.docs.forEach(function (d) { passes[d.id] = d.data().of; }); draw();
    }, boardFailed);
  }
  function passed(d) { return (me.admin ? passes[d.id] : d.id === me.uid ? passOf : 0) === d.rev; }
  function again(d) { return me.admin && !!passes[d.id] && !passed(d); }
  function options(sel, first, list, name) {
    var cur = sel.value;
    sel.innerHTML = '<option value="">' + first + "</option>" + list.map(function (v) { return '<option value="' + esc(v) + '">' + esc(name(v)) + "</option>"; }).join("");
    sel.value = list.indexOf(cur) >= 0 ? cur : "";
  }
  function fillYears() {
    var now = new Date(), cur = me.year || now.getFullYear() - (now.getMonth() < 2 ? 1 : 0), ys = {};
    ys[Math.max(2026, cur)] = 1;
    posts.forEach(function (d) { if (d.year) ys[d.year] = 1; });
    options($("ft-year"), "전체 학년도", Object.keys(ys).sort().reverse(), function (y) { return y + "학년도"; });
    if (!yearPicked) $("ft-year").value = String(Math.max(2026, cur));
  }
  // 반: 학번 5자리면 첫 자리 = 학년, 다음 두 자리 = 반 (관리 화면과 같아요)
  function classOf(sid) { return /^[0-9]{5}$/.test(sid) ? sid[0] + "학년 " + Number(sid.slice(1, 3)) + "반" : "반 모름"; }
  function fillClasses() {
    var cs = posts.map(function (d) { return classOf(d.sid); }).concat(students.map(function (s) { return classOf(s.sid); }));
    options($("ft-class"), "모든 반", cs.filter(function (c, i) { return cs.indexOf(c) === i; }).sort(function (a, b) { return a.localeCompare(b, "ko", { numeric: true }); }), String);
  }
  function when(t) { var d = new Date(t); return (d.getMonth() + 1) + "월 " + d.getDate() + "일"; }
  function item(name, v) { return v && String(v).trim() ? "<dt>" + name + "</dt><dd>" + esc(v) + "</dd>" : ""; }
  function full(d) {
    return "<dl>" + item("왜 가지고 싶을까", d.why) + '</dl><div class="ft-road">' + SCENES.map(function (name, i) {
      var s = "s" + (i + 1) + "_";
      if (!["when", "do", "see", "hear", "feel"].some(function (k) { return String(d[s + k] || "").trim(); })) return ""; // 안 쓴 장면은 빼요
      return '<section class="ft-scene"><h4>' + esc(name) + "</h4><dl>" + item("언제쯤", d[s + "when"]) +
        ASKS.map(function (k) { return item(k[1], d[s + k[0]]); }).join("") + "</dl></section>";
    }).join("") + "</div>";
  }
  function shown() {
    var y = $("ft-year").value, c = $("ft-class").value, f = $("ft-passed").value, q = $("ft-search").value.replace(/\s/g, "").toLowerCase(), only = $("ft-only").checked;
    var list = posts.filter(function (d) {
      return (!only || d.id === me.uid) && (!y || String(d.year) === y) && (!c || classOf(d.sid) === c) &&
        (!f || (f === "yes") === passed(d)) && (!q || (d.sid + d.name).replace(/\s/g, "").toLowerCase().indexOf(q) >= 0);
    });
    if ($("ft-sort").value === "like") list.sort(function (a, b) { return b.likes - a.likes || b.time - a.time; });
    return list;
  }
  function isOpen(id) { return id in opened ? opened[id] : all; }
  function draw() {
    if (!me) return;
    var list = shown(), hold = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset : {};
    var back = hold.act ? '[data-act="' + hold.act + '"][data-id="' + hold.id + '"]' : "";
    $("ft-count").textContent = "(" + list.length + "개)";
    $("ft-list").innerHTML = list.map(function (d) {
      var mine = d.id === me.uid, ok = passed(d), open = isOpen(d.id);
      function btn(act, text, more) { return '<button type="button" data-act="' + act + '" data-id="' + esc(d.id) + '"' + (more || "") + ">" + text + "</button>"; }
      return '<article class="note' + (open ? " open" : "") + (ok ? " ok" : "") + '"><div class="ft-body" data-act="open" data-id="' + esc(d.id) + '">' +
        "<h3>" + esc(d.data.goal) + '</h3><p class="meta">' + (ok ? '<span class="tag ok">통과</span>' : again(d) ? '<span class="tag">통과 뒤에 고침</span>' : "") + (mine ? '<span class="tag">내 글</span>' : "") +
        "<b>" + esc(d.sid + " " + d.name) + "</b> · " + when(d.time) + "</p>" +
        (d.data.why ? '<p class="ft-short">' + esc(d.data.why) + "</p>" : "") + (open ? '<div class="ft-full">' + full(d.data) + "</div>" : "") + "</div>" +
        '<div class="ft-acts">' + btn("open", open ? "접기" : "펼치기", ' aria-expanded="' + open + '"') +
        btn("like", "응원해요 " + d.likes, ' aria-pressed="' + !!liked[d.id] + '"') +
        (me.admin ? (ok ? btn("unpass", "통과 취소") : btn("pass", "통과시키기", ' class="ft-okbtn"')) : "") +
        (mine ? btn("edit", "수정") : "") + (mine || me.admin ? btn("del", "삭제") : "") + "</div></article>";
    }).join("") || '<p class="empty"><span class="e">🐣</span>아직 제출한 글이 없어요. 첫 번째로 미래를 그려 보세요!</p>';
    var el = back && $("ft-list").querySelector("button" + back); if (el) el.focus();
  }
  function fail(e) { console.warn(e); toast("저장하지 못했어요. 다시 눌러 주세요"); }
  $("ft-list").addEventListener("click", function (e) {
    var b = e.target.closest("[data-act]"); if (!b || String(getSelection())) return;
    var id = b.dataset.id, act = b.dataset.act, d = posts.filter(function (x) { return x.id === id; })[0]; if (!d) return;
    if (act === "open") { opened[id] = !isOpen(id); draw(); }
    if (act === "edit") edit();
    if (act === "del" && id === me.uid) removeMine();
    else if (act === "del" && confirm(d.sid + " " + d.name + " 학생의 글을 게시판에서 지울까요?\n학생이 쓰던 글은 학생 계정에 남아 있어요.")) {
      fs.deleteDoc(fs.doc(db, "futures", id)).then(function () { return fs.deleteDoc(fs.doc(db, "futurePass", id)); }).then(function () { toast("지웠어요"); }, fail);
    }
    // 지금 화면에서 읽은 글(rev)에만 통과를 붙여요. 그사이 학생이 고쳐서 냈으면 다시 봐야 해요
    if (act === "pass") fs.setDoc(fs.doc(db, "futurePass", id), { of: d.rev, at: fs.serverTimestamp() }).then(function () { toast(d.name + " 학생 글을 통과시켰어요"); }, fail);
    if (act === "unpass") fs.deleteDoc(fs.doc(db, "futurePass", id)).then(function () { toast("통과를 취소했어요"); }, fail);
    if (act === "like") {
      if (liked[id]) { toast("이미 응원했어요"); return; }
      liked[id] = 1; store.set("future:liked", liked); draw();
      fs.updateDoc(fs.doc(db, "futures", id), { likes: fs.increment(1) }).catch(function (x) { delete liked[id]; store.set("future:liked", liked); draw(); fail(x); });
    }
  });
  ["ft-only", "ft-class", "ft-passed", "ft-sort"].forEach(function (id) { $(id).addEventListener("change", function () { draw(); drawMissing(); }); });
  $("ft-year").addEventListener("change", function () { yearPicked = true; draw(); drawMissing(); });
  $("ft-search").addEventListener("input", draw);
  $("ft-all").addEventListener("click", function () {
    all = !all; opened = {}; draw();
    this.textContent = all ? "모두 접기" : "모두 펼치기"; this.setAttribute("aria-pressed", String(all));
  });

  // 선생님: 아직 제출하지 않은 학생
  var students = [], asked = "";
  function drawMissing() {
    if (!me.admin) return;
    var y = $("ft-year").value, box = $("ft-not");
    if (y && asked !== y) {
      asked = y; students = [];
      fs.getDocs(fs.query(fs.collection(db, "users"), fs.where("year", "==", +y))).then(function (snap) {
        if (asked !== y) return;
        students = snap.docs.map(function (d) { return { id: d.id, sid: String(d.data().sid || ""), name: d.data().name || "" }; })
          .sort(function (a, b) { return a.sid.localeCompare(b.sid, "ko", { numeric: true }); });
        fillClasses(); drawMissing();
      }).catch(function (e) { console.warn(e); asked = ""; });
    }
    var c = $("ft-class").value, not = !y ? [] : students.filter(function (s) { return (!c || classOf(s.sid) === c) && !posts.some(function (d) { return d.id === s.id; }); });
    box.hidden = !not.length;
    box.querySelector("summary").textContent = "아직 제출하지 않은 학생 " + not.length + "명";
    box.querySelector("p").textContent = not.map(function (s) { return s.sid + " " + s.name; }).join(", ");
  }
})();
