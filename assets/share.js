// 🤝 아이들과 같이 쓸 내용 (탐구 설계·탐구 고급에서 topics.js, reports.js 다음, page.js보다 먼저 불러요)
// 선생님이 자기 보고서(주제로 정한 번호)에서 칸을 골라 나눠 주면, 같은 주제를 쓰는 아이들의 빈칸에 채워져요.
// 저장: settings/topics의 그 주제에 share: { 칸 묶음: { 칸 이름: 값 } }. 아이 쪽 기록: store "design:given" (받은 내용)
// 아이가 쓴 글은 절대 바꾸지 않아요. 비어 있는 칸, 또는 받은 그대로인 칸만 채우거나 새 내용으로 바꿔요.
(function () {
  var T = window.scienceTopics;
  if (window.REVIEW_VIEW || window.GROUP_CODE || !T || !document.getElementById("design")) return;
  var CELLS = [
    { k: "question", name: "탐구 질문", f: ["question"] },
    { k: "iv", name: "조작 변인", f: ["ivTerm", "ivTool", "ivUnit"] },
    { k: "iv1", name: "① 어떻게 바꿀까?", f: ["iv1"] },
    { k: "iv2", name: "② 어떤 간격으로 변화시킬까?", f: ["iv2"] },
    { k: "iv3", name: "③ 준비물을 어떻게 사용할까?", f: ["iv3"] },
    { k: "dv", name: "종속 변인", f: ["dvTerm", "dvTool", "dvUnit", "dvHow"] },
    { k: "cv", name: "통제 변인", f: ["cv1", "cv2", "cv3", "cv4", "cv5", "cv6"] },
    { k: "materials", name: "준비물", f: ["materials"] },
    { k: "steps", name: "실험 과정", f: ["steps"], also: ["reps"] }, // 반복 횟수는 처음부터 3이라 비었는지 볼 때는 빼요
    { k: "safe", name: "안전 수칙", f: ["safe", "safetyEtc"] }
  ];
  function text(x) { return String(x == null ? "" : x).trim(); }
  function clean(v) { return Array.isArray(v) ? v.map(text).filter(Boolean) : text(v); }
  function pick(d, fields) { var o = {}; fields.forEach(function (f) { o[f] = clean((d || {})[f]); }); return o; }
  function blank(o) { return Object.keys(o).every(function (f) { return !o[f].length; }); }
  function same(a, b, c) { return JSON.stringify(pick(a, c.f)) === JSON.stringify(pick(b, c.f)); }
  function get(v) { return store.get("design:" + v, null) || {}; }
  function written(d) { return CELLS.some(function (c) { return !blank(pick(d, c.f)); }); }
  function topicHere() { // 이 보고서가 선생님 주제인가요? 주제 칸이 비어 있으면 번호로 봐요
    var title = text(get("final").topic) || text(get("draft").topic);
    return title ? T.of(title) : T.at(T.label());
  }
  function put(el) { // 보고서 내용 바로 위에 보여 줘요
    var at = document.getElementById("overview") || document.querySelector(".pro-cols");
    at.insertAdjacentElement("beforebegin", el);
  }

  // ---------- 아이: 빈칸 채우기 ----------
  function receive() {
    var t = topicHere(), share = t && t.share; if (!share) return;
    var v = written(get("final")) ? "final" : "draft", d = get(v), given = store.get("design:given", {}), changed = false;
    CELLS.forEach(function (c) {
      var s = share[c.k]; if (!s) return;
      var empty = blank(pick(d, c.f)), was = given[c.k];
      if (was ? !empty && same(d, was, c) && !same(d, s, c) : empty) { // 처음 받는 빈칸, 또는 받은 그대로 둔 칸
        c.f.concat(c.also || []).forEach(function (f) { if (s[f] != null) d[f] = s[f]; });
        given[c.k] = s; changed = true;
      } else if (!was) { given[c.k] = s; changed = true; } // 이미 쓴 칸: 나중에 아이가 지워도 다시 채우지 않아요
    });
    if (changed) {
      if (!text(d.topic)) d.topic = t.title;
      if (!text(d.no)) d.no = String(T.label());
      store.set("design:" + v, d); store.set("design:given", given);
      document.dispatchEvent(new Event("design:refill"));
    }
    var mine = CELLS.filter(function (c) { return share[c.k] && same(d, share[c.k], c); }).map(function (c) { return c.name; });
    if (!mine.length) return;
    var p = document.createElement("p");
    p.className = "tip no-print"; p.id = "sh-given";
    p.textContent = "선생님이 채워 둔 칸이에요: " + mine.join(", ") + ". 이어서 쓰거나 고쳐도 돼요.";
    put(p);
  }

  // ---------- 선생님: 나눠 줄 칸 고르기 ----------
  function offer(F) {
    var box = document.createElement("details");
    box.className = "box sh-box no-print"; box.id = "sh-box";
    box.innerHTML = '<summary><b>아이들과 같이 쓸 내용</b></summary><div id="sh-body"></div>';
    put(box);
    var css = document.createElement("style");
    css.textContent = ".sh-box summary { cursor: pointer; } .sh-box label { display: flex; align-items: baseline; gap: 8px; margin: 6px 0; font-weight: 400; } .sh-box label b { flex: none; } " +
      ".sh-box label span { color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; } .sh-box input { flex: none; }";
    document.head.appendChild(css);
    var body = box.querySelector("#sh-body"), note = "";
    function now() { // 지금 보고 있는 초안/최종안
      var b = document.querySelector('[data-ver][aria-selected="true"]');
      return get(b ? b.dataset.ver : "draft");
    }
    function show(o) { return Object.keys(o).map(function (f) { return Array.isArray(o[f]) && f === "safe" ? o[f].length ? "고른 수칙 " + o[f].length + "개" : "" : [].concat(o[f]).join(" / "); }).filter(Boolean).join(" · "); }
    function draw() {
      var t = topicHere();
      if (!t) { body.innerHTML = '<p>주제로 정한 번호의 보고서에서 나눠 줄 수 있어요. <a href="../review/index.html#topics">관리의 지정 주제</a>에서 주제와 번호를 먼저 정해 주세요.</p>'; return; }
      var d = now(), share = t.share || {}, names = CELLS.filter(function (c) { return share[c.k]; }).map(function (c) { return c.name; });
      body.innerHTML = "<p>체크한 칸이 \"" + esc(t.title) + "\"을 쓰는 아이들의 빈칸에 채워져요. 아이가 이미 쓴 칸은 바뀌지 않아요.</p>" +
        CELLS.map(function (c) {
          var o = pick(d, c.f), no = blank(o);
          return '<label><input type="checkbox" value="' + c.k + '"' + (no ? " disabled" : share[c.k] ? " checked" : "") + "><b>" + c.name + "</b><span>" + (no ? "아직 안 썼어요" : esc(show(o))) + "</span></label>";
        }).join("") +
        '<button class="btn small" type="button" id="sh-go">아이들에게 나눠 주기</button><p id="sh-msg" role="status">' +
        esc(note || (names.length ? "지금 나눠 준 칸: " + names.join(", ") : "아직 나눠 준 칸이 없어요.")) + "</p>";
    }
    box.addEventListener("toggle", function () { if (box.open) { note = ""; draw(); } });
    var wait;
    document.addEventListener("input", function (e) { if (box.open && !box.contains(e.target)) { clearTimeout(wait); wait = setTimeout(redraw, 500); } });
    document.addEventListener("click", function (e) { if (box.open && e.target.closest("[data-ver]")) setTimeout(redraw, 60); });
    function redraw() { // 고르던 체크는 그대로 두고 글만 새로 보여 줘요
      var on = [].map.call(body.querySelectorAll("input:checked"), function (i) { return i.value; });
      draw();
      body.querySelectorAll("input").forEach(function (i) { i.checked = !i.disabled && on.indexOf(i.value) >= 0; });
    }
    body.addEventListener("click", function (e) {
      if (e.target.id !== "sh-go") return;
      var t = topicHere(), d = now(), share = {};
      body.querySelectorAll("input:checked").forEach(function (i) {
        var c = CELLS.filter(function (x) { return x.k === i.value; })[0];
        if (!blank(pick(d, c.f))) share[c.k] = pick(d, c.f.concat(c.also || []));
      });
      e.target.disabled = true;
      var ref = F.fs.doc(F.db, "settings", "topics"), list;
      F.fs.runTransaction(F.db, function (tx) { // 다른 창에서 주제를 고쳤어도 덮어쓰지 않게 새로 읽고 써요
        return tx.get(ref).then(function (s) {
          list = s.exists() ? s.data().list : [];
          var x = list.filter(function (y) { return y.no === t.no; })[0];
          if (!x) throw new Error("no-topic");
          if (Object.keys(share).length) x.share = share; else delete x.share;
          tx.set(ref, { list: list, at: F.fs.serverTimestamp() });
        });
      }).then(function () {
        T.use(list);
        note = Object.keys(share).length ? "나눠 줬어요. 아이들이 이 보고서를 열거나 새로고침하면 빈칸에 채워져요." : "나눠 주기를 멈췄어요. 이미 받은 아이들 글은 그대로 있어요.";
        draw();
      }, function (x) {
        console.warn(x); e.target.disabled = false;
        body.querySelector("#sh-msg").textContent = x.message === "no-topic" ? "이 주제가 목록에서 빠졌어요. 새로고침해 주세요." : "나눠 주지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.";
      });
    });
  }

  // 계정에 저장한 글을 확인한 뒤에만 채워요. 다른 기기에서 쓴 글이 있는데 빈칸으로 착각하지 않게요. (page.js가 "design:checked"를 알려요)
  var checked = new Promise(function (ok) { document.addEventListener("design:checked", ok, { once: true }); });
  T.ready.then(function () { return window.siteAuth.ready; }).then(function (a) {
    if (a.profile && a.profile.year) return checked.then(receive); // 학년도가 있으면 학생 계정이에요
    return import("https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js").then(function (fs) {
      var db = fs.getFirestore(a.app);
      return fs.getDoc(fs.doc(db, "admins", a.user.uid)).then(function (s) { if (s.exists()) offer({ fs: fs, db: db }); else return checked.then(receive); });
    });
  }).catch(function (e) { console.warn("같이 쓸 내용을 불러오지 못했어요", e); });
})();
