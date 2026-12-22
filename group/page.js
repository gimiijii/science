// 🤝 조별 탐구: 공유코드로 모여서 보고서 하나를 같이 써요.
//
// Firestore groups/{공유코드 6글자}
//   { cls: "3학년 1반", name: "1조", year, open(쓰기 열림), createdAt,
//     uids: [조원 uid], members: { uid: { sid, name, year } },
//     f: { 칸: { v: 글, u: 마지막으로 쓴 uid, t: 시각 } }, rev: 저장 횟수, at: 마지막 저장,
//     here: { uid: { k: 지금 쓰는 칸, t } }, say: 선생님 한마디 }
//
// 무료 요금제의 하루 읽기·쓰기 한도를 아끼려고, 글자마다 저장하지 않고 잠깐 멈추거나 칸을 옮길 때 저장해요.
// 저장은 트랜잭션으로 해요. 같은 칸을 둘이 동시에 고쳐도 merge()가 두 사람 글을 모두 남겨요.
(function () {
  var SDK = "https://www.gstatic.com/firebasejs/13.4.0/";
  var IDLE = 2500, GAP = 8000, HERE_MS = 120000;
  var LETTERS = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"; // 헷갈리는 0·O·1·I·L 은 빼요
  var COLORS = ["#fab005", "#4dabf7", "#ff8787", "#51cf66", "#b197fc", "#ff922b", "#22b8cf", "#f783ac", "#94d82d", "#868e96"];
  var $ = function (id) { return document.getElementById(id); };

  var fs, db, uid, me, admin = false;

  // ---------- 보고서 칸 ----------
  var SECTIONS = [
    { id: "g1", title: "👥 우리 조", fields: [
      { k: "topic", label: "탐구 주제", ph: "예) 빛과 광합성" },
      { k: "date", label: "실험한 날", type: "date" },
      { k: "roles", label: "역할 나누기", area: 1, ph: "예) 민준: 시간 재기 / 서연: 기포 세기 / 지우: 기록하기" }] },
    { id: "g2", title: "❓ 탐구 질문", fields: [
      { k: "question", label: "무엇을 어떻게 바꾸면 무엇이 어떻게 될까?", area: 1, ph: "예) 광원과 검정말 사이의 거리를 늘리면 1분 동안 나오는 기포 수는 어떻게 될까?" }] },
    { id: "g3", title: "🔧 변인 정하기", fields: [
      { k: "iv", label: "조작 변인 <small>우리가 바꾸는 것 (표의 가로축)</small>", ph: "예) 광원과의 거리(cm)" },
      { k: "dv", label: "종속 변인 <small>재는 것과 단위 (세로축)</small>", ph: "예) 1분 동안 나온 기포 수(개)" },
      { k: "cv", label: "통제 변인 <small>똑같이 맞추는 것</small>", area: 1, ph: "예) 검정말의 길이, 물의 양, 물의 온도" }] },
    { id: "g4", title: "🧪 실험 방법", fields: [
      { k: "materials", label: "준비물", area: 1 },
      { k: "steps", label: "실험 과정 <small>한 줄에 한 가지씩 순서대로</small>", area: 1, ph: "1. 광원과의 거리를 10 cm로 맞춘다.\n2. 1분 동안 기포 수를 센다." }] },
    { id: "g5", title: "📊 실험 결과", table: true, fields: [
      { k: "observe", label: "관찰한 것 <small>숫자로 잴 수 없는 변화</small>", area: 1 }] },
    { id: "g6", title: "🔎 결과 해석과 결론", fields: [
      { k: "found", label: "결과에서 알게 된 것", area: 1, ph: "예) 거리가 멀어질수록 기포 수가 줄어들었다." },
      { k: "conclusion", label: "결론 <small>탐구 질문에 대한 답을 한 문장으로</small>", area: 1 },
      { k: "improve", label: "아쉬운 점, 다음에 바꾸고 싶은 점", area: 1 }] },
    { id: "g7", title: "💬 내가 한 일과 느낀 점", people: true, fields: [] }
  ];
  var MAIN = []; SECTIONS.forEach(function (s) { s.fields.forEach(function (f) { MAIN.push(f.k); }); });

  function msg(t) { $("gp-msg").textContent = t || ""; }
  function clean(c) { return String(c || "").toUpperCase().replace(/[^0-9A-Z]/g, ""); }
  function ref(code) { return fs.doc(db, "groups", code); }
  function fv(g, k) { return (g.f && g.f[k] && g.f[k].v) || ""; }
  function hasTable(g) { return Object.keys(g.f || {}).some(function (k) { return /^c\d+_[1-9]/.test(k) && fv(g, k).trim(); }); }
  function percent(g) {
    var n = MAIN.filter(function (k) { return fv(g, k).trim(); }).length + (hasTable(g) ? 1 : 0);
    return Math.round(n / (MAIN.length + 1) * 100);
  }
  // 비밀번호 초기화로 계정이 바뀐 학생이 다시 들어오면 같은 학번이 두 번 있을 수 있어서 한 번만 보여 줘요.
  function people(g) {
    var seen = {}, out = [];
    (g.uids || []).slice().reverse().forEach(function (u) {
      var m = (g.members || {})[u]; if (!m) return;
      var id = m.year + "-" + m.sid; if (seen[id]) return; seen[id] = 1;
      out.unshift({ uid: u, sid: m.sid, name: m.name });
    });
    return out;
  }
  function colorOf(g, u) { return COLORS[Math.max(0, (g.uids || []).indexOf(u)) % COLORS.length]; }
  function nameOf(g, u) { var m = (g.members || {})[u]; return m ? m.name : "선생님"; }
  function when(t) {
    if (!t) return "";
    var d = new Date(t.toMillis ? t.toMillis() : t);
    return (d.getMonth() + 1) + "월 " + d.getDate() + "일 " + d.getHours() + ":" + String(d.getMinutes()).padStart(2, "0");
  }

  // ---------- 시작 ----------
  window.siteAuth.ready.then(function (a) {
    uid = a.user.uid;
    return import(SDK + "firebase-firestore.js").then(function (m) {
      fs = m; db = fs.getFirestore(a.app);
      return Promise.all([fs.getDoc(fs.doc(db, "users", uid)), fs.getDoc(fs.doc(db, "admins", uid))]);
    }).then(function (r) {
      var u = r[0].exists() ? r[0].data() : a.profile;
      me = { sid: u.sid, name: u.name, year: Number(u.year) || 0 };
      admin = r[1].exists();
      route();
    });
  }).catch(function (e) { console.warn(e); msg("😢 불러오지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요."); });

  window.addEventListener("popstate", route);
  function go(code) { history.pushState(null, "", code ? "?g=" + code : location.pathname); route(); }
  function route() {
    var code = clean(new URLSearchParams(location.search).get("g"));
    closeRoom();
    if (code) openRoom(code); else home();
  }

  // ---------- 처음 화면 ----------
  function home(prefill, why) {
    $("gp-room").hidden = true; $("gp-home").hidden = false;
    $("gp-join").hidden = admin; $("gp-make").hidden = !admin;
    if (prefill) $("gp-code").value = prefill;
    $("gp-join-err").textContent = why || "";
    loadList();
  }
  function loadList() {
    msg("불러오는 중이에요…");
    var col = fs.collection(db, "groups");
    var q = admin ? fs.query(col, fs.orderBy("createdAt", "desc"), fs.limit(120))
                  : fs.query(col, fs.where("uids", "array-contains", uid));
    return fs.getDocs(q).then(function (s) {
      msg("");
      drawList(s.docs.map(function (d) { var g = d.data(); g.code = d.id; return g; }));
    }).catch(function (e) {
      console.warn(e);
      msg(e.code === "permission-denied" ? "🔧 아직 조별 탐구를 쓸 준비가 안 됐어요. 선생님이 Firebase 보안 규칙을 새로 게시해야 해요." : "😢 목록을 불러오지 못했어요. 새로고침해 주세요.");
    });
  }
  function card(g) {
    var p = percent(g), names = people(g).map(function (m) { return m.name; }).join(", ");
    return '<div class="gp-card"><h3>' + esc(g.name) + (g.open ? "" : " 🔒") + "</h3>" +
      (admin ? '<div class="gp-codeview">' + esc(g.code) + "</div>" : "<p>" + esc(g.cls) + "</p>") +
      "<p>" + (names ? "👥 " + esc(names) : "아직 들어온 사람이 없어요") + "</p>" +
      '<div class="gp-bar"><i style="width:' + p + '%"></i></div>' +
      "<p>" + (g.at ? "마지막 저장 " + when(g.at) : "아직 쓰지 않았어요") + "</p>" +
      '<button class="btn small" type="button" data-go="' + esc(g.code) + '">' + (admin ? "보고서 보기" : "이어서 쓰기 ✏️") + "</button></div>";
  }
  function drawList(list) {
    var byCls = {}, order = [];
    list.forEach(function (g) { var c = g.year + "|" + g.cls; if (!byCls[c]) { byCls[c] = []; order.push(c); } byCls[c].push(g); });
    if (!admin) {
      $("gp-list").innerHTML = list.length ? '<div class="gp-cls-head"><h2>내가 들어간 조</h2></div><div class="gp-cards">' + list.map(card).join("") + "</div>" : "";
      return;
    }
    $("gp-list").innerHTML = order.map(function (c) {
      var gs = byCls[c].sort(function (a, b) { return a.name.localeCompare(b.name, "ko", { numeric: true }); });
      return '<div class="gp-cls-head"><h2>' + esc(gs[0].cls) + "</h2><span>" + esc(gs[0].year) + '학년도</span><button class="btn ghost small" type="button" data-copy="' +
        esc(gs[0].cls + "\n" + gs.map(function (g) { return g.name + ": " + g.code; }).join("\n")) + '">📋 코드 모두 복사</button></div><div class="gp-cards">' + gs.map(card).join("") + "</div>";
    }).join("") || '<div class="empty"><span class="e">🐣</span>아직 만든 조가 없어요. 위에서 반 이름과 조 개수를 적어 주세요.</div>';
  }
  $("gp-list").addEventListener("click", function (e) {
    var b = e.target.closest("[data-go]"); if (b) return go(b.dataset.go);
    b = e.target.closest("[data-copy]"); if (b) copy(b.dataset.copy);
  });
  function copy(t) {
    navigator.clipboard.writeText(t).then(function () { toast("복사했어요 📋"); }, function () { toast("복사하지 못했어요. 코드를 직접 적어 주세요."); });
  }

  function newCode() {
    var r = crypto.getRandomValues(new Uint32Array(6)), s = "";
    for (var i = 0; i < 6; i++) s += LETTERS[r[i] % LETTERS.length];
    return s;
  }
  $("gp-make").addEventListener("submit", function () {
    var cls = $("gp-cls").value.trim(), n = Math.round(+$("gp-n").value), err = $("gp-make-err"), btn = this.querySelector("button");
    err.textContent = "";
    if (!cls) { err.textContent = "반 이름을 적어 주세요."; return; }
    if (!(n >= 1 && n <= 12)) { err.textContent = "조 개수는 1부터 12까지 적어 주세요."; return; }
    var now = new Date(), year = now.getFullYear() - (now.getMonth() < 2 ? 1 : 0), b = fs.writeBatch(db);
    for (var i = 1; i <= n; i++) {
      b.set(ref(newCode()), { cls: cls, name: i + "조", year: year, open: true, createdAt: fs.serverTimestamp(), uids: [], members: {}, f: {}, here: {}, rev: 0, say: "" });
    }
    btn.disabled = true;
    b.commit().then(function () { $("gp-cls").value = ""; toast("공유코드를 만들었어요 🎉"); return loadList(); })
      .catch(function (e) { console.warn(e); err.textContent = e.code === "permission-denied" ? "Firebase 보안 규칙을 새로 게시해야 만들 수 있어요." : "만들지 못했어요. 다시 눌러 주세요."; })
      .then(function () { btn.disabled = false; });
  });

  $("gp-join").addEventListener("submit", function () {
    var code = clean($("gp-code").value), err = $("gp-join-err"), btn = this.querySelector("button");
    err.textContent = "";
    if (code.length !== 6) { err.textContent = "코드 6글자를 모두 적어 주세요."; return; }
    btn.disabled = true;
    // 이미 들어간 조면 바로 열고, 아니면 조원으로 넣어요. (조원이 아니면 읽기가 막혀 있어요)
    fs.getDoc(ref(code)).then(function (s) { return s.exists(); }, function () { return false; }).then(function (mine) {
      if (mine) return;
      var up = { uids: fs.arrayUnion(uid) }; up["members." + uid] = me;
      return fs.updateDoc(ref(code), up);
    }).then(function () { $("gp-code").value = ""; go(code); }, function (e) {
      console.warn(e);
      err.textContent = /permission-denied|not-found/.test(e.code) ? "들어갈 수 없는 코드예요. 글자를 다시 확인하고, 그래도 안 되면 선생님께 말해 주세요." : "인터넷 연결을 확인하고 다시 눌러 주세요.";
    }).then(function () { btn.disabled = false; });
  });

  // ---------- 보고서 화면 ----------
  var R = null; // 지금 열린 조
  function closeRoom() {
    if (!R) return;
    flush(); R.unsub(); clearTimeout(R.timer); clearTimeout(R.hereTimer); clearInterval(R.tick);
    R.closed = true; R = null;
  }
  function openRoom(code) {
    $("gp-home").hidden = true; $("gp-room").hidden = true; msg("보고서를 여는 중이에요…");
    var r = R = { code: code, g: null, val: {}, base: {}, dirty: {}, seen: {}, hereSent: "", last: 0, busy: false, held: null, unsub: function () {} };
    r.unsub = fs.onSnapshot(ref(code), function (s) {
      if (R !== r) return;
      if (!s.exists()) { history.replaceState(null, "", location.pathname); closeRoom(); return home("", admin ? "" : "없어진 조예요."); }
      if (r.busy) r.held = s.data(); else receive(r, s.data());
    }, function (e) {
      console.warn(e);
      if (R !== r) return;
      closeRoom(); history.replaceState(null, "", location.pathname);
      home(code, e.code === "permission-denied" ? "아직 이 조에 들어가지 않았어요. 들어가기를 눌러 주세요." : "보고서를 열지 못했어요. 다시 해 주세요.");
    });
    r.tick = setInterval(function () { if (r.g) drawHere(r); }, 30000);
  }
  function canWrite(r) { return !admin && r.g.open; }

  // 서버에서 온 내용 받기. 내가 고치는 중인 칸은 덮어쓰지 않고 합쳐요.
  function receive(r, g) {
    if ((g.rev || 0) < (r.rev || 0)) return; // 방금 내가 저장한 것보다 옛날 내용
    var first = !r.g; r.g = g; r.rev = g.rev || 0;
    if (first) build(r);
    var keys = {};
    Object.keys(g.f || {}).concat(Object.keys(r.val)).forEach(function (k) { keys[k] = 1; });
    Object.keys(keys).forEach(function (k) {
      var remote = fv(g, k);
      if (r.dirty[k]) {
        if (remote !== r.base[k]) r.val[k] = isArea(k) ? merge(r.base[k] || "", r.val[k], remote) : r.val[k];
      } else r.val[k] = remote;
      r.base[k] = remote;
    });
    if (first) restore(r);
    Object.keys(g.here || {}).forEach(function (u) {
      var h = g.here[u], old = r.seen[u];
      if (!old || old.t !== h.t) r.seen[u] = { t: h.t, at: first ? Math.min(h.t, Date.now()) : Date.now() };
    });
    paint(r);
  }
  function isArea(k) { return /^me_/.test(k) || SECTIONS.some(function (s) { return s.fields.some(function (f) { return f.k === k && f.area; }); }); }

  // base에서 갈라진 두 글을 합쳐요. 먼저 줄 단위로 나눠서, 서로 다른 줄을 고쳤으면 둘 다 그대로 반영해요.
  function merge(base, mine, theirs) {
    if (mine === theirs || theirs === base) return mine;
    if (mine === base) return theirs;
    if (!base) return theirs + "\n" + mine;
    var B = base.split("\n"), M = mine.split("\n"), T = theirs.split("\n");
    var mm = matchLines(B, M), mt = matchLines(B, T), out = [], b = 0, m = 0, t = 0;
    for (var i = 0; i <= B.length; i++) {
      if (i < B.length && (mm[i] < 0 || mt[i] < 0)) continue;
      var end = i === B.length, m2 = end ? M.length : mm[i], t2 = end ? T.length : mt[i];
      out = out.concat(mergePart(B.slice(b, i), M.slice(m, m2), T.slice(t, t2)));
      if (!end) out = out.concat(mergeChars(B[i], M[m2], T[t2]).split("\n"));
      b = i + 1; m = m2 + 1; t = t2 + 1;
    }
    return out.join("\n");
  }
  // 두 글에서 서로 짝이 되는 줄 찾기(그대로인 줄 3점, 조금 고친 줄 2점, 합이 가장 크게). 결과[i] = base의 i번째 줄의 짝, 없으면 -1.
  function matchLines(B, X) {
    var n = B.length, k = X.length, L = [], i, j;
    for (i = 0; i <= n; i++) L.push(new Array(k + 1).fill(0));
    for (i = n - 1; i >= 0; i--) for (j = k - 1; j >= 0; j--) {
      var p = alike(B[i], X[j]);
      L[i][j] = Math.max(p ? L[i + 1][j + 1] + p : 0, L[i + 1][j], L[i][j + 1]);
    }
    var r = new Array(n).fill(-1);
    for (i = 0, j = 0; i < n && j < k;) {
      if (L[i][j] === L[i + 1][j]) i++;
      else if (L[i][j] === L[i][j + 1]) j++;
      else r[i++] = j++;
    }
    return r;
  }
  function alike(a, b) {
    if (a === b) return 3;
    if (!a || !b) return 0;
    var c = change(a, b);
    return (a.length - (c.to - c.from)) * 2 >= Math.min(a.length, b.length) ? 2 : 0;
  }
  function mergePart(B, M, T) {
    if (!B.length) return T.concat(M);
    var b = B.join("\n"), m = M.join("\n"), t = T.join("\n");
    if (M.length && m === b) return T;
    if (T.length && t === b) return M;
    // 한 명이 지운 줄: 다른 사람이 그대로 두고 아래에 덧붙였으면 덧붙인 것만, 고쳤으면 고친 글을 남겨요.
    if (!M.length) return T.slice(0, B.length).join("\n") === b ? T.slice(B.length) : T;
    if (!T.length) return M.slice(0, B.length).join("\n") === b ? M.slice(B.length) : M;
    return mergeChars(b, m, t).split("\n");
  }
  // 같은 줄을 둘이 고쳤을 때: 고친 자리가 다르면 둘 다 반영하고, 겹치면 두 글을 모두 남겨요.
  function mergeChars(base, mine, theirs) {
    if (mine === theirs || theirs === base) return mine;
    if (mine === base) return theirs;
    var a = change(base, mine), b = change(base, theirs), same = a.from === b.from && a.to === b.to;
    // 한 명은 이 줄을 이어 쓰고 한 명은 다음 줄을 새로 쓴 경우: 이어 쓴 글이 먼저예요.
    if (same && a.from === a.to && /^\n/.test(b.txt) && !/^\n/.test(a.txt)) return base.slice(0, a.from) + a.txt + b.txt + base.slice(a.to);
    if (a.to <= b.from && !same) return base.slice(0, a.from) + a.txt + base.slice(a.to, b.from) + b.txt + base.slice(b.to);
    if (b.to <= a.from && !same) return base.slice(0, b.from) + b.txt + base.slice(b.to, a.from) + a.txt + base.slice(a.to);
    var from = Math.min(a.from, b.from), to = Math.max(a.to, b.to);
    var A = base.slice(from, a.from) + a.txt + base.slice(a.to, to), B = base.slice(from, b.from) + b.txt + base.slice(b.to, to);
    return base.slice(0, from) + B + (!A || !B || /\n$/.test(B) || /^\n/.test(A) ? "" : "\n") + A + base.slice(to);
  }
  function change(base, x) {
    var p = 0, s = 0, n = Math.min(base.length, x.length);
    while (p < n && base[p] === x[p]) p++;
    while (s < n - p && base[base.length - 1 - s] === x[x.length - 1 - s]) s++;
    return { from: p, to: base.length - s, txt: x.slice(p, x.length - s) };
  }

  // ---------- 저장 ----------
  function edit(k, v) {
    var r = R; if (!r || !canWrite(r)) return;
    r.val[k] = v; r.dirty[k] = 1; backup(r);
    saveText("✏️ 쓰는 중…");
    clearTimeout(r.timer);
    r.timer = setTimeout(flush, Math.max(IDLE, r.last + GAP - Date.now()));
  }
  // 저장되기 전에 창이 닫혀도 잃어버리지 않게 이 기기에도 잠깐 적어 둬요.
  function backup(r) {
    var o = {}; Object.keys(r.dirty).forEach(function (k) { o[k] = { v: r.val[k], b: r.base[k] || "" }; });
    store.set("group:" + r.code, o);
  }
  function restore(r) {
    var o = store.get("group:" + r.code, {}), n = 0;
    if (!canWrite(r)) return;
    Object.keys(o).forEach(function (k) {
      var now = r.base[k] || "", v = isArea(k) ? merge(o[k].b, o[k].v, now) : (now === o[k].b ? o[k].v : now);
      if (v !== now) { r.val[k] = v; r.dirty[k] = 1; n++; }
    });
    if (n) r.timer = setTimeout(flush, 500);
  }
  function focusKey(r) {
    var el = document.activeElement;
    return R === r && !document.hidden && el && el.dataset && el.dataset.k && !el.readOnly ? el.dataset.k : "";
  }
  function flush() {
    var r = R; if (!r || !r.g || !canWrite(r)) return;
    if (r.busy) { r.again = true; return; }
    var keys = Object.keys(r.dirty), sent = {};
    clearTimeout(r.timer);
    if (!keys.length) return;
    keys.forEach(function (k) { sent[k] = r.val[k]; });
    var base = Object.assign({}, r.base), here = focusKey(r), done;
    r.busy = true; r.dirty = {}; r.last = Date.now();
    fs.runTransaction(db, function (tx) {
      return tx.get(ref(r.code)).then(function (s) {
        var g = s.data(), up = {}, t = Date.now(); done = {};
        keys.forEach(function (k) {
          done[k] = isArea(k) ? merge(base[k] || "", sent[k], fv(g, k)) : sent[k];
          up["f." + k] = { v: done[k], u: uid, t: t };
        });
        up.rev = (g.rev || 0) + 1; up.at = fs.serverTimestamp(); up["here." + uid] = { k: here, t: t };
        done.rev = up.rev;
        tx.update(ref(r.code), up);
      });
    }).then(function () {
      r.rev = done.rev; r.hereSent = here; r.fail = 0;
      keys.forEach(function (k) {
        r.val[k] = r.dirty[k] ? (isArea(k) ? merge(sent[k], r.val[k], done[k]) : r.val[k]) : done[k];
        r.base[k] = done[k];
      });
      backup(r);
      if (R === r) saveText(Object.keys(r.dirty).length ? "✏️ 쓰는 중…" : "✅ 모두 저장됐어요");
    }, function (e) {
      console.warn(e);
      keys.forEach(function (k) { r.dirty[k] = 1; });
      r.fail = (r.fail || 0) + 1;
      if (R === r) saveText("⚠️ 저장하지 못했어요. 쓴 글은 이 기기에 있고, 곧 다시 저장해 볼게요.", true);
    }).then(function () {
      r.busy = false;
      if (R !== r) return;
      if (r.held) { var g = r.held; r.held = null; receive(r, g); }
      paint(r);
      if (Object.keys(r.dirty).length) r.timer = setTimeout(flush, r.fail ? Math.min(60000, 5000 * r.fail) : (r.again ? 300 : GAP));
      r.again = false;
    });
  }
  // "누가 어디를 쓰는 중" 알림. 저장할 때 같이 보내고, 칸만 옮겼을 때는 따로 한 번 보내요.
  function sendHere() {
    var r = R; if (!r || !r.g || !canWrite(r)) return;
    clearTimeout(r.hereTimer);
    r.hereTimer = setTimeout(function () {
      if (Object.keys(r.dirty).length) return flush();
      var k = focusKey(r); if (r.busy || k === r.hereSent) return;
      var up = {}; up["here." + uid] = { k: k, t: Date.now() }; r.hereSent = k;
      fs.updateDoc(ref(r.code), up).catch(function (e) { console.warn(e); });
    }, 900);
  }
  document.addEventListener("visibilitychange", function () { if (document.hidden) { flush(); sendHere(); } });
  window.addEventListener("pagehide", flush);
  window.addEventListener("online", flush);

  // ---------- 그리기 ----------
  function saveText(t, bad) { var el = $("gp-save"); if (el) { el.textContent = t; el.classList.toggle("bad", !!bad); } }
  function field(f) {
    var id = "f-" + f.k, a = 'id="' + id + '" data-k="' + f.k + '"' + (f.ph ? ' placeholder="' + esc(f.ph) + '"' : "");
    return '<div class="gp-f" data-f="' + f.k + '"><label for="' + id + '">' + f.label + "</label>" +
      (f.area ? "<textarea " + a + ' maxlength="5000"></textarea>' : '<input type="' + (f.type || "text") + '" ' + a + ' maxlength="200">') + '<div class="gp-by"></div></div>';
  }
  function build(r) {
    msg(""); $("gp-room").hidden = false;
    $("gp-side").innerHTML = '<div class="box"><p style="margin:0"><a href="' + location.pathname + '" id="gp-back">← 목록으로</a></p><h2 id="gp-title"></h2>' +
      '<div class="gp-side-code"><span class="gp-codeview">' + esc(r.code) + '</span><button class="btn ghost small" type="button" id="gp-copy">복사</button></div>' +
      '<h3>함께 쓰는 사람</h3><ul class="gp-people" id="gp-people"></ul>' +
      '<h3>보고서 순서</h3><ul class="gp-nav">' + SECTIONS.map(function (s) { return '<li><a href="#' + s.id + '"><span>' + s.title + '</span><span data-done="' + s.id + '"></span></a></li>'; }).join("") + "</ul>" +
      '<p class="gp-save" id="gp-save" role="status">' + (admin ? "선생님은 읽기만 할 수 있어요." : "쓰면 저절로 저장돼요.") + "</p>" +
      '<div class="gp-btns"><button class="btn ghost small" type="button" id="gp-print">🖨️ 인쇄하기</button>' +
      (admin ? '<button class="btn ghost small" type="button" id="gp-lock"></button><button class="btn ghost small" type="button" id="gp-del">🗑️ 이 조 지우기</button>' : "") + "</div></div>";
    $("gp-report").innerHTML = '<div class="gp-print-head"><h1 id="gp-ptitle"></h1><p id="gp-pnames"></p></div>' +
      (admin ? '<form class="box gp-say no-print" id="gp-sayform" onsubmit="return false"><h2>💌 선생님 한마디</h2><textarea id="gp-sayin" maxlength="2000" aria-label="선생님 한마디" placeholder="조원 모두에게 보여요"></textarea><div class="row"><button class="btn small" type="submit">보내기</button></div></form>'
             : '<div class="box gp-say no-print" id="gp-saybox" hidden><h2>💌 선생님 한마디</h2><p id="gp-saytext"></p></div>') +
      SECTIONS.map(function (s) {
        return '<section class="box"><h2 id="' + s.id + '">' + s.title + "</h2>" + (s.table ? '<div id="gp-table"></div>' : "") +
          s.fields.map(field).join("") + (s.people ? '<div id="gp-mine"></div>' : "") + "</section>";
      }).join("");
    $("gp-back").onclick = function (e) { e.preventDefault(); go(""); };
    $("gp-copy").onclick = function () { copy(r.code); };
    $("gp-print").onclick = function () { window.print(); };
    if (admin) teacher(r);
  }
  function teacher(r) {
    var fail = function (e) { console.warn(e); toast("하지 못했어요. 다시 눌러 주세요."); };
    $("gp-sayin").value = r.g.say || "";
    $("gp-sayform").onsubmit = function () { fs.updateDoc(ref(r.code), { say: $("gp-sayin").value.trim() }).then(function () { toast("보냈어요 💌"); }, fail); return false; };
    $("gp-lock").onclick = function () { fs.updateDoc(ref(r.code), { open: !r.g.open }).catch(fail); };
    $("gp-del").onclick = function () {
      if (confirm(r.g.cls + " " + r.g.name + " 보고서를 지울까요? 되돌릴 수 없어요.")) fs.deleteDoc(ref(r.code)).catch(fail);
    };
    $("gp-people").onclick = function (e) {
      var b = e.target.closest("[data-kick]"); if (!b || !confirm(b.dataset.name + " 학생을 이 조에서 뺄까요? 쓴 글은 남아요.")) return;
      fs.updateDoc(ref(r.code), { uids: fs.arrayRemove(b.dataset.kick) }).catch(fail);
    };
  }

  function rowsOf(r) { return Math.min(12, Math.max(1, parseInt(r.val.rows, 10) || 4)); }
  function trialsOf(r) { return Math.min(5, Math.max(1, parseInt(r.val.trials, 10) || 3)); }
  function drawTable(r) {
    var rows = rowsOf(r), tr = trialsOf(r), shape = rows + "x" + tr, box = $("gp-table");
    if (r.shape === shape) return;
    r.shape = shape;
    var h = '<div class="gp-scroll"><table class="data"><thead><tr><th scope="col" id="gp-xh"></th>';
    for (var j = 1; j <= tr; j++) h += '<th scope="col">' + j + "회</th>";
    h += '<th scope="col">평균</th></tr></thead><tbody>';
    for (var i = 0; i < rows; i++) {
      h += "<tr>";
      for (j = 0; j <= tr; j++) h += '<td><input type="text" maxlength="60" data-k="c' + i + "_" + j + '"' + (j ? ' inputmode="decimal"' : "") + ' aria-label="' + (i + 1) + "번째 줄 " + (j ? j + "회" : "조건") + '"></td>';
      h += '<td class="avg" data-avg="' + i + '"></td></tr>';
    }
    box.innerHTML = h + '</tbody></table></div><div class="row no-print" id="gp-tctl"><button class="btn small" type="button" data-rows="1">➕ 줄 추가</button><button class="btn ghost small" type="button" data-rows="-1">➖ 마지막 줄 빼기</button>' +
      '<label for="gp-trials" style="margin:0">측정 횟수</label><select id="gp-trials" class="gp-trials">' + [1, 2, 3, 4, 5].map(function (n) { return '<option value="' + n + '"' + (n === tr ? " selected" : "") + ">" + n + "번</option>"; }).join("") + "</select>" +
      '<select id="gp-gtype" class="gp-trials" aria-label="그래프 모양"><option value="bar">막대그래프</option><option value="line">꺾은선그래프</option></select></div>' +
      '<svg class="chart gp-chart" id="gp-chart" viewBox="0 0 640 300" role="img"></svg>';
    box.onclick = function (e) {
      var b = e.target.closest("[data-rows]"); if (!b) return;
      var n = rowsOf(r), to = Math.min(12, Math.max(1, n + +b.dataset.rows)); if (to === n) return;
      if (to < n) {
        var last = []; for (var j = 0; j <= 5; j++) if ((r.val["c" + to + "_" + j] || "").trim()) last.push("c" + to + "_" + j);
        if (last.length && !confirm("마지막 줄에 적은 값도 지워져요. 뺄까요?")) return;
        last.forEach(function (k) { edit(k, ""); });
      }
      edit("rows", String(to)); paint(r); flush();
    };
    $("gp-trials").onchange = function () { edit("trials", this.value); paint(r); flush(); };
    $("gp-gtype").onchange = function () { edit("gtype", this.value); paint(r); flush(); };
  }
  function num(v) { v = String(v || "").trim().replace(",", "."); return /^-?\d+(\.\d+)?$/.test(v) ? +v : null; }
  function drawChart(r) {
    var tr = trialsOf(r), data = [];
    for (var i = 0; i < rowsOf(r); i++) {
      var v = []; for (var j = 1; j <= tr; j++) { var n = num(r.val["c" + i + "_" + j]); if (n !== null) v.push(n); }
      var avg = v.length ? Math.round(v.reduce(function (a, b) { return a + b; }, 0) / v.length * 100) / 100 : null;
      document.querySelector('[data-avg="' + i + '"]').textContent = avg === null ? "-" : avg;
      if (avg !== null) data.push({ name: (r.val["c" + i + "_0"] || "").trim() || (i + 1) + "번", v: avg });
    }
    $("gp-xh").textContent = r.val.iv || "조건";
    var svg = $("gp-chart"), s = ""; svg.style.display = data.length ? "" : "none"; if (!data.length) return;
    var L = 56, W = 566, T = 30, H = 200, vals = data.map(function (d) { return d.v; });
    var max = Math.max.apply(null, vals.concat([0])), min = Math.min.apply(null, vals.concat([0])); if (max === min) max = min + 1;
    var y = function (v) { return T + H * (max - v) / (max - min); }, bw = W / data.length, cx = function (i) { return L + bw * (i + .5); };
    for (var k = 0; k <= 4; k++) { var g = min + (max - min) * k / 4; s += '<line x1="' + L + '" x2="' + (L + W) + '" y1="' + y(g) + '" y2="' + y(g) + '" stroke="#f0e2a6"/><text x="' + (L - 8) + '" y="' + (y(g) + 4) + '" text-anchor="end" font-size="12" fill="#7a6a2c">' + Math.round(g * 100) / 100 + "</text>"; }
    s += '<line x1="' + L + '" x2="' + (L + W) + '" y1="' + y(0) + '" y2="' + y(0) + '" stroke="#a86f00" stroke-width="1.5"/>';
    var line = r.val.gtype === "line";
    if (line) s += '<polyline fill="none" stroke="#fab005" stroke-width="3" points="' + data.map(function (d, i) { return cx(i) + "," + y(d.v); }).join(" ") + '"/>';
    data.forEach(function (d, i) {
      var w = Math.min(70, bw * .6), top = Math.min(y(d.v), y(0));
      s += line ? '<circle cx="' + cx(i) + '" cy="' + y(d.v) + '" r="5" fill="#a86f00"/>' : '<rect x="' + (cx(i) - w / 2) + '" y="' + top + '" width="' + w + '" height="' + Math.max(1, Math.abs(y(d.v) - y(0))) + '" rx="4" fill="#ffd43b"/>';
      s += '<text x="' + cx(i) + '" y="' + (top - 9) + '" text-anchor="middle" font-size="13" font-weight="700" fill="#3a2e05">' + d.v + "</text>";
      s += '<text x="' + cx(i) + '" y="' + (T + H + 20) + '" text-anchor="middle" font-size="13" fill="#3a2e05">' + esc(d.name.length > 9 ? d.name.slice(0, 8) + "…" : d.name) + "</text>";
    });
    s += '<text x="' + (L + W / 2) + '" y="' + (T + H + 46) + '" text-anchor="middle" font-size="13" fill="#7a6a2c">' + esc(r.val.iv || "") + '</text><text x="' + (L - 40) + '" y="16" font-size="13" fill="#7a6a2c">' + esc(r.val.dv || "") + "</text>";
    svg.innerHTML = s; svg.setAttribute("aria-label", "평균 그래프: " + data.map(function (d) { return d.name + " " + d.v; }).join(", "));
    $("gp-gtype").value = line ? "line" : "bar";
  }
  function grow(el) { if (el.tagName === "TEXTAREA") { el.style.height = "auto"; el.style.height = el.scrollHeight + 4 + "px"; } }

  // 화면을 지금 내용에 맞춰요. 쓰고 있는 칸의 커서는 그대로 둬요.
  function paint(r) {
    if (R !== r) return;
    var g = r.g, ps = people(g), who = ps.map(function (p) { return p.uid; }).join();
    $("gp-title").textContent = g.cls + " " + g.name;
    $("gp-ptitle").textContent = g.cls + " " + g.name + " 탐구 보고서";
    $("gp-pnames").textContent = "함께 쓴 사람: " + ps.map(function (p) { return p.sid + " " + p.name; }).join(", ");
    if (r.who !== who) {
      r.who = who;
      var focus = focusKey(r);
      $("gp-people").innerHTML = ps.map(function (p) {
        return '<li style="--c:' + colorOf(g, p.uid) + '"><span class="gp-dot"></span>' + esc(p.name) + (p.uid === uid ? " (나)" : "") + '<small data-at="' + p.uid + '"></small>' +
          (admin ? '<button class="gp-kick" type="button" data-kick="' + p.uid + '" data-name="' + esc(p.name) + '">빼기</button>' : "") + "</li>";
      }).join("") || "<li><small>아직 들어온 사람이 없어요</small></li>";
      $("gp-mine").innerHTML = ps.map(function (p) { return field({ k: "me_" + p.uid, label: esc(p.name) + (p.uid === uid ? " <small>내 칸이에요</small>" : ""), area: 1 }); }).join("");
      if (/^me_/.test(focus)) { var again = document.querySelector('[data-k="' + focus + '"]'); if (again) again.focus(); }
    }
    drawTable(r);
    var ok = canWrite(r);
    document.querySelectorAll("#gp-report [data-k]").forEach(function (el) {
      var k = el.dataset.k, v = r.val[k] || "";
      el.readOnly = !ok || (/^me_/.test(k) && k !== "me_" + uid);
      if (el.value !== v) {
        var at = el === document.activeElement && el.type !== "date" ? shift(el.value, v, el.selectionStart) : null;
        el.value = v; if (at !== null) el.setSelectionRange(at, at);
      }
      grow(el);
    });
    $("gp-tctl").querySelectorAll("button, select").forEach(function (b) { b.disabled = !ok; });
    drawChart(r);
    SECTIONS.forEach(function (s) {
      var ks = s.people ? ps.map(function (p) { return "me_" + p.uid; }) : s.fields.map(function (f) { return f.k; });
      var n = ks.filter(function (k) { return (r.val[k] || "").trim(); }).length;
      document.querySelector('[data-done="' + s.id + '"]').textContent = ks.length && n === ks.length ? "✅" : n + "/" + ks.length;
    });
    if (admin) $("gp-lock").textContent = g.open ? "🔒 쓰기 닫기" : "🔓 쓰기 열기";
    else {
      $("gp-saybox").hidden = !g.say; $("gp-saytext").textContent = g.say || "";
      if (!g.open) saveText("🔒 선생님이 쓰기를 닫았어요. 읽기만 할 수 있어요.");
    }
    drawHere(r);
  }
  // 다른 사람 글이 끼어들어도 커서는 내가 쓰던 줄에 그대로 있게 해요.
  function shift(old, now, pos) {
    var from = old.lastIndexOf("\n", pos - 1) + 1, to = old.indexOf("\n", pos), line = old.slice(from, to < 0 ? old.length : to);
    if (line) {
      var best = -1, at = 0;
      now.split("\n").forEach(function (l) { if (l === line && (best < 0 || Math.abs(at - from) < Math.abs(best - from))) best = at; at += l.length + 1; });
      if (best >= 0) return best + pos - from;
    }
    var c = change(old, now);
    return pos <= c.from ? pos : pos >= c.to ? pos + now.length - old.length : c.from + c.txt.length;
  }
  function drawHere(r) {
    var g = r.g, at = {};
    document.querySelectorAll("#gp-people [data-at]").forEach(function (el) { el.textContent = ""; });
    (g.uids || []).forEach(function (u) {
      var h = (g.here || {})[u]; if (u === uid || !h || !h.k || Date.now() - r.seen[u].at > HERE_MS) return;
      at[h.k] = u; var el = document.querySelector('[data-at="' + u + '"]'); if (el) el.textContent = "쓰는 중 ✏️";
    });
    document.querySelectorAll("#gp-report input.gp-on").forEach(function (el) { el.classList.remove("gp-on"); el.title = ""; });
    document.querySelectorAll("#gp-report .gp-f").forEach(function (w) {
      var k = w.dataset.f, u = at[k], last = g.f && g.f[k], by = w.querySelector(".gp-by");
      w.classList.toggle("gp-on", !!u);
      if (u) { w.style.setProperty("--c", colorOf(g, u)); by.innerHTML = '<span class="gp-now">' + esc(nameOf(g, u)) + " 쓰는 중</span>"; }
      else by.textContent = last && last.v && !/^me_/.test(k) ? "마지막으로 쓴 사람: " + nameOf(g, last.u) + " · " + when(last.t) : "";
    });
    Object.keys(at).forEach(function (k) {
      if (!/^c\d/.test(k)) return;
      var el = document.querySelector('[data-k="' + k + '"]'); if (!el) return;
      el.classList.add("gp-on"); el.style.setProperty("--c", colorOf(g, at[k])); el.title = nameOf(g, at[k]) + " 쓰는 중";
    });
  }
  $("gp-report").addEventListener("input", function (e) {
    var k = e.target.dataset.k; if (!k || !R) return;
    edit(k, e.target.value); grow(e.target);
    if (/^c\d/.test(k) || k === "iv" || k === "dv") drawChart(R);
  });
  $("gp-report").addEventListener("focusin", sendHere);
  $("gp-report").addEventListener("focusout", sendHere);
  window.addEventListener("resize", function () { document.querySelectorAll("#gp-report textarea").forEach(grow); });
})();
