// 😣 불편함 기록소: 모두가 같이 보는 불편함 게시판
// - 로그인은 사이트 공통 ../assets/auth.js 가 해요. 여기서는 window.siteAuth.ready 로
//   { app, user, profile: { sid, name } } 를 받아서 Firestore(같은 Firebase 앱)를 써요.
// - 글은 Cloud Firestore "discomforts" {sid, name, title, place, level, why, likes, time}.
// - 글은 학번에 묶여 있어서, 계정을 지우고 같은 학번으로 다시 가입해도 예전 글을 지울 수 있어요.
// - 선생님(관리자, Firestore admins/{uid} 문서가 있는 계정)은 모든 글을 지울 수 있어요.
// - 누가 무엇을 할 수 있는지는 Firestore 보안 규칙이 정해요.
// - window.siteAuth 가 없으면(로그인 파일이 아직 없을 때) 이 기기에만 저장하는 연습 모드예요.
(function () {
  var SDK = "https://www.gstatic.com/firebasejs/13.4.0/";

  var $ = function (id) { return document.getElementById(id); };
  var form = $("rc-form"), list = $("rc-list"), status = $("rc-status");
  var filter = $("rc-filter"), sort = $("rc-sort"), yearSel = $("rc-year");
  var app = $("rc-app");
  var faces = { 1: "😐", 2: "😣", 3: "😫" };
  var items = [];
  var liked = store.get("records:liked", {});
  var db = null, fs = null;
  var me = null; // { sid, name, year, admin }

  function setStatus(msg, warn) { status.textContent = msg; status.classList.toggle("warn", !!warn); }

  // ---------- 연습 모드 (로그인 없음) ----------
  function startLocal() {
    app.hidden = false;
    me = { sid: "", name: "나", year: 0, admin: true };
    $("rc-me").textContent = "연습 모드예요.";
    setStatus("🐣 아직 로그인이 연결되지 않아서, 지금은 이 기기에만 저장돼요.", true);
    items = store.get("records:local", []);
    draw();
  }

  // ---------- 로그인한 학생 ----------
  function start(a) {
    var profile = a.profile || {};
    var sid = profile.sid || (a.user.email || "").split("@")[0];
    me = { sid: sid.replace(/^\d{4}[-_]/, ""), name: profile.name || "", year: Number(profile.year) || 0, admin: false };
    sid = me.sid;
    app.hidden = false;
    $("rc-me").innerHTML = "✏️ <b>" + esc(sid + " " + me.name) + "</b>(으)로 쓰고 있어요.";
    setStatus("게시판을 불러오는 중이에요…");
    import(SDK + "firebase-firestore.js").then(function (m) {
      fs = m;
      db = fs.getFirestore(a.app);
      // 글에 붙는 이름은 Firestore users/{uid}의 이름과 같아야 해요(보안 규칙).
      fs.getDoc(fs.doc(db, "users", a.user.uid)).then(function (snap) {
        if (snap.exists() && snap.data().name) {
          me.name = snap.data().name;
          if (snap.data().sid) me.sid = sid = snap.data().sid;
          me.year = Number(snap.data().year) || 0;
          if (me.year && !yearPicked) { fillYears(); yearSel.value = String(me.year); draw(); }
          $("rc-me").innerHTML = "✏️ <b>" + esc(sid + " " + me.name) + "</b>(으)로 쓰고 있어요." + (me.admin ? " <span class=\"tag rc-mine\">선생님</span>" : "");
        }
      }).catch(function () {});
      fs.getDoc(fs.doc(db, "admins", a.user.uid)).then(function (snap) {
        if (snap.exists()) { me.admin = true; $("rc-excel").hidden = false; $("rc-me").innerHTML += " <span class=\"tag rc-mine\">선생님</span>"; draw(); }
      }).catch(function () {});
      var q = fs.query(fs.collection(db, "discomforts"), fs.orderBy("time", "desc"), fs.limit(300));
      fs.onSnapshot(q, function (snap) {
        items = snap.docs.map(function (d) {
          var v = d.data();
          return { id: d.id, year: Number(v.year) || 0, sid: v.sid || "", name: v.name || "", title: v.title || "", place: v.place || "기타", level: v.level || 2, why: v.why || "", likes: v.likes || 0, time: v.time ? v.time.toMillis() : Date.now(), hidden: !!v.hidden };
        }).filter(function (x) { return !x.hidden; });
        setStatus("");
        fillYears();
        draw();
      }, function (err) {
        console.warn(err);
        setStatus("😢 게시판을 불러오지 못했어요. 새로고침해 주세요.", true);
      });
    }).catch(function (err) {
      console.warn(err);
      setStatus("😢 게시판을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.", true);
    });
  }

  // ---------- 그리기 ----------
  function when(t) {
    var d = new Date(t);
    return (d.getMonth() + 1) + "월 " + d.getDate() + "일";
  }
  function isMine(d) { return !!me && (db ? d.sid === me.sid && (d.year || 0) === (me.year || 0) : true); }

  // ---------- 학년도 고르기 ----------
  var yearPicked = false;
  function fillYears() {
    var ys = {};
    items.forEach(function (d) { if (d.year) ys[d.year] = 1; });
    if (me && me.year) ys[me.year] = 1;
    ys[new Date().getFullYear()] = 1;
    var cur = yearSel.value;
    yearSel.innerHTML = '<option value="">전체 학년도</option>' + Object.keys(ys).sort().reverse().map(function (y) {
      return '<option value="' + y + '">' + y + "학년도</option>";
    }).join("");
    yearSel.value = cur;
    if (!yearPicked && me && me.year) yearSel.value = String(me.year);
  }
  yearSel.addEventListener("change", function () { yearPicked = true; draw(); });
  function visible() {
    var f = filter.value, y = yearSel.value;
    return items.filter(function (d) { return (!f || d.place === f) && (!y || String(d.year || "") === y); });
  }

  function draw() {
    var shown = visible();
    if (sort.value === "like") shown = shown.slice().sort(function (a, b) { return b.likes - a.likes || b.time - a.time; });
    $("rc-count").textContent = "(" + shown.length + "개)";
    if (!shown.length) {
      list.innerHTML = '<p class="empty"><span class="e">🐣</span>아직 글이 없어요. 첫 불편함을 올려 보세요!</p>';
      return;
    }
    list.innerHTML = shown.map(function (d) {
      var mine = isMine(d);
      return '<article class="note">' +
        "<h3>" + (faces[d.level] || "😣") + " " + esc(d.title) + "</h3>" +
        '<p class="meta"><span class="tag">' + esc(d.place) + "</span>" +
        (d.year ? '<span class="tag">' + d.year + "</span>" : "") +
        (mine ? '<span class="tag rc-mine">내 글</span>' : "") +
        '<span class="rc-who">' + esc((d.sid ? d.sid + " " : "") + (d.name || "")) + "</span> · " + when(d.time) + "</p>" +
        (d.why ? "<p><b>왜?</b> " + esc(d.why) + "</p>" : "") +
        '<div class="rc-acts">' +
        '<button type="button" data-like="' + esc(d.id) + '" aria-pressed="' + (liked[d.id] ? "true" : "false") + '">🙋 나도! ' + (d.likes || 0) + "</button>" +
        '<button type="button" data-explore="' + esc(d.id) + '">🔍 탐구해 볼래</button>' +
        (mine || (me && me.admin) ? '<button type="button" class="rc-del" data-del="' + esc(d.id) + '">🗑️ 지우기</button>' : "") +
        "</div></article>";
    }).join("");
  }
  filter.addEventListener("change", draw);
  sort.addEventListener("change", draw);
  $("rc-reload").addEventListener("click", function () { location.reload(); });

  // ---------- 글 올리기 ----------
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (!me) return;
    var fd = new FormData(form);
    var d = {
      sid: me.sid,
      name: me.name,
      year: me.year || 0,
      title: String(fd.get("title") || "").trim().slice(0, 100),
      place: fd.get("place"),
      level: Number(fd.get("level")) || 2,
      why: String(fd.get("why") || "").trim().slice(0, 300),
      likes: 0
    };
    if (!d.title) return;
    var btn = $("rc-send"); btn.disabled = true;
    function done() {
      form.title.value = ""; form.why.value = "";
      btn.disabled = false; draw(); toast("올렸어요! 🐥");
    }
    if (!db) {
      d.id = "L" + Date.now(); d.time = Date.now();
      items.unshift(d); store.set("records:local", items); done();
      return;
    }
    d.time = fs.serverTimestamp();
    fs.addDoc(fs.collection(db, "discomforts"), d).then(done).catch(function (err) {
      console.warn(err); btn.disabled = false; toast("😢 올리지 못했어요. 다시 해 볼까요?");
    });
  });

  // ---------- 나도! / 탐구해 볼래 / 지우기 ----------
  list.addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    if (b.dataset.like) like(b.dataset.like);
    if (b.dataset.explore) openExplore(b.dataset.explore);
    if (b.dataset.del) del(b.dataset.del);
  });
  function like(id) {
    if (liked[id]) { toast("이미 공감했어요 🙋"); return; }
    liked[id] = 1; store.set("records:liked", liked);
    var it = items.filter(function (x) { return x.id === id; })[0];
    if (!db) { if (it) it.likes = (it.likes || 0) + 1; store.set("records:local", items); draw(); return; }
    fs.updateDoc(fs.doc(db, "discomforts", id), { likes: fs.increment(1) }).catch(function (err) {
      console.warn(err); delete liked[id]; store.set("records:liked", liked); draw();
    });
    if (it) { it.likes = (it.likes || 0) + 1; draw(); }
  }
  function del(id) {
    if (!confirm("이 글을 지울까요? 지우면 되돌릴 수 없어요.")) return;
    if (!db) { items = items.filter(function (x) { return x.id !== id; }); store.set("records:local", items); draw(); return; }
    fs.deleteDoc(fs.doc(db, "discomforts", id)).then(function () { toast("지웠어요 🗑️"); }).catch(function (err) {
      console.warn(err); toast("😢 지우지 못했어요.");
    });
  }

  // ---------- 선생님: 엑셀로 내려받기 (CSV, 엑셀에서 한글이 안 깨지게 BOM 붙임) ----------
  $("rc-excel").addEventListener("click", function () {
    var rows = visible().slice().sort(function (a, b) { return a.time - b.time; });
    if (!rows.length) { toast("내려받을 글이 없어요"); return; }
    var lv = { 1: "조금", 2: "꽤", 3: "엄청" };
    function cell(v) { v = String(v == null ? "" : v); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }
    function day(t) { var d = new Date(t); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2) + " " + ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2); }
    var lines = [["학년도", "학번", "이름", "무엇이 불편했나요", "어디에서", "얼마나 불편해요", "왜 불편할까요", "나도! 수", "쓴 날짜"].map(cell).join(",")];
    rows.forEach(function (d) {
      lines.push([d.year || "", d.sid, d.name, d.title, d.place, lv[d.level] || d.level, d.why, d.likes || 0, day(d.time)].map(cell).join(","));
    });
    var blob = new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "불편함기록소_" + (yearSel.value || "전체") + "_" + day(Date.now()).slice(0, 10) + ".csv";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    toast("엑셀 파일을 내려받았어요 📥");
  });

  // ---------- 탐구 질문 만들기 (선택) ----------
  var dlg = $("rc-dialog"), qa = $("rc-a"), qc = $("rc-c"), qq = $("rc-q");
  var current = null, edited = false;
  function josa(w, a, b) { // 받침이 있으면 a, 없으면 b
    var c = w.charCodeAt(w.length - 1);
    if (c < 0xac00 || c > 0xd7a3) return a + "(" + b + ")";
    return (c - 0xac00) % 28 ? a : b;
  }
  function makeQ() {
    var a = qa.value.trim(), c = qc.value.trim();
    if (!a || !c) return "";
    return a + "에 따라 " + c + josa(c, "은", "는") + " 어떻게 달라질까?";
  }
  function openExplore(id) {
    current = items.filter(function (x) { return x.id === id; })[0]; if (!current) return;
    $("rc-src").textContent = (faces[current.level] || "😣") + " " + current.title;
    qa.value = ""; qc.value = ""; qq.value = ""; edited = false;
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
    qa.focus();
  }
  [qa, qc].forEach(function (el) { el.addEventListener("input", function () { if (!edited) qq.value = makeQ(); }); });
  qq.addEventListener("input", function () { edited = qq.value.trim() !== ""; });
  $("rc-pick").addEventListener("click", function () {
    var q = qq.value.trim();
    if (!q) { toast("탐구 질문을 적어 주세요 ✏️"); qq.focus(); return; }
    store.set("records:topic", { id: current ? current.id : "", title: current ? current.title : "", question: q });
    dlg.close ? dlg.close() : dlg.removeAttribute("open");
    drawTopic(); toast("내 탐구 주제로 정했어요! ⭐");
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  // ---------- 내 탐구 주제 ----------
  var topicBox = $("rc-topic");
  function drawTopic() {
    var t = store.get("records:topic", null);
    if (!t || !t.question) { topicBox.hidden = true; return; }
    topicBox.hidden = false;
    topicBox.innerHTML = "<h2>⭐ 내 탐구 주제</h2>" +
      (t.title ? '<p class="meta">불편함: ' + esc(t.title) + "</p>" : "") +
      '<p class="q">' + esc(t.question) + "</p>" +
      '<div class="row no-print"><a class="btn" href="../design/index.html?q=' + encodeURIComponent(t.question) + '">📝 이 질문으로 탐구 설계하기</a>' +
      '<button class="btn ghost small" type="button" id="rc-untopic">주제 지우기</button></div>';
    $("rc-untopic").addEventListener("click", function () {
      if (!confirm("내 탐구 주제를 지울까요?")) return;
      store.set("records:topic", null); drawTopic();
    });
  }
  drawTopic();

  // auth.js 가 늦게 붙을 수도 있어서 잠깐 기다려요.
  var tries = 0;
  (function wait() {
    if (window.siteAuth && window.siteAuth.ready) {
      window.siteAuth.ready.then(start).catch(function (err) { console.warn(err); app.hidden = false; setStatus("😢 로그인 정보를 불러오지 못했어요. 새로고침해 주세요.", true); });
    } else if (tries++ < 20) setTimeout(wait, 150);
    else startLocal();
  })();
})();
