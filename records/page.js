// 😣 불편함 기록소: 우리 반 모두가 같이 보는 불편함 게시판
// 글은 Firebase(Cloud Firestore)의 "discomforts" 모음에 저장돼요.
// FIREBASE_CONFIG가 비어 있으면 이 기기에만 저장하는 연습 모드로 돌아가요.
(function () {
  // 웹 앱 공개 설정값이에요(비밀번호 아님). 누가 무엇을 쓸 수 있는지는 Firestore 보안 규칙이 정해요.
  var FIREBASE_CONFIG = {
    apiKey: "AIzaSyAMXMKt9ocsKv5-L7kiUWZU_OrQulLSz0w",
    authDomain: "gimiijii-science.firebaseapp.com",
    projectId: "gimiijii-science",
    storageBucket: "gimiijii-science.firebasestorage.app",
    messagingSenderId: "676951362180",
    appId: "1:676951362180:web:213cb8220d622a29f690d1"
  };
  var SDK = "https://www.gstatic.com/firebasejs/13.4.0/";
  var COL = "discomforts";

  var $ = function (id) { return document.getElementById(id); };
  var form = $("rc-form"), list = $("rc-list"), status = $("rc-status");
  var filter = $("rc-filter"), sort = $("rc-sort");
  var faces = { 1: "😐", 2: "😣", 3: "😫" };
  var items = [];
  var liked = store.get("records:liked", {});
  var mine = store.get("records:mine", {});
  var db = null, fs = null;

  // ---------- 이름 기억하기 ----------
  $("rc-name").value = store.get("records:name", "");

  // ---------- 저장소 연결 ----------
  function setStatus(msg, warn) { status.textContent = msg; status.classList.toggle("warn", !!warn); }

  function startLocal() {
    setStatus("🐣 아직 반 게시판이 연결되지 않아서, 지금은 이 기기에만 저장돼요.", true);
    items = store.get("records:local", []);
    draw();
  }

  function startFirebase() {
    setStatus("게시판을 불러오는 중이에요…");
    Promise.all([import(SDK + "firebase-app.js"), import(SDK + "firebase-firestore.js")]).then(function (m) {
      fs = m[1];
      db = fs.getFirestore(m[0].initializeApp(FIREBASE_CONFIG));
      var q = fs.query(fs.collection(db, COL), fs.orderBy("time", "desc"), fs.limit(300));
      fs.onSnapshot(q, function (snap) {
        items = snap.docs.map(function (d) {
          var v = d.data();
          return { id: d.id, name: v.name || "", title: v.title || "", place: v.place || "기타", level: v.level || 2, why: v.why || "", likes: v.likes || 0, time: v.time ? v.time.toMillis() : Date.now(), hidden: !!v.hidden };
        }).filter(function (x) { return !x.hidden; });
        setStatus("");
        draw();
      }, function (err) {
        console.warn(err);
        setStatus("😢 게시판을 불러오지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요.", true);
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
  function draw() {
    var f = filter.value;
    var shown = items.filter(function (d) { return !f || d.place === f; });
    if (sort.value === "like") shown = shown.slice().sort(function (a, b) { return b.likes - a.likes || b.time - a.time; });
    $("rc-count").textContent = "(" + shown.length + "개)";
    if (!shown.length) {
      list.innerHTML = '<p class="empty"><span class="e">🐣</span>아직 글이 없어요. 첫 불편함을 올려 보세요!</p>';
      return;
    }
    list.innerHTML = shown.map(function (d) {
      return '<article class="note">' +
        "<h3>" + (faces[d.level] || "😣") + " " + esc(d.title) + "</h3>" +
        '<p class="meta"><span class="tag">' + esc(d.place) + "</span>" +
        (mine[d.id] ? '<span class="tag rc-mine">내 글</span>' : "") +
        '<span class="rc-who">' + esc(d.name || "익명") + "</span> · " + when(d.time) + "</p>" +
        (d.why ? "<p><b>왜?</b> " + esc(d.why) + "</p>" : "") +
        '<div class="rc-acts">' +
        '<button type="button" data-like="' + esc(d.id) + '" aria-pressed="' + (liked[d.id] ? "true" : "false") + '">🙋 나도! ' + (d.likes || 0) + "</button>" +
        '<button type="button" data-explore="' + esc(d.id) + '">🔍 탐구해 볼래</button>' +
        "</div></article>";
    }).join("");
  }
  filter.addEventListener("change", draw);
  sort.addEventListener("change", draw);
  $("rc-reload").addEventListener("click", function () { location.reload(); });

  // ---------- 글 올리기 ----------
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var fd = new FormData(form);
    var d = {
      name: String(fd.get("name") || "").trim().slice(0, 20),
      title: String(fd.get("title") || "").trim().slice(0, 100),
      place: fd.get("place"),
      level: Number(fd.get("level")) || 2,
      why: String(fd.get("why") || "").trim().slice(0, 300),
      likes: 0
    };
    if (!d.title) return;
    store.set("records:name", d.name);
    var btn = $("rc-send"); btn.disabled = true;
    function done(id) {
      mine[id] = 1; store.set("records:mine", mine);
      form.title.value = ""; form.why.value = "";
      btn.disabled = false; draw(); toast("올렸어요! 🐥");
    }
    if (!db) {
      d.id = "L" + Date.now(); d.time = Date.now();
      items.unshift(d); store.set("records:local", items); done(d.id);
      return;
    }
    d.time = fs.serverTimestamp();
    fs.addDoc(fs.collection(db, COL), d).then(function (ref) { done(ref.id); }).catch(function (err) {
      console.warn(err); btn.disabled = false; toast("😢 올리지 못했어요. 다시 해 볼까요?");
    });
  });

  // ---------- 나도! / 탐구해 볼래 ----------
  list.addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    if (b.dataset.like) like(b.dataset.like);
    if (b.dataset.explore) openExplore(b.dataset.explore);
  });
  function like(id) {
    if (liked[id]) { toast("이미 공감했어요 🙋"); return; }
    liked[id] = 1; store.set("records:liked", liked);
    var it = items.filter(function (x) { return x.id === id; })[0];
    if (!db) { if (it) it.likes = (it.likes || 0) + 1; store.set("records:local", items); draw(); return; }
    fs.updateDoc(fs.doc(db, COL, id), { likes: fs.increment(1) }).catch(function (err) {
      console.warn(err); delete liked[id]; store.set("records:liked", liked); draw();
    });
    if (it) { it.likes = (it.likes || 0) + 1; draw(); }
  }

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
    store.set("records:topic", { title: current ? current.title : "", question: q });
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

  if (FIREBASE_CONFIG) startFirebase(); else startLocal();
})();
