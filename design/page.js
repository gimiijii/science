// 탐구 설계: 초안 / 최종안(탐구버디와 함께) 두 개를 따로 저장해요
(function () {
  var f = document.getElementById("design");
  var proc = document.getElementById("proc");
  var VER_NAME = { draft: "초안", final: "탐구버디와 함께한 최종안" };
  var VER_TIP = {
    draft: "먼저 혼자 힘으로 끝까지 써 보세요. 틀려도 괜찮아요! 막히면 힌트를 눌러 보세요.",
    final: "탐구버디와 초안을 같이 읽고 고쳐 써요. '초안 내용 불러오기'를 누르면 초안에서 시작할 수 있어요."
  };
  // 학번·이름은 로그인 정보에서 가져와요
  function me() {
    var u = (window.scienceCloud && window.scienceCloud.user && window.scienceCloud.user()) || (window.siteAuth && window.siteAuth.who && window.siteAuth.who()) || {};
    return { sid: String(u.sid || "").trim(), name: String(u.name || "").trim() };
  }
  function meText() { var m = me(); return [m.sid, m.name].filter(Boolean).join(" "); }
  var ver = store.get("design:ver", "draft");
  if (!VER_NAME[ver]) ver = "draft";

  // 예전 버전 페이지에 적어 둔 내용이 있으면 초안으로 옮겨요
  (function migrate() {
    var old = store.get("form:design", null);
    if (!old || old._v2 || store.get("design:draft", null)) return;
    var steps = String(old.procedure || "").split(/\n+/).map(function (s) { return s.replace(/^\s*\d+[.)]\s*/, "").trim(); }).filter(Boolean);
    store.set("design:draft", {
      name: old.name || "", date: old.date || "", question: old.question || "",
      ivTerm: old.iv || "", dvTerm: old.dv || "", cv1: old.cv || "",
      materials: old.materials || "", safetyEtc: old.safety || "", steps: steps
    });
  })();

  // ---------- 저장 / 불러오기 ----------
  function stepEls() { return proc.querySelectorAll("textarea"); }
  function addStep(val, focus) {
    var li = document.createElement("li");
    li.innerHTML = '<textarea rows="2" aria-label="실험 과정"></textarea><button type="button" class="x" aria-label="이 줄 지우기">✖</button>';
    li.querySelector("textarea").value = val || "";
    proc.appendChild(li);
    if (focus) li.querySelector("textarea").focus();
  }
  var pain = null;
  function collect() {
    var o = { safe: [] };
    Array.prototype.forEach.call(f.elements, function (el) {
      if (!el.name) return;
      if (el.type === "checkbox") { if (el.checked) o[el.name].push(el.value); }
      else if (el.type === "radio") { if (el.checked) o[el.name] = el.value; else if (o[el.name] == null) o[el.name] = ""; }
      else o[el.name] = el.value;
    });
    o.steps = [].map.call(stepEls(), function (t) { return t.value; });
    if (pain) o.pain = pain; // 고른 불편함 { id, title, why, place, counted }
    return o;
  }
  function save() {
    var d = collect();
    store.set("design:" + ver, d);
    if (ver === "final" || !hasContent(store.get("design:final", null))) shareSummary(d);
    if (window.markDirty) window.markDirty();
    refresh();
  }
  // 결과 정리 페이지가 읽는 요약 (science:form:design)
  function shareSummary(d) {
    function t(x) { return String(x || "").trim(); }
    var unit = function (a, u) { return t(a) + (t(a) && t(u) ? "(" + t(u) + ")" : ""); };
    store.set("form:design", {
      _v2: true,
      question: t(d.question), hypothesis: "",
      iv: unit(d.ivTerm, d.ivUnit), dv: unit(d.dvTerm, d.dvUnit),
      cv: [1, 2, 3, 4, 5, 6].map(function (i) { return t(d["cv" + i]); }).filter(Boolean).join(", "),
      name: meText(), date: t(d.date),
      materials: t(d.materials),
      procedure: (d.steps || []).map(t).filter(Boolean).map(function (s, i) { return (i + 1) + ". " + s; }).join("\n")
    });
  }
  function fill(d) {
    d = d || {};
    lastBuilt = null;
    pain = d.pain && d.pain.title ? d.pain : null;
    drawPain();
    Array.prototype.forEach.call(f.elements, function (el) {
      if (!el.name) return;
      if (el.type === "checkbox") el.checked = (d.safe || []).indexOf(el.value) >= 0;
      else if (el.type === "radio") el.checked = !!d[el.name] && el.value === (el.name === "qDir" ? upDown(d.qDir) : d[el.name]);
      else el.value = d[el.name] != null ? d[el.name] : "";
    });
    drawJosa();
    if (!f.reps.value) f.reps.value = "3";
    if (!window.GROUP_CODE) { // 탐구 No.는 고른 보고서 번호로 저절로 적어요 (예전에 다르게 적은 번호는 그대로 둬요)
      if (!f.no.value.trim()) f.no.value = window.REPORT_NO;
      f.no.readOnly = f.no.value === String(window.REPORT_NO);
    }
    proc.innerHTML = "";
    var steps = d.steps && d.steps.length ? d.steps : ["", "", ""];
    steps.forEach(function (s) { addStep(s); });
    refresh();
    document.dispatchEvent(new Event("topic:fill")); // 선생님이 정한 주제면 assets/topics.js가 채워요
  }
  function hasContent(d) {
    if (!d) return false;
    return Object.keys(d).some(function (k) {
      if (k === "reps" || k === "no") return false;
      var v = d[k];
      return Array.isArray(v) ? v.some(function (x) { return String(x).trim(); }) : String(v || "").trim();
    });
  }
  function setVer(v) {
    ver = v; store.set("design:ver", v);
    document.querySelectorAll("[data-ver]").forEach(function (b) {
      b.setAttribute("aria-selected", b.dataset.ver === v ? "true" : "false");
    });
    document.getElementById("g-copy").hidden = v !== "final";
    document.getElementById("ver-tip").textContent = VER_TIP[v];
    document.getElementById("print-title").textContent = "탐구 설계하기 (" + VER_NAME[v] + ")" + (meText() ? " · " + meText() : "");
    fill(store.get("design:" + v, {}));
  }

  f.addEventListener("input", save);
  f.addEventListener("change", save);
  proc.addEventListener("click", function (e) {
    if (!e.target.classList.contains("x")) return;
    e.target.parentNode.remove();
    if (!stepEls().length) addStep("");
    save();
  });
  document.getElementById("proc-add").addEventListener("click", function () { addStep("", true); save(); });
  document.querySelectorAll("[data-ver]").forEach(function (b) {
    b.addEventListener("click", function () { setVer(b.dataset.ver); });
  });
  document.getElementById("g-copy").addEventListener("click", function () {
    var draft = store.get("design:draft", {});
    if (!hasContent(draft)) { toast("초안에 적은 내용이 아직 없어요"); return; }
    if (hasContent(collect()) && !confirm("최종안에 적은 내용을 초안 내용으로 바꿀까요?")) return;
    store.set("design:final", JSON.parse(JSON.stringify(draft)));
    fill(draft); save();
    toast("초안을 불러왔어요. 이제 같이 고쳐 볼까요? 🐥");
  });

  // ---------- 1. 질문 만들기 ----------
  function josa(word, a, b) {
    var c = word.charCodeAt(word.length - 1);
    if (c < 0xac00 || c > 0xd7a3) return a + "/" + b;
    return (c - 0xac00) % 28 ? a : b;
  }
  // 예전에 고른 말(높이면, 약하게 하면 …)도 늘리면/줄이면으로 보여 줘요
  function upDown(v) { return !v ? "" : /줄|감소|낮|약하|짧/.test(v) ? "줄이면" : "늘리면"; }
  function drawJosa() { // 적은 낱말에 맞는 조사 보여 주기
    var t = f.qThing.value.trim(), r = f.qResult.value.trim();
    document.getElementById("q-j1").textContent = t ? josa(t, "을", "를") : "을/를";
    document.getElementById("q-j2").textContent = r ? josa(r, "은", "는") : "은/는";
  }
  f.qThing.addEventListener("input", drawJosa);
  f.qResult.addEventListener("input", drawJosa);
  var VERB = { "늘리면": "늘린다", "줄이면": "줄인다" };
  // 네 군데를 다 채우면 { t, d, r, q(질문), iv1 }, 아니면 null
  function builtQuestion() {
    var t = f.qThing.value.trim(), d = f.qDir.value, r = f.qResult.value.trim(), e = f.qRes.value;
    if (!t || !r || !d || !e) return null;
    var head = t + josa(t, "을", "를") + " ";
    return { t: t, r: r, q: head + d + " " + r + josa(r, "은", "는") + " " + e, iv1: head + VERB[d] };
  }
  // 빈칸을 고칠 때마다 탐구 질문과 2번 변인 칸을 따라 바꿔요. 직접 쓰거나 고친 글은 건드리지 않아요.
  var lastBuilt = null; // 바로 전에 저절로 만든 문장
  function autoQuestion(force) {
    var b = builtQuestion(), was = lastBuilt || {}; if (!b) return;
    function follow(name, now, before) {
      var v = f[name].value.trim();
      if (!v || v === before) f[name].value = now;
    }
    if (force) f.question.value = b.q; else follow("question", b.q, was.q);
    if (f.question.value !== b.q) return;
    follow("ivTerm", b.t, was.t); follow("iv1", b.iv1, was.iv1); follow("dvTerm", b.r, was.r);
  }
  // 폼의 저장(save)보다 먼저 움직여요: 이 칸들에서 바로 듣고, 저장은 폼까지 올라간 다음에 해요
  document.querySelectorAll("#st1 .qline").forEach(function (el) {
    el.addEventListener("input", function () { autoQuestion(); });
  });
  document.getElementById("q-make").addEventListener("click", function () {
    if (!confirm("지금 적힌 탐구 질문을 위 빈칸으로 만든 질문으로 바꿀까요?")) return;
    autoQuestion(true); save(); f.question.focus();
  });

  // ---------- 1. 불편함 기록소에서 불러오기 ----------
  // Firestore "discomforts"를 읽고, 그 불편함으로 탐구하면 "나도!"(likes)를 1 올려요.
  // 고른 불편함은 초안/최종안에 pain 으로 같이 저장돼요.
  var FACES = { 1: "😐", 2: "😣", 3: "😫" };
  var pains = null, painLoading = false, painMe = {};
  function pid(k) { return document.getElementById("pain-" + k); }
  // 고르는 상자는 하나예요. 탐구 정보를 열면 주제 칸 아래에, 탐구 질문을 열면 맨 아래에 보여요.
  function inTopic() { return !!document.querySelector("#st0 #pain"); }
  function placePain(id) {
    var box = document.getElementById("pain");
    if (id === "st0") document.querySelector("#st0 > .done-bar").insertAdjacentElement("beforebegin", box);
    if (id === "st1") document.querySelector("#st1 > .done-bar").insertAdjacentElement("beforebegin", box);
    // 고른 불편함: 탐구 질문에서는 맨 위에 보여요
    if (id === "st1") document.querySelector("#st1 > h2").insertAdjacentElement("afterend", pid("pick"));
    else box.prepend(pid("pick"));
    pid("panel").hidden = true;
    lockPain(); drawPain();
  }
  // 선생님이 정한 주제는 바꿀 수 없으니 주제 칸 아래에서는 숨겨요 (질문 칸에서는 볼 수 있어요)
  function lockPain() { document.getElementById("pain").hidden = inTopic() && f.topic.readOnly; }
  document.addEventListener("topics:change", lockPain);
  // 고른 불편함을 탐구 주제에 적어요. 직접 쓴 주제는 물어보고 바꿔요.
  function painToTopic(title, before) {
    var now = f.topic.value.trim();
    if (f.topic.readOnly || now === title) return true;
    if (now && now !== before) {
      if (!inTopic()) return true; // 질문 칸에서 고를 때는 직접 쓴 주제를 그대로 둬요
      if (!confirm("지금 적힌 탐구 주제를 고른 불편함으로 바꿀까요?")) return false;
    }
    f.topic.value = title;
    return true;
  }
  // 손으로 쓴 것처럼 알려서, 위쪽 보고서 목록의 제목도 새 주제로 바로 바뀌게 해요 (assets/reports.js가 document의 input을 들어요)
  function savePain() { save(); document.dispatchEvent(new Event("input")); }
  function drawPain() {
    var box = pid("pick");
    box.hidden = !pain;
    box.innerHTML = pain ? '<div><b class="pain-t">' + esc(pain.title) + "</b>" +
      (pain.place ? ' <span class="pain-tag">' + esc(pain.place) + "</span>" : "") +
      (pain.why ? '<p><b>왜?</b> ' + esc(pain.why) + "</p>" : "") +
      "</div>" +
      '<button type="button" class="btn ghost small" id="pain-off">빼기</button>' : "";
    pid("help").hidden = !!pain;
    pid("help").textContent = "친구들과 내가 적은 불편함을 골라 탐구 주제로 정해요. (꼭 안 해도 돼요)";
    painLabel();
  }
  function painLabel() {
    var open = !pid("panel").hidden;
    pid("open").setAttribute("aria-expanded", open ? "true" : "false");
    pid("open").textContent = open ? "▲ 목록 닫기" : pain ? "다른 불편함 고르기" : "불편함 기록소에서 찾아보기";
  }
  function painStatus(msg) { pid("st").textContent = msg; pid("st").hidden = !msg; }
  function isMyPain(x) { return x.sid === painMe.sid && (!painMe.year || !x.year || x.year === painMe.year); }
  function drawPains() {
    if (!pains) { pid("list").innerHTML = ""; return; }
    var mine = pid("who").value === "mine", place = pid("place").value;
    var shown = pains.filter(function (x) { return (!mine || isMyPain(x)) && (!place || x.place === place); });
    if (pid("sort").value === "like") shown.sort(function (a, b) { return b.likes - a.likes; });
    painStatus(shown.length ? "마음에 드는 불편함을 눌러 보세요. (" + shown.length + "개)" :
      mine ? "🐣 여기에 맞는 내 글이 없어요. 불편함 기록소에서 먼저 적어 볼까요?" : "🐣 여기에 맞는 글이 아직 없어요.");
    pid("list").innerHTML = shown.map(function (x) {
      return '<button type="button" class="pain-card" data-pain="' + esc(x.id) + '"><b>' + (FACES[x.level] || "😣") + " " + esc(x.title) + "</b>" +
        (x.why ? "<span>" + esc(x.why) + "</span>" : "") +
        '<small><i class="pain-tag">' + esc(x.place) + "</i>" + (isMyPain(x) ? '<i class="pain-tag mine">내 글</i>' : "") + "🙋 " + x.likes + "</small></button>";
    }).join("");
  }
  function painDb() {
    return window.siteAuth.ready.then(function (a) {
      return import("https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js").then(function (fs) {
        return { fs: fs, db: fs.getFirestore(a.app), profile: a.profile };
      });
    });
  }
  // 탐구 질문까지 쓰고 완료·다음·임시저장을 누르면 "나도!"를 1 올려요.
  // 한 사람이 한 글에 한 번만: 게시판의 나도! 버튼과 같은 기록(records:liked)을 써요.
  function countPain() {
    var p = pain;
    if (!p || !p.id || p.counted || !f.question.value.trim()) return;
    var liked = store.get("records:liked", {});
    p.counted = true;
    if (liked[p.id]) return;
    liked[p.id] = 1; store.set("records:liked", liked);
    painDb().then(function (F) {
      return F.fs.updateDoc(F.fs.doc(F.db, "discomforts", p.id), { likes: F.fs.increment(1) });
    }).then(function () {
      (pains || []).forEach(function (x) { if (x.id === p.id) x.likes++; });
      drawPains();
    }).catch(function (e) { // 못 올렸으면 다음에 저장할 때 다시 해요
      console.warn("나도! 올리기 실패", e);
      p.counted = false;
      var l = store.get("records:liked", {}); delete l[p.id]; store.set("records:liked", l);
      if (pain === p) store.set("design:" + ver, collect());
    });
  }
  function loadPains() {
    if (painLoading) return;
    painLoading = true; pains = null; drawPains(); painStatus("불편함을 불러오는 중이에요…");
    painDb().then(function (F) {
      painMe = { sid: F.profile.sid, year: Number(F.profile.year) || 0 };
      return F.fs.getDocs(F.fs.query(F.fs.collection(F.db, "discomforts"), F.fs.orderBy("time", "desc"), F.fs.limit(300)));
    }).then(function (snap) {
      pains = snap.docs.map(function (doc) {
        var v = doc.data();
        return { id: doc.id, sid: v.sid || "", year: Number(v.year) || 0, title: v.title || "", why: v.why || "", place: v.place || "기타", level: v.level || 2, likes: v.likes || 0, hidden: !!v.hidden };
      }).filter(function (x) { // 게시판처럼 우리 학년도 글만 (선생님은 전체)
        return !x.hidden && x.title && (!painMe.year || x.year === painMe.year);
      });
      drawPains();
    }).catch(function (e) {
      console.warn("불편함 불러오기 실패", e);
      painStatus("불편함을 불러오지 못했어요. 인터넷 연결을 확인하고 새로고침을 눌러 주세요.");
    }).then(function () { painLoading = false; });
  }
  function showPains(open) {
    pid("panel").hidden = !open; painLabel();
    if (open && !pains) loadPains();
  }
  pid("open").addEventListener("click", function () { showPains(pid("panel").hidden); });
  pid("reload").addEventListener("click", loadPains);
  // 거르기 칸은 저장할 내용이 아니라서 폼 저장으로 넘기지 않아요
  ["input", "change"].forEach(function (ev) {
    pid("panel").addEventListener(ev, function (e) { e.stopPropagation(); if (ev === "change") drawPains(); });
  });
  pid("list").addEventListener("click", function (e) {
    var b = e.target.closest("[data-pain]"); if (!b) return;
    var x = pains.filter(function (p) { return p.id === b.dataset.pain; })[0]; if (!x) return;
    var before = pain ? pain.title : "";
    if (!painToTopic(x.title, before)) return;
    pain = { id: x.id, title: x.title, why: x.why, place: x.place };
    showPains(false); drawPain(); savePain();
    pid("pick").scrollIntoView({ block: "center" });
    if (inTopic()) { f.topic.focus({ preventScroll: true }); toast("불편함을 가져왔어요. 주제는 고쳐 써도 돼요 🐥"); return; }
    f.qThing.focus({ preventScroll: true });
    toast("불편함을 가져왔어요. 이제 질문을 만들어 볼까요? 🐥");
  });
  pid("pick").addEventListener("click", function (e) {
    if (e.target.id !== "pain-off") return;
    if (f.topic.value.trim() === pain.title && !f.topic.readOnly) f.topic.value = ""; // 불편함에서 온 주제도 같이 빼요
    pain = null; drawPain(); savePain(); pid("open").focus();
  });

  // ---------- 3. 통제 변인 아이디어 ----------
  document.getElementById("cv-pick").addEventListener("click", function (e) {
    if (e.target.tagName !== "BUTTON") return;
    for (var i = 1; i <= 6; i++) {
      var el = f["cv" + i];
      if (!el.value.trim()) { el.value = e.target.textContent; el.focus(); el.select(); save(); return; }
    }
    toast("6칸이 모두 찼어요");
  });

  // ---------- 4. 준비물 / 결과표 ----------
  document.getElementById("mat-fill").addEventListener("click", function () {
    var cur = f.materials.value;
    var add = [f.ivTool.value, f.dvTool.value].map(function (s) { return s.trim(); })
      .filter(function (s) { return s && cur.indexOf(s) < 0; });
    if (!add.length) { toast(f.ivTool.value || f.dvTool.value ? "이미 다 들어 있어요" : "2번에 도구를 먼저 적어 주세요"); return; }
    f.materials.value = (cur.trim() ? cur.trim().replace(/[,\s]*$/, ", ") : "") + add.join(", ");
    save(); toast("도구를 가져왔어요");
  });

  function conditions() {
    var unit = f.ivUnit.value.trim();
    return f.iv2.value.split(/[,，、\/]/).map(function (p) {
      p = p.trim(); if (!p) return "";
      var m = p.match(/(-?\d+(?:\.\d+)?)\s*([^\d\s]*)$/);
      if (m) return m[1] + ((m[2] || unit) ? " " + (m[2] || unit) : "");
      return p;
    }).filter(Boolean);
  }
  function reps() { return parseInt(f.reps.value, 10) || 3; }
  function drawPreview() {
    var c = conditions(), n = reps();
    var rows = c.length ? c : ["조건 1", "조건 2", "조건 3"];
    var dv = f.dvTerm.value.trim(), du = f.dvUnit.value.trim();
    var h = '<table class="data"><thead><tr><th>' + esc(f.ivTerm.value.trim() || "조작 변인") + "</th>";
    for (var i = 1; i <= n; i++) h += "<th>" + i + "회</th>";
    h += "<th>평균</th></tr></thead><tbody>";
    rows.forEach(function (r) {
      h += "<tr><td" + (c.length ? "" : ' style="color:#c9b458;font-weight:400"') + ">" + esc(r) + "</td>";
      for (var i = 0; i <= n; i++) h += "<td>·</td>";
      h += "</tr>";
    });
    h += "</tbody></table>";
    h += '<p class="ex">' + (dv ? "칸에는 <b>" + esc(dv) + (du ? " (" + esc(du) + ")" : "") + "</b>을(를) 적어요." : "2번에 종속 변인을 적으면 무엇을 기록할지 알려 줄게요.") +
      (c.length ? "" : " 구체화2에 숫자를 쉼표로 나눠 쓰면 조건이 채워져요.") + "</p>";
    document.getElementById("preview").innerHTML = h;
  }
  document.getElementById("to-results").addEventListener("click", function () {
    var c = conditions();
    if (!c.length) { toast("구체화2에 조건을 먼저 적어 주세요"); return; }
    var old = store.get("rows", []);
    var used = old.some(function (r) { return r.some(function (v) { return String(v).trim(); }); });
    if (used && !confirm("결과 정리 페이지의 표를 새 조건으로 바꿀까요? (전에 적은 숫자는 지워져요)")) return;
    store.set("rows", c.map(function (x) { return [x, "", "", "", "", ""]; }));
    store.set("trials", Math.min(reps(), 5));
    var res = store.get("form:results", {});
    var t = function (x) { return String(x || "").trim(); };
    if (!res.title) res.title = t(f.question.value);
    if (!res.xname) res.xname = t(f.ivTerm.value) + (t(f.ivUnit.value) ? "(" + t(f.ivUnit.value) + ")" : "");
    if (!res.yname) res.yname = t(f.dvTerm.value) + (t(f.dvUnit.value) ? "(" + t(f.dvUnit.value) + ")" : "");
    if (!res.cv) res.cv = [1, 2, 3, 4, 5, 6].map(function (i) { return t(f["cv" + i].value); }).filter(Boolean).join(", ");
    if (!res.who) res.who = meText();
    store.set("form:results", res);
    toast("표를 보냈어요! 결과 정리 페이지에서 이어서 써요 📊");
  });

  // ---------- 진행 상황 / 스스로 점검 ----------
  var DIR = /(늘리|줄이|증가|감소|높이|낮추|세게|세지|약하게|약해|길게|짧게|크게|작게|많게|적게|올리|내리|빠르게|느리게|두껍게|얇게|진하게|묽게)/;
  function filledCv() { return [1, 2, 3, 4, 5, 6].filter(function (i) { return f["cv" + i].value.trim(); }).length; }
  function filledSteps() { return [].filter.call(stepEls(), function (t) { return t.value.trim(); }); }
  function refresh() {
    var q = f.question.value.trim();
    var qc = { dir: DIR.test(q), res: q.length > 10 && /(될까|달라|변할|할까|일까|질까|날까|들까)/.test(q), mark: /\?$/.test(q) };
    // 고칠 곳이 있을 때만 한 줄로 알려 줘요
    document.getElementById("q-tip").textContent = !q ? "" :
      !qc.dir ? "무엇을 어떻게 바꾸는지 넣어 볼까요? (늘리면, 줄이면, 높이면…)" :
      !qc.res ? "그러면 무엇이 달라질지 넣어 볼까요? (늘어날까, 줄어들까…)" :
      !qc.mark ? "물음표(?)로 끝내 볼까요?" : "";
    var built = builtQuestion();
    if (built) lastBuilt = built;
    document.getElementById("q-make").hidden = !built || !q || q === built.q;

    var st = [
      ["1 질문", !!q],
      ["2 변인", !!(f.ivTerm.value.trim() && f.dvTerm.value.trim())],
      ["3 통제 변인", filledCv() >= 3],
      ["4 실험 설계", !!(f.materials.value.trim() && filledSteps().length)]
    ];
    var done = st.filter(function (s) { return s[1]; }).length;
    document.getElementById("p-bar").style.width = (done / st.length * 100) + "%";
    document.getElementById("p-text").textContent = done === st.length ? "다 썼어요! 🎉 스스로 점검을 확인해요" : done + " / " + st.length + " 단계 완료";
    document.getElementById("p-jump").innerHTML = st.map(function (s, i) {
      return '<a href="#st' + (i + 1) + '"' + (s[1] ? ' class="done"' : "") + ">" + (s[1] ? "✓ " : "") + s[0] + "</a>";
    }).join("");

    var steps = filledSteps();
    var iv = f.ivTerm.value.trim();
    var checks = [
      [qc.dir && qc.mark, "탐구 질문에 '어떻게 바꾸는지'가 구체적으로 들어 있어요", "늘리면, 줄이면, 높이면처럼 방향이 보이게 써요."],
      [iv && !/[,，、]|(와|과|및) /.test(iv), "조작 변인은 딱 한 가지예요", "두 가지를 한꺼번에 바꾸면 무엇 때문인지 알 수 없어요."],
      [conditions().length >= 3, "조작 변인을 3단계 이상으로 나눴어요", "예) 0, 1.5, 3, 4.5 V처럼 조건이 여러 개면 변화가 잘 보여요."],
      [f.dvTool.value.trim() && f.dvUnit.value.trim(), "종속 변인을 어떤 도구로, 어떤 단위로 잴지 정했어요", "숫자로 재야 결과표와 그래프를 그릴 수 있어요."],
      [filledCv() >= 3, "통제 변인을 3개 이상 찾았어요", "결과에 영향을 줄 수 있는 것을 더 떠올려 봐요."],
      [steps.length >= 3 && steps.some(function (t) { return /\d/.test(t.value); }), "실험 과정이 3단계 이상이고 숫자가 들어 있어요", "'조금' 대신 '10 mL'처럼 숫자로 쓰면 친구도 똑같이 할 수 있어요."],
      [reps() >= 2, "조건마다 2번 이상 반복해요", "여러 번 재서 평균을 내면 더 믿을 수 있어요."]
    ];
    document.getElementById("selfcheck").innerHTML = checks.map(function (c) {
      return "<li" + (c[0] ? ' class="ok"' : "") + ">" + c[1] + (c[0] ? "" : "<small>" + c[2] + "</small>") + "</li>";
    }).join("") + '<li>탐구버디가 내 실험 과정을 읽고 그대로 따라 할 수 있나요?<small>버디에게 소리 내어 읽어 달라고 하고, 헷갈리는 곳을 고쳐요.</small></li>';
    drawPreview();
    markChanges();
    if (window.renderOverview) window.renderOverview();
  }

  // ---------- 최종안: 초안과 달라진 곳을 빨간색으로 ----------
  var SKIP = { qThing: 1, qDir: 1, qResult: 1, qRes: 1 };
  function words(t) { return String(t || "").trim().split(/(\s+)/).filter(function (w) { return w !== ""; }); }
  function wordDiff(a, b) { // a = 초안, b = 최종안 → [종류, 낱말]
    var A = words(a), B = words(b), n = A.length, m = B.length, i, j;
    var L = []; for (i = 0; i <= n; i++) { L.push(new Array(m + 1).fill(0)); }
    for (i = n - 1; i >= 0; i--) for (j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    var out = []; i = 0; j = 0;
    while (i < n && j < m) {
      if (A[i] === B[j]) { out.push(["=", A[i]]); i++; j++; }
      else if (L[i + 1][j] >= L[i][j + 1]) out.push(["-", A[i++]]);
      else out.push(["+", B[j++]]);
    }
    while (i < n) out.push(["-", A[i++]]);
    while (j < m) out.push(["+", B[j++]]);
    return out;
  }
  function diffHtml(a, b) {
    return wordDiff(a, b).map(function (d) {
      if (/^\s+$/.test(d[1])) return d[0] === "-" ? "" : " ";
      var w = esc(d[1]);
      return d[0] === "=" ? w : d[0] === "-" ? "<del>" + w + "</del> " : "<ins>" + w + "</ins> ";
    }).join("").replace(/\n/g, "<br>");
  }
  function wasBox(el, show, html) {
    var host = el.parentNode.classList.contains("n") || el.parentNode.tagName === "LI" ? el.parentNode : null;
    var box = host ? host.querySelector(":scope > .was") : (el.nextElementSibling && el.nextElementSibling.classList.contains("was") ? el.nextElementSibling : null);
    if (!show) { if (box) box.remove(); return; }
    if (!box) {
      box = document.createElement("details"); box.className = "was";
      box.innerHTML = '<summary>바뀜 · 초안과 비교</summary><div></div>';
      if (host) host.appendChild(box); else el.insertAdjacentElement("afterend", box);
    }
    box.querySelector("div").innerHTML = html;
  }
  function markChanges() {
    var on = ver === "final", d = on ? store.get("design:draft", {}) : {}, count = 0;
    function check(el, before) {
      var now = String(el.value || "").trim(), was = String(before == null ? "" : before).trim();
      if (el.name === "reps" && !before) was = "3";
      if (el.name === "no" && !was) was = now; // 저절로 적힌 번호는 고친 것이 아니에요
      var ch = on && now !== was && (now || was);
      el.classList.toggle("changed", !!ch);
      if (ch) count++;
      var label = el.tagName === "SELECT" ? "" : "<b>초안:</b> " + (was ? esc(was).replace(/\n/g, "<br>") : "<i>(비어 있었어요)</i>") + "<br><b>바뀐 곳:</b> " + (now ? diffHtml(was, now) : "<i>(지웠어요)</i>");
      wasBox(el, ch && el.tagName !== "SELECT", label);
    }
    Array.prototype.forEach.call(f.elements, function (el) {
      if (!el.name || SKIP[el.name] || el.type === "checkbox") return;
      check(el, d[el.name]);
    });
    var ds = d.steps || [];
    [].forEach.call(stepEls(), function (t, i) { check(t, ds[i]); });
    var tip = document.getElementById("ver-tip");
    tip.textContent = VER_TIP[ver] + (on ? (count ? " 초안과 달라진 칸 " + count + "곳은 빨간 글씨로 보여요." : " 초안과 달라진 칸은 빨간 글씨로 보여요.") : "");
  }


  document.getElementById("g-text").addEventListener("click", function () {
    var d = collect(), L = [];
    function v(x) { return String(x || "").trim() || "-"; }
    L.push("[탐구 설계하기 - " + VER_NAME[ver] + "]");
    L.push("학번: " + v(me().sid) + " / 이름: " + v(me().name) + " / 탐구 No.: " + v(d.no) + " / 날짜: " + v(d.date));
    L.push("탐구 주제: " + v(d.topic), "");
    if (d.pain) L.push("찾은 불편함: " + d.pain.title + (d.pain.why ? " (왜? " + d.pain.why + ")" : ""), "");
    L.push("1. 탐구 질문: " + v(d.question), "");
    L.push("2. 변인 정하기");
    L.push("- 조작 변인: " + v(d.ivTerm) + " / 도구: " + v(d.ivTool) + " / 단위: " + v(d.ivUnit));
    L.push("  구체화1: " + v(d.iv1), "  구체화2: " + v(d.iv2), "  구체화3: " + v(d.iv3));
    L.push("- 종속 변인: " + v(d.dvTerm) + " / 도구: " + v(d.dvTool) + " / 단위: " + v(d.dvUnit));
    L.push("  측정 방법: " + v(d.dvHow), "");
    L.push("3. 통제 변인: " + ([1, 2, 3, 4, 5, 6].map(function (i) { return String(d["cv" + i] || "").trim(); }).filter(Boolean).join(", ") || "-"), "");
    L.push("4. 실험 설계", "- 준비물: " + v(d.materials), "- 실험 과정:");
    d.steps.filter(function (s) { return s.trim(); }).forEach(function (s, i) { L.push("  " + (i + 1) + ". " + s.trim()); });
    L.push("- 반복 횟수: 조건마다 " + v(d.reps) + "회");
    var text = L.join("\n");
    function fallback() {
      var t = document.createElement("textarea"); t.value = text; document.body.appendChild(t); t.select();
      try { document.execCommand("copy"); toast("복사했어요! 원하는 곳에 붙여 넣으세요 📋"); } catch (e) { toast("복사가 안 돼요. 인쇄 버튼을 써 주세요"); }
      t.remove();
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () { toast("복사했어요! 원하는 곳에 붙여 넣으세요 📋"); }, fallback);
    } else fallback();
  });
  window.addEventListener("beforeprint", function () {
    document.getElementById("print-title").textContent = "탐구 설계하기 (" + VER_NAME[ver] + ")" + (meText() ? " · " + meText() : "");
  });

  // ---------- 한눈에 보기 / 단계별 쓰기 ----------
  var ov = document.getElementById("overview");
  var infoBox = f.querySelector(":scope > .box:not(.step)");
  if (infoBox) infoBox.id = "st0";
  var SECS = [
    { id: "st0", n: "0", title: "탐구 정보", wide: true },
    { id: "st1", n: "1", title: "탐구 질문", wide: true },
    { id: "st2", n: "2", title: "변인 정하기" },
    { id: "st3", n: "3", title: "통제 변인" },
    { id: "st4", n: "4", title: "실험 설계", wide: true }
  ];
  var openId = null;
  // 각 단계 아래에 완료 버튼
  SECS.forEach(function (sc, i) {
    var sec = document.getElementById(sc.id); if (!sec) return;
    var bar = document.createElement("div");
    bar.className = "done-bar no-print";
    bar.innerHTML = (i > 0 ? '<button type="button" class="btn ghost" data-go-sec="' + SECS[i - 1].id + '">← 이전 단계</button>' : "") +
      '<button type="button" class="btn done-btn" data-close>완료</button>' +
      (i < SECS.length - 1 ? '<button type="button" class="btn ghost" data-go-sec="' + SECS[i + 1].id + '">다음 단계 →</button>' : "");
    sec.appendChild(bar);
  });
  function openSec(id, focusEl) {
    openId = id; f.dataset.open = id; ov.hidden = true;
    placePain(id);
    document.body.classList.add("editing");
    var sec = document.getElementById(id);
    window.scrollTo({ top: Math.max(0, sec.getBoundingClientRect().top + window.scrollY - 90), behavior: "auto" });
    setTimeout(function () {
      var el = focusEl || sec.querySelector("textarea, input[type=text]");
      if (el) try { el.focus({ preventScroll: !!focusEl ? false : true }); } catch (e) {}
    }, 30);
  }
  function closeSec() {
    var was = openId;
    countPain();
    save();
    openId = null; delete f.dataset.open; ov.hidden = false;
    document.body.classList.remove("editing");
    renderOverview();
    var card = ov.querySelector('[data-sec="' + was + '"]');
    if (card) {
      card.scrollIntoView({ block: "center" });
      card.classList.add("flash"); setTimeout(function () { card.classList.remove("flash"); }, 900);
    }
  }
  window.designReveal = function (el) { // 다른 스크립트(제출·피드백)가 숨은 칸을 보여 줄 때
    var sec = el && el.closest && el.closest("#design > section, #design > .box");
    if (sec && sec.id && sec.id !== "self" && openId !== sec.id) openSec(sec.id, el);
  };
  f.addEventListener("click", function (e) {
    var g = e.target.closest("[data-go-sec]");
    if (g) { countPain(); save(); openSec(g.dataset.goSec); return; }
    if (e.target.closest("[data-close]")) closeSec();
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && openId) closeSec(); });
  document.getElementById("p-jump").addEventListener("click", function (e) {
    var a = e.target.closest("a"); if (!a) return;
    e.preventDefault(); openSec(a.getAttribute("href").slice(1));
  });
  // 숨은 칸으로 포커스가 가면(피드백 바로가기 등) 그 단계를 열어요
  f.addEventListener("focusin", function (e) {
    var sec = e.target.closest("#design > section, #design > .box");
    if (sec && sec.id && sec.id !== "self" && sec.id !== openId && !e.target.closest(".done-bar")) openSec(sec.id, e.target);
  });

  function val(name) { return String((f[name] && f[name].value) || "").trim(); }
  function show(name, draftD, multi) { // 값 + (최종안이면) 바뀐 표시
    var v = val(name);
    var ch = ver === "final" && v !== String(draftD[name] == null ? "" : draftD[name]).trim() && !(name === "reps");
    if (!v) return '<span class="ov-empty">-</span>';
    var h = esc(v); if (multi) h = h.replace(/\n/g, "<br>");
    return ch ? '<span class="chg">' + h + "</span>" : h;
  }
  function stat(done, some) { return done ? '<span class="ov-st ok">✅ 다 썼어요</span>' : some ? '<span class="ov-st mid">쓰는 중</span>' : '<span class="ov-st">○ 아직이에요</span>'; }
  window.renderOverview = function () {
    if (!ov) return;
    var d = ver === "final" ? store.get("design:draft", {}) : {};
    var steps = [].map.call(stepEls(), function (t) { return t.value.trim(); });
    var ds = d.steps || [];
    var cvs = [1, 2, 3, 4, 5, 6].map(function (i) { return "cv" + i; }).filter(function (k) { return val(k); });
    var safe = [].filter.call(f.querySelectorAll("[name=safe]"), function (c) { return c.checked; })
      .map(function (c) { return f.querySelector('label[for="' + c.id + '"]').textContent; });
    var unit = function (a, u) { return show(a, d) + (val(u) ? " <small>(" + show(u, d) + ")</small>" : ""); };
    var body = {
      st0: '<div class="ov-info"><span><b>탐구 No.</b> ' + show("no", d) + '</span><span><b>날짜</b> ' + show("date", d) + '</span><span class="grow"><b>주제</b> ' + show("topic", d) + "</span></div>",
      st1: (pain ? '<p class="ov-pain"><b>불편함</b> ' + esc(pain.title) + "</p>" : "") + (val("question") ? '<p class="ov-q">' + show("question", d, true) + "</p>" : pain ? '<p class="ov-empty">이 불편함으로 탐구 질문을 만들어 보세요 ✏️</p>' : ""),
      st2: (val("ivTerm") || val("dvTerm") || val("iv1") || val("iv2")) ?
        '<div class="ov-var iv"><b>조작 변인</b> ' + unit("ivTerm", "ivUnit") + (val("ivTool") ? ' · 도구: ' + show("ivTool", d) : "") +
        (val("iv1") ? '<div class="ov-sub">① ' + show("iv1", d) + "</div>" : "") + (val("iv2") ? '<div class="ov-sub">② ' + show("iv2", d) + "</div>" : "") + (val("iv3") ? '<div class="ov-sub">③ ' + show("iv3", d, true) + "</div>" : "") + "</div>" +
        '<div class="ov-var dv"><b>종속 변인</b> ' + unit("dvTerm", "dvUnit") + (val("dvTool") ? ' · 도구: ' + show("dvTool", d) : "") +
        (val("dvHow") ? '<div class="ov-sub">' + show("dvHow", d) + "</div>" : "") + "</div>" : "",
      st3: cvs.length ? '<ul class="ov-chips">' + cvs.map(function (k) { return "<li>" + show(k, d) + "</li>"; }).join("") + "</ul>" : "",
      st4: (val("materials") || steps.some(Boolean)) ?
        (val("materials") ? '<p><b>준비물</b> ' + show("materials", d, true) + "</p>" : "") +
        (steps.some(Boolean) ? '<ol class="ov-steps">' + steps.map(function (s, i) {
          if (!s) return "";
          var h = esc(s).replace(/\n/g, "<br>");
          return "<li>" + (ver === "final" && s !== String(ds[i] || "").trim() ? '<span class="chg">' + h + "</span>" : h) + "</li>";
        }).join("") + "</ol>" : "") +
        "<p><b>반복</b> 조건마다 " + esc(f.reps.value || "3") + "회" + (safe.length ? ' &nbsp; <b>안전</b> ' + safe.map(esc).join(", ") : "") + "</p>" : ""
    };
    var done = {
      st0: !!val("topic"), st1: !!val("question"), st2: !!(val("ivTerm") && val("dvTerm")),
      st3: cvs.length >= 3, st4: !!(val("materials") && steps.filter(Boolean).length)
    };
    var some = { st0: val("date") || val("topic"), st1: val("question") || pain, st2: body.st2, st3: cvs.length, st4: body.st4 };
    var h = '<p class="print-only ov-title">' + esc(document.getElementById("print-title").textContent) + "</p>";
    h += '<p class="ov-help no-print">쓰고 싶은 줄을 누르세요.' + (ver === "final" ? ' <span class="chg">빨간 글씨</span>는 초안에서 바뀐 곳이에요.' : "") + "</p>";
    h += '<div class="ov-grid">' + SECS.map(function (sc) {
      var sec = document.getElementById(sc.id);
      var nCh = sec ? sec.querySelectorAll(".changed").length : 0;
      var flag = sec && sec.querySelector(".rv-flag") ? '<span class="ov-flag">선생님 피드백</span>' : "";
      return '<button type="button" class="ov-card' + (sc.wide ? " wide" : "") + (done[sc.id] ? " done" : "") + '" data-sec="' + sc.id + '">' +
        '<span class="ov-head"><span class="ov-n">' + sc.n + '</span><span class="ov-t">' + sc.title + "</span>" + stat(done[sc.id], some[sc.id]) +
        (nCh ? '<span class="ov-chg">바뀜 ' + nCh + "</span>" : "") + flag + "</span>" +
        '<span class="ov-body">' + (body[sc.id] || '<span class="ov-empty big">눌러서 써 보세요</span>') + "</span>" +
        '<span class="ov-edit no-print">' + (some[sc.id] ? "고치기" : "쓰기") + "</span></button>";
    }).join("") + "</div>";
    ov.innerHTML = h;
  };
  ov.addEventListener("click", function (e) {
    var c = e.target.closest("[data-sec]"); if (c) openSec(c.dataset.sec);
  });
  // 선생님 피드백 표시(.rv-flag)가 바뀌면 카드에도 반영
  var ovT;
  new MutationObserver(function () { if (!openId) { clearTimeout(ovT); ovT = setTimeout(renderOverview, 50); } })
    .observe(f, { subtree: true, attributes: true, attributeFilter: ["class"] });
  window.addEventListener("beforeprint", function () { renderOverview(); });

  // ---------- 시작 ----------
  setVer(ver);
  // 불편함 기록소에서 넘어온 경우: 탐구 주제에 넣어 줘요
  var fromQ = new URLSearchParams(location.search).get("q");
  if (fromQ) {
    if (ver !== "draft") setVer("draft");
    var picked = store.get("records:topic", null); // 게시판에서 고른 불편함도 같이 보여 줘요
    if (!pain && picked && picked.title && picked.question === fromQ) {
      // 불편함은 탐구 주제에, 거기서 만든 질문은 탐구 질문에 넣어요 (이미 쓴 칸은 그대로)
      pain = { id: picked.id || "", title: picked.title, why: "", place: "" };
      painToTopic(picked.title, "");
      if (!f.question.value.trim()) f.question.value = fromQ;
      drawPain(); save(); toast("불편함 기록소에서 주제와 질문을 가져왔어요 🐥");
    }
    if (!f.topic.value.trim()) { f.topic.value = fromQ; save(); toast("불편함 기록을 탐구 주제로 가져왔어요 🐥"); }
    history.replaceState(null, "", location.pathname + "?no=" + window.REPORT_NO);
  }

  // ---------- 임시저장 ----------
  // 로그인했으면 내 계정(window.scienceCloud, key "design", No.2부터 "design_2")에, 아니면 이 기기에 저장해요.
  // 학생용 삭제 기능은 없어요(지우기는 선생님만).
  var cloud = null; // window.scienceCloud (로그인했을 때만)
  var st = document.getElementById("save-st");
  var dirty = false;
  function hhmm(t) { return new Date(t).toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit" }); }
  function showSaved() {
    var t = store.get("design:savedAt", 0);
    st.classList.toggle("dirty", dirty);
    if (dirty) st.textContent = "고친 내용이 있어요. 임시저장을 눌러 주세요";
    else if (t) st.textContent = "✅ " + hhmm(t) + "에 " + (cloud ? "내 계정에" : "이 기기에") + " 임시저장했어요";
    else st.textContent = cloud ? "임시저장하면 다른 기기에서도 이어 쓸 수 있어요" : "임시저장을 누르면 이 기기에 저장돼요";
  }
  window.markDirty = function () { if (!dirty) { dirty = true; showSaved(); } };
  function snapshot() {
    return { draft: store.get("design:draft", {}), final: store.get("design:final", {}), time: Date.now() };
  }
  function tempSave() {
    countPain();
    save(); // 지금 보이는 칸을 먼저 이 기기에 저장
    var s = snapshot();
    function ok(where) { store.set("design:savedAt", s.time); dirty = false; showSaved(); toast("💾 " + where + " 임시저장했어요!"); }
    if (!cloud) { ok("이 기기에"); return; }
    cloud.save(window.reportKey("design"), s).then(function () { ok("내 계정에"); document.dispatchEvent(new Event("report:saved")); }, function (e) {
      console.warn(e); store.set("design:savedAt", s.time); dirty = false; showSaved();
      toast("인터넷 연결이 안 돼서 이 기기에만 저장했어요");
    });
  }
  // 다른 번호의 보고서로 넘어갈 때(assets/reports.js): 고친 내용이 있으면 계정에도 저장해요.
  // 계정에 있던 내용을 아직 확인하지 못했으면 덮어쓰지 않아요. (이 기기에는 이미 저장돼 있어요)
  // discard = true: 보고서를 지우는 중이라 저장하지 않고 나가요.
  window.reportSave = function (discard) {
    if (discard || !dirty || !cloud || !checked) { dirty = false; return Promise.resolve(); }
    save(); dirty = false;
    var s = snapshot();
    return cloud.save(window.reportKey("design"), s).then(function () { store.set("design:savedAt", s.time); });
  };
  var pulled = null, checked = false;
  function connect() {
    var c = window.scienceCloud, u = c && c.user && c.user();
    if (!u) { cloud = null; showSaved(); return; }
    cloud = c; showSaved();
    if (pulled === u.uid) return;
    pulled = u.uid;
    c.load(window.reportKey("design")).then(function (d) {
      checked = true;
      if (!d) return;
      var t = +d.time || 0;
      if (t <= store.get("design:savedAt", 0)) return;
      var here = hasContent(store.get("design:draft", null)) || hasContent(store.get("design:final", null));
      if (here && !confirm(hhmm(t) + "에 내 계정에 임시저장한 내용이 있어요. 불러올까요?\n(지금 이 기기에 적힌 내용은 그 내용으로 바뀌어요)")) return;
      store.set("design:draft", d.draft || {}); store.set("design:final", d.final || {});
      store.set("design:savedAt", t); dirty = false;
      fill(store.get("design:" + ver, {})); showSaved();
      toast("내 계정에 임시저장한 내용을 불러왔어요 🐥");
    }).then(function () { document.dispatchEvent(new Event("design:checked")); }).catch(function (e) { console.warn("임시저장 불러오기 실패", e); });
  }
  // 선생님이 나눠 준 내용이 빈칸에 채워졌을 때 (assets/share.js)
  document.addEventListener("design:refill", function () { fill(store.get("design:" + ver, {})); if (!openId) renderOverview(); });
  document.addEventListener("science:auth", connect);
  (function wait(n) {
    if (window.scienceCloud) { if (window.scienceCloud.onChange) window.scienceCloud.onChange(connect); connect(); }
    else if (n < 40) setTimeout(function () { wait(n + 1); }, 250);
  })(0);
  document.querySelectorAll("[data-save]").forEach(function (b) { b.addEventListener("click", tempSave); });
  document.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); tempSave(); }
  });
  window.addEventListener("beforeunload", function (e) { if (dirty && cloud) { e.preventDefault(); e.returnValue = ""; } });
  showSaved();
})();
