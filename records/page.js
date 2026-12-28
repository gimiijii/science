// 😣 불편함 기록소: 모두가 같이 보는 불편함 게시판
// - 로그인은 사이트 공통 ../assets/auth.js 가 해요. 여기서는 window.siteAuth.ready 로
//   { app, user, profile: { sid, name } } 를 받아서 Firestore(같은 Firebase 앱)를 써요.
// - 글은 Cloud Firestore "discomforts" {sid, name, title, place, level, why, who, now, want, hmw, likes, time}.
//   who 누가·언제, now(지금은 어떻게, 사용자 요청으로 칸은 뺐지만 예전 값은 그대로 둠), want 어떻게 되면 좋을까, hmw 해결 질문(자동 초안 → 학생이 고침). 예전 글엔 없어요.
// - 글은 학번에 묶여 있어서, 계정을 지우고 같은 학번으로 다시 가입해도 예전 글을 지울 수 있어요.
// - 선생님(관리자, Firestore admins/{uid} 문서가 있는 계정)은 모든 글을 지울 수 있어요.
// - 선생님 피드백은 "discomfortFeedback/{글 id}" {sid, name, year, title, text, status, at, reAt}.
//   선생님과 글쓴이만 읽어요. status: feedback(고쳐 오도록 되돌려 보냄) → 학생이 고쳐서 다시 올리면
//   resubmitted → 선생님이 approved(통과) 또는 다시 feedback. 학생은 되돌아온 글만 고칠 수 있어요.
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
  var fbs = {};     // 글 id → 선생님 피드백
  var editing = null; // 고치고 있는 글 id
  var fbFilter = $("rc-fbf");
  var picked = {};    // 선생님이 체크한 글 id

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
    $("rc-me").innerHTML = "<b>" + esc(sid + " " + me.name) + "</b>(으)로 쓰고 있어요.";
    setStatus("게시판을 불러오는 중이에요…");
    import(SDK + "firebase-firestore.js").then(function (m) {
      fs = m;
      db = fs.getFirestore(a.app);
      // 글에 붙는 이름은 Firestore users/{uid}의 이름과 같아야 해요(보안 규칙).
      var pUser = fs.getDoc(fs.doc(db, "users", a.user.uid)).then(function (snap) {
        if (snap.exists() && snap.data().name) {
          me.name = snap.data().name;
          if (snap.data().sid) me.sid = sid = snap.data().sid;
          me.year = Number(snap.data().year) || 0;
          if (me.year && !yearPicked) { fillYears(); yearSel.value = String(me.year); draw(); }
          $("rc-me").innerHTML = "<b>" + esc(sid + " " + me.name) + "</b>(으)로 쓰고 있어요." + (me.admin ? " <span class=\"tag rc-mine\">선생님</span>" : "");
        }
      }).catch(function () {});
      var pAdmin = fs.getDoc(fs.doc(db, "admins", a.user.uid)).then(function (snap) {
        if (snap.exists()) { me.admin = true; $("rc-excel").hidden = false; fbFilter.hidden = false; $("rc-bulk").hidden = false; $("rc-me").innerHTML += " <span class=\"tag rc-mine\">선생님</span>"; draw(); }
      }).catch(function () {});
      Promise.all([pUser, pAdmin]).then(listenFeedback);
      var q = fs.query(fs.collection(db, "discomforts"), fs.orderBy("time", "desc"), fs.limit(300));
      fs.onSnapshot(q, function (snap) {
        items = snap.docs.map(function (d) {
          var v = d.data();
          return { id: d.id, year: Number(v.year) || 0, sid: v.sid || "", name: v.name || "", title: v.title || "", place: v.place || "기타", level: v.level || 2, why: v.why || "", who: v.who || "", now: v.now || "", want: v.want || "", hmw: v.hmw || "", likes: v.likes || 0, time: v.time ? v.time.toMillis() : Date.now(), edited: !!v.editedAt, hidden: !!v.hidden };
        }).filter(function (x) { return !x.hidden; });
        setStatus("");
        fillYears();
        draw();
      }, function (err) {
        console.warn(err);
        setStatus("게시판을 불러오지 못했어요. 새로고침해 주세요.", true);
      });
    }).catch(function (err) {
      console.warn(err);
      setStatus("게시판을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.", true);
    });
  }

  // ---------- 선생님 피드백 불러오기 (선생님: 모두, 학생: 내 글 것만) ----------
  function listenFeedback() {
    var col = fs.collection(db, "discomfortFeedback");
    var q = me.admin ? col : fs.query(col, fs.where("sid", "==", me.sid), fs.where("year", "==", me.year || 0));
    fs.onSnapshot(q, function (snap) {
      var was = fbs; fbs = {};
      snap.docs.forEach(function (d) { fbs[d.id] = d.data(); });
      if (!me.admin) Object.keys(fbs).forEach(function (id) {
        var f = fbs[id], o = was[id];
        if (o && o.status !== f.status && f.status !== "resubmitted") toast(f.status === "approved" ? "선생님이 통과시켰어요!" : "선생님이 글을 되돌려 보냈어요!");
      });
      draw();
    }, function (err) { console.warn(err); });
  }
  var fbLabel = { feedback: "↩️ 되돌려 보냄", resubmitted: "다시 올림", approved: "✅ 통과" };
  function fbBox(d, f, mine) {
    var head = f.status === "approved" ? (mine ? "✅ 통과! 잘했어요" : "✅ 통과")
      : f.status === "resubmitted" ? (mine ? "다시 올림 · 선생님 확인 중" : "학생이 고쳐서 다시 올림")
      : (mine ? "↩️ 선생님이 되돌려 보냈어요" : "↩️ 되돌려 보냄");
    return '<div class="rc-fbbox rc-fb-' + esc(f.status) + '"><b>' + head + "</b>" +
      (f.text ? ' <span>💬 ' + esc(f.text) + "</span>" : "") + "</div>";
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
    var f = filter.value, y = yearSel.value, s = me && me.admin ? fbFilter.value : "", mineOnly = $("rc-mineonly").checked;
    return items.filter(function (d) {
      var st = fbs[d.id] ? fbs[d.id].status : "none";
      return (!mineOnly || isMine(d)) && (!f || d.place === f) && (!y || String(d.year || "") === y) && (!s || st === s);
    });
  }

  function draw() {
    var shown = visible();
    if (sort.value === "like") shown = shown.slice().sort(function (a, b) { return b.likes - a.likes || b.time - a.time; });
    $("rc-count").textContent = "(" + shown.length + "개)";
    lastShown = shown;
    drawBulk();
    if (!shown.length) {
      list.innerHTML = '<p class="empty"><span class="e">🐣</span>아직 글이 없어요. 첫 불편함을 올려 보세요!</p>';
      return;
    }
    list.innerHTML = shown.map(function (d) {
      var mine = isMine(d), f = fbs[d.id], admin = !!(me && me.admin && db);
      return '<article class="note' + (opened[d.id] ? " rc-expanded" : "") + (editing === d.id ? " rc-editing" : "") + (picked[d.id] ? " rc-picked" : "") + '">' +
        (admin ? '<input type="checkbox" class="rc-pick" data-pick="' + esc(d.id) + '" aria-label="이 글 고르기"' + (picked[d.id] ? " checked" : "") + ">" : "") +
        cardBody(d, f, mine, admin) +
        '<div class="rc-acts">' +
        '<button type="button" data-like="' + esc(d.id) + '" aria-pressed="' + (liked[d.id] ? "true" : "false") + '" title="나도 불편해요!">나도 ' + (d.likes || 0) + "</button>" +
        (admin || (mine && f && f.status === "feedback") ? "" : '<button type="button" data-explore="' + esc(d.id) + '" title="이 불편함으로 탐구 질문 만들기">탐구</button>') +
        (admin ? '<button type="button" class="rc-fbbtn" data-fb="' + esc(d.id) + '">피드백</button>' : "") +
        (mine && !admin && db ? '<button type="button" class="rc-editbtn' + (f && f.status === "feedback" ? " rc-editneed" : "") + '" data-edit="' + esc(d.id) + '" title="' + (f && f.status === "feedback" ? "피드백을 읽고 고쳐서 다시 올리기" : "내 글 고치기") + '">고치기</button>' : "") +
        (mine || (me && me.admin) ? '<button type="button" class="rc-del" data-del="' + esc(d.id) + '" title="지우기" aria-label="지우기">🗑️</button>' : "") +
        "</div></article>";
    }).join("");
  }
  filter.addEventListener("change", draw);
  fbFilter.addEventListener("change", draw);
  $("rc-mineonly").addEventListener("change", function () { yearPicked = true; if (this.checked) yearSel.value = ""; draw(); });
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
      who: String(fd.get("who") || "").trim().slice(0, 200),
      want: String(fd.get("want") || "").trim().slice(0, 200),
      hmw: String(fd.get("hmw") || "").trim().slice(0, 300),
      likes: 0
    };
    if (!d.title) return;
    if (!d.hmw) d.hmw = makeHmw();
    var btn = $("rc-send"); btn.disabled = true;
    if (editing && db) { resubmit(editing, d, btn); return; }
    function done() {
      clearForm();
      btn.disabled = false; draw(); toast("올렸어요! 🐥");
    }
    if (!db) {
      d.id = "L" + Date.now(); d.time = Date.now();
      items.unshift(d); store.set("records:local", items); done();
      return;
    }
    d.time = fs.serverTimestamp();
    fs.addDoc(fs.collection(db, "discomforts"), d).catch(function (err) {
      // 새 규칙을 게시하기 전에는 새 칸(who·now·want·hmw)을 못 받아요. 그럴 땐 예전 칸만 올려요.
      if (!err || err.code !== "permission-denied") throw err;
      var old = {}; ["sid", "name", "year", "title", "place", "level", "why", "likes", "time"].forEach(function (k) { old[k] = d[k]; });
      return fs.addDoc(fs.collection(db, "discomforts"), old);
    }).then(done).catch(function (err) {
      console.warn(err); btn.disabled = false; toast("올리지 못했어요. 다시 해 볼까요?");
    });
  });

  // ---------- 학생: 되돌아온 글 고쳐서 다시 올리기 ----------
  function startEdit(id) {
    var d = items.filter(function (x) { return x.id === id; })[0]; if (!d) return;
    editing = id;
    form.title.value = d.title; form.why.value = d.why;
    form.who.value = d.who; form.want.value = d.want; form.hmw.value = d.hmw;
    hmwEdited = !!d.hmw && d.hmw !== makeHmw();
    var p = form.querySelector('input[name=place][value="' + d.place + '"]'); if (p) p.checked = true;
    var l = form.querySelector('input[name=level][value="' + d.level + '"]'); if (l) l.checked = true;
    $("rc-formh").textContent = "글 고쳐 쓰기";
    $("rc-send").textContent = "고쳐서 다시 올리기 🔁";
    $("rc-cancel").hidden = false;
    var f = fbs[id];
    $("rc-edfb").hidden = !(f && f.text);
    $("rc-edfb").textContent = f && f.text ? "선생님 피드백: " + f.text : "";
    draw();
    form.scrollIntoView({ behavior: "smooth", block: "start" });
    form.title.focus();
  }
  function stopEdit() {
    editing = null;
    clearForm();
    $("rc-formh").textContent = "불편함 적기";
    $("rc-send").textContent = "올리기 🐥";
    $("rc-cancel").hidden = true; $("rc-edfb").hidden = true;
    draw();
  }
  $("rc-cancel").addEventListener("click", stopEdit);
  function resubmit(id, d, btn) {
    var old = items.filter(function (x) { return x.id === id; })[0];
    var back = fbs[id] && fbs[id].status === "feedback";
    if (old && ["title", "why", "who", "want", "hmw", "place"].every(function (k) { return old[k] === d[k]; }) && Number(old.level) === d.level) {
      btn.disabled = false; toast(back ? "고친 곳이 없어요. 피드백을 보고 고친 다음 올려 주세요 ✏️" : "고친 곳이 없어요 ✏️"); return;
    }
    var b = fs.writeBatch(db);
    b.update(fs.doc(db, "discomforts", id), { title: d.title, place: d.place, level: d.level, why: d.why, who: d.who, want: d.want, hmw: d.hmw, editedAt: fs.serverTimestamp() });
    if (back) b.update(fs.doc(db, "discomfortFeedback", id), { status: "resubmitted", reAt: fs.serverTimestamp() });
    b.commit().then(function () { btn.disabled = false; stopEdit(); toast(back ? "고쳐서 다시 올렸어요! 🐥" : "고쳤어요! 🐥"); }).catch(function (err) {
      console.warn(err); btn.disabled = false; toast("다시 올리지 못했어요. 새로고침하고 다시 해 볼까요?");
    });
  }

  // ---------- 선생님: 체크해서 한 번에 통과 ----------
  var lastShown = [];
  function drawBulk() {
    if (!me || !me.admin) return;
    var ids = Object.keys(picked).filter(function (id) { return picked[id]; });
    var vis = lastShown.map(function (d) { return d.id; });
    var all = $("rc-all");
    var on = vis.filter(function (id) { return picked[id]; }).length;
    all.checked = vis.length > 0 && on === vis.length;
    all.indeterminate = on > 0 && on < vis.length;
    $("rc-pcount").textContent = ids.length ? ids.length + "개 골랐어요" : "통과시킬 글을 체크해 주세요";
    $("rc-bulkok").disabled = !ids.length;
    $("rc-unpick").hidden = !ids.length;
  }
  list.addEventListener("change", function (e) {
    var c = e.target.closest("[data-pick]"); if (!c) return;
    if (c.checked) picked[c.dataset.pick] = 1; else delete picked[c.dataset.pick];
    c.closest(".note").classList.toggle("rc-picked", c.checked);
    drawBulk();
  });
  $("rc-all").addEventListener("change", function () {
    var on = this.checked;
    lastShown.forEach(function (d) { if (on) picked[d.id] = 1; else delete picked[d.id]; });
    draw();
  });
  $("rc-unpick").addEventListener("click", function () { picked = {}; draw(); });
  $("rc-bulkok").addEventListener("click", function () {
    var list2 = items.filter(function (d) { return picked[d.id]; });
    var todo = list2.filter(function (d) { return !fbs[d.id] || fbs[d.id].status !== "approved"; });
    var skip = list2.length - todo.length;
    if (!todo.length) { toast("고른 글은 이미 모두 통과했어요 ✅"); picked = {}; draw(); return; }
    var back = todo.filter(function (d) { return fbs[d.id] && fbs[d.id].status === "feedback"; }).length;
    var msg = todo.length + "개 글을 통과시킬까요?" + (skip ? "\n(이미 통과한 " + skip + "개는 빼요)" : "") +
      (back ? "\n\n⚠️ 이 중 " + back + "개는 고쳐 오라고 되돌려 보낸 뒤 학생이 아직 안 고친 글이에요. 같이 통과시켜요. 적어 둔 피드백 글은 그대로 남아요." : "");
    if (!confirm(msg)) return;
    var btn = $("rc-bulkok"); btn.disabled = true;
    Promise.all(todo.map(function (d) {
      var old = fbs[d.id];
      return fs.setDoc(fs.doc(db, "discomfortFeedback", d.id), {
        sid: d.sid, name: d.name, year: d.year || 0, title: d.title, text: old && old.text ? old.text : "", status: "approved", at: fs.serverTimestamp()
      }).then(function () { delete picked[d.id]; return true; }, function (err) { console.warn(err); return false; });
    })).then(function (r) {
      var ok = r.filter(Boolean).length;
      if (ok === r.length) picked = {};
      btn.disabled = false; draw();
      toast(ok === r.length ? ok + "개를 통과시켰어요! 🎉" : "😢 " + (r.length - ok) + "개는 통과시키지 못했어요. 다시 해 볼까요?");
    });
  });

  // ---------- 글 크게 보기 (카드는 모두 같은 크기라 긴 글은 여기서 다 봐요) ----------
  var opened = {}; // 펼친 카드 id
  function cardBody(d, f, mine, admin) {
    var open = !!opened[d.id];
    var passed = f && (mine || admin) && f.status === "approved";
    var head = '<div class="rc-body" data-view="' + esc(d.id) + '" title="' + (open ? "눌러서 접기" : "눌러서 펼치기") + '">' +
      (passed ? '<span class="rc-passed">✅ 통과</span>' : "") +
      "<h3>" + (faces[d.level] || "😣") + " " + esc(d.title) + "</h3>" +
      '<p class="meta"><span class="tag">' + esc(d.place) + "</span>" +
      (d.year ? '<span class="tag">' + d.year + "</span>" : "") +
      (mine ? '<span class="tag rc-mine">내 글</span>' : "") +
      '<span class="rc-who">' + esc((d.sid ? d.sid + " " : "") + (d.name || "")) + "</span> · " + when(d.time) + (d.edited ? " · 고침" : "") + "</p>";
    // 통과한 글은 맨 위 초록 표시로 보여 주고, 아래 상자는 펼쳤을 때 선생님 말이 있을 때만
    var fb = f && (mine || admin) && (!passed || (open && f.text)) ? fbBox(d, f, mine && !admin) : "";
    if (!open) return head +
      (d.hmw ? '<p class="rc-why rc-hmw"><b>해결 질문</b> ' + esc(d.hmw) + "</p>" : d.why ? '<p class="rc-why"><b>왜?</b> ' + esc(d.why) + "</p>" : "") +
      fb + openBtn(d) + "</div>";
    return head + '<dl class="rc-vlist">' +
      (d.who ? "<div><dt>누가, 언제?</dt><dd>" + esc(d.who) + "</dd></div>" : "") +
      (d.why ? "<div><dt>왜 그런 일이 생길까?</dt><dd>" + esc(d.why) + "</dd></div>" : "") +
      (d.want ? "<div><dt>어떻게 되면 좋을까?</dt><dd>" + esc(d.want) + "</dd></div>" : "") + "</dl>" +
      (d.hmw ? '<p class="rc-vhmw"><b>' + esc(d.hmw) + "</b></p>" : "") +
      fb + openBtn(d) + (mine && !admin && f && f.status === "feedback" ? '<p class="rc-fbhow">피드백을 읽고 고치기를 눌러 글을 고친 다음 다시 올려 주세요.</p>' : "") + "</div>";
  }
  function openBtn(d) {
    return '<button type="button" class="rc-open" data-open="' + esc(d.id) + '" aria-expanded="' + (opened[d.id] ? "true" : "false") + '" title="' + (opened[d.id] ? "접기" : "펼치기") + '" aria-label="' + (opened[d.id] ? "접기" : "펼치기") + '"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="' + (opened[d.id] ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6") + '"/></svg></button>';
  }
  function toggleOpen(id) { if (opened[id]) delete opened[id]; else opened[id] = 1; draw(); }

  // ---------- 선생님: 피드백 보내기 ----------
  var fbDlg = $("rc-fbdlg"), fbText = $("rc-fbtext"), fbCur = null;
  function openFb(id) {
    var d = items.filter(function (x) { return x.id === id; })[0]; if (!d) return;
    fbCur = d;
    var f = fbs[id];
    $("rc-fbsrc").innerHTML = "<b>" + esc((d.sid ? d.sid + " " : "") + d.name) + "</b> · " + (faces[d.level] || "😣") + " " + esc(d.title) +
      (d.why ? '<br><span class="meta">왜? ' + esc(d.why) + "</span>" : "");
    $("rc-fbold").hidden = !f;
    $("rc-fbold").textContent = f ? "지난 피드백 (" + (fbLabel[f.status] || "") + "): " + (f.text || "(글 없음)") : "";
    fbText.value = "";
    if (fbDlg.showModal) fbDlg.showModal(); else fbDlg.setAttribute("open", "");
    fbText.focus();
  }
  function closeFb() { fbDlg.close ? fbDlg.close() : fbDlg.removeAttribute("open"); }
  fbDlg.querySelector(".rc-quick").addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    fbText.value = (fbText.value.trim() ? fbText.value.trim() + " " : "") + b.textContent; fbText.focus();
  });
  function sendFb(st) {
    var d = fbCur; if (!d || !db) return;
    var text = fbText.value.trim().slice(0, 500);
    if (st === "feedback" && !text) { toast("어디를 고치면 좋을지 피드백을 적어 주세요 ✏️"); fbText.focus(); return; }
    fs.setDoc(fs.doc(db, "discomfortFeedback", d.id), {
      sid: d.sid, name: d.name, year: d.year || 0, title: d.title, text: text, status: st, at: fs.serverTimestamp()
    }).then(function () {
      closeFb(); toast(st === "approved" ? "통과시켰어요! 🎉" : "학생에게 되돌려 보냈어요 ↩️");
    }).catch(function (err) { console.warn(err); toast("보내지 못했어요. 다시 해 볼까요?"); });
  }
  $("rc-fbsend").addEventListener("click", function () { sendFb("feedback"); });
  $("rc-fbok").addEventListener("click", function () { sendFb("approved"); });

  // ---------- 해결 질문 자동 초안 ----------
  // "누가·언제"와 "어떻게 되면 좋을까"를 이어서 "어떻게 하면 ~ 할 수 있을까?"를 만들어요. 학생이 고치면 더는 안 바꿔요.
  var hmwEdited = false;
  function eul(w) { var c = w.charCodeAt(w.length - 1); if (c < 0xac00 || c > 0xd7a3) return "을(를)"; return (c - 0xac00) % 28 ? "을" : "를"; }
  function makeHmw() {
    var who = form.who.value.trim().replace(/[.!?~]+$/, ""), want = form.want.value.trim().replace(/[.!?~]+$/, "");
    if (!who || !want) return "";
    var m = want.match(/^(.*?)(으)?면(\s*좋겠(어요|습니다|다|어|네요)?|\s*좋을\s*것\s*같아요)?$/);
    var body;
    if (m && m[1]) {
      var stem = m[1];
      // 지난 일 꼴을 바탕꼴로: 했→하, 됐→되, 졌→지, 왔→오, 짧았→짧, 튀었→튀
      stem = stem.replace(/했$/, "하").replace(/됐$/, "되").replace(/졌$/, "지").replace(/왔$/, "오").replace(/(.)[았었]$/, "$1");
      if (/있$/.test(stem)) body = stem + "을까?";              // 빨리 먹을 수 있 → 있을까?
      else body = stem + "게 할 수 있을까?";                   // 안 떨어지 → 안 떨어지게 할 수 있을까?
    } else {
      body = "\"" + want + "\" 하고 바라는 일을 이룰 수 있을까?";
    }
    return "어떻게 하면 " + who + eul(who) + " 위해 " + body;
  }
  function autoHmw() { if (!hmwEdited) form.hmw.value = makeHmw(); }
  form.who.addEventListener("input", autoHmw);
  form.want.addEventListener("input", autoHmw);
  form.hmw.addEventListener("input", function () { hmwEdited = form.hmw.value.trim() !== "" && form.hmw.value !== makeHmw(); });
  function clearForm() {
    ["title", "who", "why", "want", "hmw"].forEach(function (k) { form[k].value = ""; });
    hmwEdited = false;
  }

  // ---------- 나도! / 탐구해 볼래 / 지우기 ----------
  list.addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (!b) { var v = e.target.closest("[data-view]"); if (v && !window.getSelection().toString()) toggleOpen(v.dataset.view); return; }
    if (b.dataset.like) like(b.dataset.like);
    if (b.dataset.explore) openExplore(b.dataset.explore);
    if (b.dataset.del) del(b.dataset.del);
    if (b.dataset.fb) openFb(b.dataset.fb);
    if (b.dataset.edit) startEdit(b.dataset.edit);
    if (b.dataset.open) toggleOpen(b.dataset.open);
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
    if (editing === id) stopEdit();
    var b = fs.writeBatch(db);
    b.delete(fs.doc(db, "discomforts", id));
    if (fbs[id]) b.delete(fs.doc(db, "discomfortFeedback", id));
    b.commit().then(function () { toast("지웠어요 🗑️"); }).catch(function (err) {
      console.warn(err); toast("지우지 못했어요.");
    });
  }

  // ---------- 선생님: 엑셀로 내려받기 (CSV, 엑셀에서 한글이 안 깨지게 BOM 붙임) ----------
  $("rc-excel").addEventListener("click", function () {
    var rows = visible().slice().sort(function (a, b) { return a.time - b.time; });
    if (!rows.length) { toast("내려받을 글이 없어요"); return; }
    var lv = { 1: "조금", 2: "꽤", 3: "엄청" };
    function cell(v) { v = String(v == null ? "" : v); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }
    function day(t) { var d = new Date(t); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2) + " " + ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2); }
    var lines = [["학년도", "학번", "이름", "무엇이 불편했나요", "어디에서", "얼마나 불편해요", "누가 언제", "왜 그런 일이 생길까", "어떻게 되면 좋을까", "해결 질문", "나도! 수", "쓴 날짜", "피드백 상태", "선생님 피드백"].map(cell).join(",")];
    rows.forEach(function (d) {
      lines.push([d.year || "", d.sid, d.name, d.title, d.place, lv[d.level] || d.level, d.who, d.why, d.want, d.hmw, d.likes || 0, day(d.time), fbs[d.id] ? (fbLabel[fbs[d.id].status] || "").replace(/^\S+ /, "") : "", fbs[d.id] ? fbs[d.id].text : ""].map(cell).join(","));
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
    topicBox.innerHTML = "<h2>내 탐구 주제</h2>" +
      (t.title ? '<p class="meta">불편함: ' + esc(t.title) + "</p>" : "") +
      '<p class="q">' + esc(t.question) + "</p>" +
      '<div class="row no-print"><a class="btn" href="../design/index.html?q=' + encodeURIComponent(t.question) + '">이 질문으로 탐구 설계하기</a>' +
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
      window.siteAuth.ready.then(start).catch(function (err) { console.warn(err); app.hidden = false; setStatus("로그인 정보를 불러오지 못했어요. 새로고침해 주세요.", true); });
    } else if (tries++ < 20) setTimeout(wait, 150);
    else startLocal();
  })();
})();
