// 🤝 조별 탐구: 공유코드로 모여서 보고서 하나를 같이 써요.
//
// Firestore groups/{공유코드 6글자}
//   { cls: "3학년 1반", name: "1조", task: 선생님이 정한 탐구 주제, set: 같이 만든 조 묶음, year, open(쓰기 열림), createdAt,
//     uids: [조원 uid], members: { uid: { sid, name, year } },
//     f: { 칸: { v: 글, u: 마지막으로 쓴 uid, t: 시각 } }, rev: 저장 횟수, at: 마지막 저장,
//     here: { uid: { k: 지금 쓰는 칸, t } }, say: 선생님 한마디 }
//     탐구 설계·결과 정리를 조 코드로 열어도(group/mode.js) 같은 f를 써서 이 보고서와 이어져요.
//     칸 이름: 이 파일의 SECTIONS + 표 c{줄}_{회} · d_* (탐구 설계에만 있는 칸) · r_* (결과 정리에만 있는 칸)
// 저장하고 합치는 일은 group/sync.js가 해요.
(function () {
  var LETTERS = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"; // 헷갈리는 0·O·1·I·L 은 빼요
  var $ = function (id) { return document.getElementById(id); };

  var S = window.groupSync, fs, db, uid, admin = false;
  var ref = S.ref, clean = S.clean, fv = S.fv, people = S.people, colorOf = S.color, nameOf = S.name, rowsOf = function (r) { return S.rowsOf(r.val); }, trialsOf = function (r) { return S.trialsOf(r.val); };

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
      { k: "steps", label: "실험 과정 <small>한 줄에 한 가지씩 순서대로</small>", area: 1, ph: "예) 광원과의 거리를 10 cm로 맞춘다.\n1분 동안 기포 수를 센다." }] },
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
  function hasTable(g) { return Object.keys(g.f || {}).some(function (k) { return /^c\d+_[1-9]/.test(k) && fv(g, k).trim(); }); }
  function percent(g) {
    var n = MAIN.filter(function (k) { return fv(g, k).trim(); }).length + (hasTable(g) ? 1 : 0);
    return Math.round(n / (MAIN.length + 1) * 100);
  }
  function when(t) {
    if (!t) return "";
    var d = new Date(t.toMillis ? t.toMillis() : t);
    return (d.getMonth() + 1) + "월 " + d.getDate() + "일 " + d.getHours() + ":" + String(d.getMinutes()).padStart(2, "0");
  }

  // ---------- 시작 ----------
  S.init().then(function () {
    fs = S.fs; db = S.db; uid = S.uid; admin = S.admin; route();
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
      (admin ? '<div class="gp-codeview">' + esc(g.code) + "</div>" : "<p>" + esc(g.cls) + (g.task ? " · " + esc(g.task) : "") + "</p>") +
      "<p>" + (names ? "👥 " + esc(names) : "아직 들어온 사람이 없어요") + "</p>" +
      '<div class="gp-bar"><i style="width:' + p + '%"></i></div>' +
      "<p>" + (g.at ? "마지막 저장 " + when(g.at) : "아직 쓰지 않았어요") + "</p>" +
      '<div class="gp-card-btns"><button class="btn small" type="button" data-go="' + esc(g.code) + '">' + (admin ? "보고서 보기" : "이어서 쓰기 ✏️") + "</button>" +
      (admin ? '<button class="btn ghost small" type="button" data-delcode="' + esc(g.code) + '">🗑️ 코드 지우기</button>' : "") + "</div></div>";
  }
  // 한 번에 만든 조들을 한 묶음으로 봐요. 주제 기능 전에 만든 조는 반과 만든 시각으로 묶어요.
  function setOf(g) { return g.set || g.year + "|" + g.cls + "|" + (g.createdAt ? g.createdAt.toMillis() : 0); }
  function no(g) { return parseInt(g.name, 10) || 0; }
  var sets = {}; // 묶음 id → 조 목록 (번호 순서)
  function drawList(list) {
    var order = []; sets = {};
    list.forEach(function (g) { var c = setOf(g); if (!sets[c]) { sets[c] = []; order.push(c); } sets[c].push(g); });
    if (!admin) {
      $("gp-list").innerHTML = list.length ? '<div class="gp-cls-head"><h2>내가 들어간 조</h2></div><div class="gp-cards">' + list.map(card).join("") + "</div>" : "";
      return;
    }
    $("gp-list").innerHTML = order.map(function (c) {
      var gs = sets[c].sort(function (a, b) { return no(a) - no(b); }), g = gs[0], id = esc(c);
      return '<section class="gp-set" data-set="' + id + '"><div class="gp-cls-head"><h2>' + esc(g.cls) + " · " + (g.task ? esc(g.task) : "<small>주제 없음</small>") + "</h2><span>" + esc(g.year) + "학년도 · " + gs.length + "개 조</span>" +
        '<button class="btn small" type="button" data-edit>✏️ 주제·조 개수 고치기</button><button class="btn ghost small" type="button" data-copyall>📋 코드 모두 복사</button><button class="btn ghost small" type="button" data-delset>🗑️ 모두 지우기</button></div>' +
        '<form class="box gp-set-edit" hidden><div class="gp-make-row">' +
        '<div><label>탐구 주제<input type="text" name="task" maxlength="60" value="' + esc(g.task || "") + '"></label></div>' +
        '<div><label>반 이름<input type="text" name="cls" maxlength="20" value="' + esc(g.cls) + '"></label></div>' +
        '<div><label>조 개수<input type="number" name="n" min="1" max="12" value="' + gs.length + '"></label></div>' +
        '<button class="btn" type="submit">저장하기</button><button class="btn ghost" type="button" data-edit>닫기</button></div>' +
        '<p class="tip">조 개수를 늘리면 새 코드가 생기고, 줄이면 번호가 큰 조부터 지워요. 쓴 글이 있는 조는 지우기 전에 다시 물어봐요.</p><p class="gp-err" role="alert"></p></form>' +
        '<div class="gp-cards">' + gs.map(card).join("") + "</div></section>";
    }).join("") || '<div class="empty"><span class="e">🐣</span>아직 만든 조가 없어요. 위에서 탐구 주제와 반 이름, 조 개수를 적어 주세요.</div>';
  }
  function setBox(el) { return el.closest("[data-set]"); }

  // ---------- 선생님: 주제·조 개수 고치기, 코드 지우기 ----------
  // 목록은 조금 전 모습일 수 있어서, 고치거나 지우기 직전에 서버에서 다시 읽어요.
  function fresh(codes) {
    return Promise.all(codes.map(function (c) { return fs.getDocFromServer(ref(c)); })).then(function (ds) {
      return ds.filter(function (d) { return d.exists(); }).map(function (d) { var g = d.data(); g.code = d.id; return g; });
    });
  }
  function written(g) { // 아이들이 쓴 글이 있나요? (선생님이 넣어 준 주제는 빼고)
    return Object.keys(g.f || {}).some(function (k) {
      return !/^(rows|trials|gtype|d_reps)$/.test(k) && fv(g, k).trim() && !(k === "topic" && fv(g, k) === g.task);
    });
  }
  function askDelete(gs) {
    var full = gs.filter(written), some = gs.filter(function (g) { return !written(g) && people(g).length; });
    var line = function (g) { var n = people(g).map(function (p) { return p.name; }).join(", "); return "· " + g.name + (n ? " (" + n + ")" : ""); };
    var names = gs.map(function (g) { return g.name; }).join(", ");
    if (full.length) return confirm("⚠️ 아이들이 쓴 보고서가 있는 조예요!\n" + full.map(line).join("\n") + "\n\n" + names + "의 코드를 지우면 이 보고서도 함께 사라지고, 되돌릴 수 없어요.\n정말 지울까요?");
    if (some.length) return confirm("아직 쓴 글은 없지만 들어온 학생이 있어요.\n" + some.map(line).join("\n") + "\n\n" + names + "의 코드를 지울까요? 되돌릴 수 없어요.");
    return confirm(names + "의 코드를 지울까요? (아직 아무도 들어오지 않았어요)");
  }
  // 물어본 뒤에 새로 쓴 글이 있으면 지우지 않아요
  function removeAll(gs) {
    return fs.runTransaction(db, function (tx) {
      return Promise.all(gs.map(function (g) { return tx.get(ref(g.code)); })).then(function (ds) {
        ds.forEach(function (d, i) {
          if (d.exists() && ((d.data().rev || 0) !== (gs[i].rev || 0) || d.data().uids.length !== gs[i].uids.length)) throw new Error("changed");
        });
        gs.forEach(function (g) { tx.delete(ref(g.code)); });
      });
    });
  }
  function why(e) { console.warn(e); return e.message === "changed" ? "방금 아이들이 새로 써서 지우지 않았어요. 다시 확인해 주세요." : "하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요."; }
  function del(codes) {
    fresh(codes).then(function (gs) {
      if (gs.length && !askDelete(gs)) return;
      return removeAll(gs).then(function () { toast("지웠어요"); return loadList(); });
    }).catch(function (e) { toast(why(e)); if (e.message === "changed") loadList(); });
  }
  // 주제를 바꿀 때: 아이들이 탐구 주제 칸을 직접 고쳤으면 그 글은 그대로 둬요
  function retitle(code, task, cls) {
    return fs.runTransaction(db, function (tx) {
      return tx.get(ref(code)).then(function (d) {
        if (!d.exists()) return;
        var g = d.data(), now = fv(g, "topic"), up = { task: task, cls: cls };
        if (now !== task && (!now.trim() || now === g.task)) { up["f.topic"] = { v: task, u: uid, t: Date.now() }; up.rev = (g.rev || 0) + 1; }
        tx.update(ref(code), up);
      });
    });
  }
  function newGroup(b, name, o) {
    var f = o.task ? { topic: { v: o.task, u: uid, t: Date.now() } } : {};
    b.set(ref(newCode()), { cls: o.cls, name: name, task: o.task, set: o.set, year: o.year, open: true, createdAt: o.createdAt || fs.serverTimestamp(), uids: [], members: {}, f: f, here: {}, rev: 0, say: "" });
  }
  $("gp-list").addEventListener("submit", function (e) {
    e.preventDefault();
    var form = e.target, err = form.querySelector(".gp-err"), id = setBox(form).dataset.set, old = sets[id];
    var task = form.task.value.trim(), cls = form.cls.value.trim(), n = Math.round(+form.n.value), btn = form.querySelector("[type=submit]");
    err.textContent = "";
    if (!cls) { err.textContent = "반 이름을 적어 주세요."; return; }
    if (!(n >= 1 && n <= 12)) { err.textContent = "조 개수는 1부터 12까지 적어 주세요."; return; }
    btn.disabled = true;
    fresh(old.map(function (g) { return g.code; })).then(function (gs) {
      gs.sort(function (a, b) { return no(a) - no(b); });
      var drop = gs.slice(n), keep = gs.slice(0, n);
      if (drop.length && !askDelete(drop)) return;
      return (drop.length ? removeAll(drop) : Promise.resolve()).then(function () {
        return Promise.all(keep.map(function (g) { return g.task === task && g.cls === cls ? null : retitle(g.code, task, cls); }));
      }).then(function () {
        if (keep.length >= n) return;
        var b = fs.writeBatch(db), used = {}, i = 1, left = n - keep.length;
        keep.forEach(function (g) { used[no(g)] = 1; });
        // 새 조도 같은 묶음에 들어가게, 예전에 만든 조에도 묶음 이름을 적어 둬요
        keep.forEach(function (g) { if (!g.set) b.update(ref(g.code), { set: id }); });
        for (; left > 0; i++) if (!used[i]) { newGroup(b, i + "조", { cls: cls, task: task, set: id, year: old[0].year, createdAt: old[0].createdAt }); left--; }
        return b.commit();
      }).then(function () { toast("고쳤어요 🐥"); return loadList(); });
    }).catch(function (x) { err.textContent = why(x); }).then(function () { btn.disabled = false; });
  });
  $("gp-list").addEventListener("click", function (e) {
    var b = e.target.closest("[data-go]"); if (b) return go(b.dataset.go);
    b = e.target.closest("button"); if (!b || !setBox(b)) return;
    var box = setBox(b), gs = sets[box.dataset.set], form = box.querySelector("form");
    if ("edit" in b.dataset) { form.hidden = !form.hidden; if (!form.hidden) form.task.focus(); }
    else if ("copyall" in b.dataset) copy(gs[0].cls + (gs[0].task ? " · " + gs[0].task : "") + "\n" + gs.map(function (g) { return g.name + ": " + g.code; }).join("\n"));
    else if ("delset" in b.dataset) del(gs.map(function (g) { return g.code; }));
    else if (b.dataset.delcode) del([b.dataset.delcode]);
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
    var o = { cls: cls, task: $("gp-task").value.trim(), set: newCode(), year: year };
    for (var i = 1; i <= n; i++) newGroup(b, i + "조", o);
    btn.disabled = true;
    b.commit().then(function () { $("gp-task").value = ""; toast("공유코드를 만들었어요 🎉"); return loadList(); })
      .catch(function (e) { console.warn(e); err.textContent = e.code === "permission-denied" ? "Firebase 보안 규칙을 새로 게시해야 만들 수 있어요." : "만들지 못했어요. 다시 눌러 주세요."; })
      .then(function () { btn.disabled = false; });
  });

  $("gp-join").addEventListener("submit", function () {
    var err = $("gp-join-err"), btn = this.querySelector("button");
    err.textContent = ""; btn.disabled = true;
    S.join($("gp-code").value).then(function (code) { $("gp-code").value = ""; go(code); }, function (e) { err.textContent = e.message; })
      .then(function () { btn.disabled = false; });
  });

  // ---------- 보고서 화면 ----------
  var R = null, tick = 0; // 지금 열린 조
  function closeRoom() { S.close(); clearInterval(tick); S.menu(""); R = null; }
  function openRoom(code) {
    $("gp-home").hidden = true; $("gp-room").hidden = true; msg("보고서를 여는 중이에요…");
    var leave = function (why, fill) { closeRoom(); history.replaceState(null, "", location.pathname); home(fill, why); };
    R = S.open(code, {
      data: function (r, first) { if (first) build(r); paint(r); },
      save: saveText,
      focusKey: focusKey,
      gone: function () { leave(admin ? "" : "없어진 조예요."); },
      fail: function (e) { leave(e.code === "permission-denied" ? "아직 이 조에 들어가지 않았어요. 들어가기를 눌러 주세요." : "보고서를 열지 못했어요. 다시 해 주세요.", code); }
    });
    S.menu(code);
    tick = setInterval(function () { if (R && R.g) drawHere(R); }, 30000);
  }
  var canWrite = S.canWrite, flush = S.flush;
  function edit(k, v) { S.edit(k, v); }
  function focusKey() {
    var el = document.activeElement;
    return el && el.dataset && el.dataset.k && !el.readOnly ? el.dataset.k : "";
  }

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
      '<h3>같은 조로 자세히 쓰기</h3><div class="gp-btns" style="margin-top:0"><a class="btn small" href="../design/index.html?g=' + r.code + '">📝 탐구 설계</a><a class="btn small" href="../results/index.html?g=' + r.code + '">📊 결과 정리</a></div>' +
      '<p class="gp-save" id="gp-save" role="status">' + (admin ? "선생님은 읽기만 할 수 있어요." : "저절로 저장되지만, 다 쓰면 💾 임시저장도 눌러 주세요.") + "</p>" +
      '<div class="gp-btns">' + (admin ? "" : '<button class="btn" type="button" data-gsave>💾 임시저장</button>') + '<button class="btn ghost small" type="button" id="gp-print">🖨️ 인쇄하기</button>' +
      (admin ? '<button class="btn ghost small" type="button" id="gp-lock"></button><button class="btn ghost small" type="button" id="gp-del">🗑️ 이 조 지우기</button>' : "") + "</div></div>";
    $("gp-report").innerHTML = '<div class="gp-print-head"><h1 id="gp-ptitle"></h1><p id="gp-pnames"></p></div>' +
      (admin ? '<form class="box gp-say no-print" id="gp-sayform" onsubmit="return false"><h2>💌 선생님 한마디</h2><textarea id="gp-sayin" maxlength="2000" aria-label="선생님 한마디" placeholder="조원 모두에게 보여요"></textarea><div class="row"><button class="btn small" type="submit">보내기</button></div></form>'
             : '<div class="box gp-say no-print" id="gp-saybox" hidden><h2>💌 선생님 한마디</h2><p id="gp-saytext"></p></div>') +
      SECTIONS.map(function (s) {
        return '<section class="box"><h2 id="' + s.id + '">' + s.title + "</h2>" + (s.table ? '<div id="gp-table"></div>' : "") +
          s.fields.map(field).join("") + (s.people ? '<div id="gp-mine"></div>' : "") + "</section>";
      }).join("") + (admin ? "" : '<div class="row gp-end"><button class="btn" type="button" data-gsave>💾 임시저장</button></div>');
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
      fresh([r.code]).then(function (gs) { if (gs.length && askDelete(gs)) return removeAll(gs); }).catch(function (e) { toast(why(e)); });
    };
    $("gp-people").onclick = function (e) {
      var b = e.target.closest("[data-kick]"); if (!b || !confirm(b.dataset.name + " 학생을 이 조에서 뺄까요? 쓴 글은 남아요.")) return;
      fs.updateDoc(ref(r.code), { uids: fs.arrayRemove(b.dataset.kick) }).catch(fail);
    };
  }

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
      var n = rowsOf(r), to = Math.min(S.MAX_ROWS, Math.max(1, n + +b.dataset.rows)); if (to === n) return;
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
    var g = r.g, ps = people(g), who = ps.map(function (p) { return p.uid; }).join();
    $("gp-title").textContent = g.cls + " " + g.name + (g.task ? " · " + g.task : "");
    $("gp-ptitle").textContent = g.cls + " " + g.name + " 탐구 보고서" + (g.task ? ": " + g.task : "");
    $("gp-pnames").textContent = "함께 쓴 사람: " + ps.map(function (p) { return p.sid + " " + p.name; }).join(", ");
    if (r.who !== who) {
      r.who = who;
      var focus = focusKey();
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
      S.put(el, v);
      grow(el);
    });
    $("gp-tctl").querySelectorAll("button, select").forEach(function (b) { b.disabled = !ok; });
    drawChart(r);
    SECTIONS.forEach(function (s) {
      var ks = s.people ? ps.map(function (p) { return "me_" + p.uid; }) : s.fields.map(function (f) { return f.k; });
      var n = ks.filter(function (k) { return (r.val[k] || "").trim(); }).length;
      document.querySelector('[data-done="' + s.id + '"]').textContent = ks.length && n === ks.length ? "✅" : n + "/" + ks.length;
    });
    document.querySelectorAll("[data-gsave]").forEach(function (b) { b.disabled = !ok; });
    if (admin) $("gp-lock").textContent = g.open ? "🔒 쓰기 닫기" : "🔓 쓰기 열기";
    else {
      $("gp-saybox").hidden = !g.say; $("gp-saytext").textContent = g.say || "";
      if (!g.open) saveText("🔒 선생님이 쓰기를 닫았어요. 읽기만 할 수 있어요.");
    }
    drawHere(r);
  }
  function drawHere(r) {
    var g = r.g, at = {};
    document.querySelectorAll("#gp-people [data-at]").forEach(function (el) { el.textContent = ""; });
    S.writing(r).forEach(function (w) {
      at[w.k] = w.u; var el = document.querySelector('[data-at="' + w.u + '"]'); if (el) el.textContent = "쓰는 중 ✏️";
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
  $("gp-room").addEventListener("click", function (e) { if (e.target.closest("[data-gsave]")) S.saveNow(); });
  document.addEventListener("keydown", function (e) { if (R && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); S.saveNow(); } });
  $("gp-report").addEventListener("focusin", S.sendHere);
  $("gp-report").addEventListener("focusout", S.sendHere);
  window.addEventListener("resize", function () { document.querySelectorAll("#gp-report textarea").forEach(grow); });
})();
