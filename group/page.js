// 🤝 조별 탐구: 공유코드로 모여서 보고서 하나를 같이 써요.
//
// Firestore groups/{공유코드 6글자}
//   { cls: "3학년 1반", name: "1조", task: 선생님이 정한 탐구 주제, set: 같이 만든 조 묶음, year, open(쓰기 열림), createdAt,
//     names: 선생님이 적은 조원 이름 "김민준, 이서연" (보안 규칙 때문에 학생은 못 고쳐요),
//     uids: [조원 uid], members: { uid: { sid, name, year } },
//     f: { 칸: { v: 글, u: 마지막으로 쓴 uid, t: 시각 } }, rev: 저장 횟수, at: 마지막 저장,
//     here: { uid: { k: 지금 쓰는 칸, t } }, say: 선생님 한마디 }
//     탐구 설계·결과 정리를 조 코드로 열어도(group/mode.js) 같은 f를 써서 이 보고서와 이어져요.
//     칸 이름: 이 파일의 SECTIONS + 표 c{줄}_{회} · d_* (탐구 설계에만 있는 칸) · r_* (결과 정리에만 있는 칸) · g0~g4 (그래프, results/graph.js의 pack)
// 저장하고 합치는 일은 group/sync.js가 해요.
(function () {
  var LETTERS = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"; // 헷갈리는 0·O·1·I·L 은 빼요
  var $ = function (id) { return document.getElementById(id); };

  var S = window.groupSync, fs, db, uid, admin = false;
  var ref = S.ref, clean = S.clean, fv = S.fv, people = S.people, colorOf = S.color, nameOf = S.name, rowsOf = function (r) { return S.rowsOf(r.val); }, trialsOf = function (r) { return S.trialsOf(r.val); };

  // ---------- 보고서 칸 ----------
  var SECTIONS = [
    { id: "g1", title: "우리 조", fields: [
      { k: "topic", label: "탐구 주제", ph: "예) 빛과 광합성" },
      { k: "date", label: "실험한 날", type: "date" },
      { k: "roles", label: "역할 나누기", area: 1, ph: "예) 민준: 시간 재기 / 서연: 기포 세기 / 지우: 기록하기" }] },
    { id: "g2", title: "탐구 질문", fields: [
      { k: "question", label: "무엇을 어떻게 바꾸면 무엇이 어떻게 될까?", area: 1, ph: "예) 광원과 검정말 사이의 거리를 늘리면 1분 동안 나오는 기포 수는 어떻게 될까?" }] },
    { id: "g3", title: "변인 정하기", fields: [
      { k: "iv", label: "조작 변인 <small>우리가 바꾸는 것 (표의 가로축)</small>", ph: "예) 광원과의 거리(cm)" },
      { k: "dv", label: "종속 변인 <small>재는 것과 단위 (세로축)</small>", ph: "예) 1분 동안 나온 기포 수(개)" },
      { k: "cv", label: "통제 변인 <small>똑같이 맞추는 것</small>", area: 1, ph: "예) 검정말의 길이, 물의 양, 물의 온도" }] },
    { id: "g4", title: "실험 방법", fields: [
      { k: "materials", label: "준비물", area: 1 },
      { k: "steps", label: "실험 과정 <small>한 줄에 한 가지씩 순서대로</small>", area: 1, ph: "예) 광원과의 거리를 10 cm로 맞춘다.\n1분 동안 기포 수를 센다." }] },
    { id: "g5", title: "실험 결과", table: true, fields: [
      { k: "observe", label: "관찰한 것 <small>숫자로 잴 수 없는 변화</small>", area: 1 }] },
    { id: "g6", title: "결과 해석과 결론", fields: [
      { k: "found", label: "결과에서 알게 된 것", area: 1, ph: "예) 거리가 멀어질수록 기포 수가 줄어들었다." },
      { k: "conclusion", label: "결론 <small>탐구 질문에 대한 답을 한 문장으로</small>", area: 1 },
      { k: "improve", label: "아쉬운 점, 다음에 바꾸고 싶은 점", area: 1 }] },
    { id: "g7", title: "내가 한 일과 느낀 점", people: true, fields: [] }
  ];
  var MAIN = []; SECTIONS.forEach(function (s) { s.fields.forEach(function (f) { MAIN.push(f.k); }); });

  // 조원 이름: 선생님이 적은 이름 + 들어온 학생 중에 거기 없는 이름
  function tidyNames(t) { return String(t || "").split(/[,，、\n]+/).map(function (x) { return x.trim().replace(/\s+/g, " "); }).filter(Boolean).join(", "); }
  function roster(g) {
    var wrote = g.names || "";
    return (wrote ? [wrote] : []).concat(people(g).map(function (p) { return p.name; }).filter(function (n) { return wrote.indexOf(n) < 0; })).join(", ");
  }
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
  }).catch(function (e) { console.warn(e); msg("불러오지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요."); });

  window.addEventListener("popstate", route);
  function go(code) { history.pushState(null, "", code ? "?g=" + code : location.pathname); route(); }
  function route() {
    var code = clean(new URLSearchParams(location.search).get("g"));
    closeRoom();
    if (code) openRoom(code); else home();
  }

  // ---------- 학년도 ----------
  // 3월에 새 학년이 시작돼요. 1~2월은 지난해 학년도예요. (로그인 화면과 같아요)
  var NOW = new Date(), YEAR = NOW.getFullYear() - (NOW.getMonth() < 2 ? 1 : 0);
  function yearOptions(pick) {
    var h = "", last = Math.max(YEAR + 1, pick || 0);
    for (var y = Math.min(2026, pick || 2026); y <= last; y++) h += '<option value="' + y + '"' + (y === pick ? " selected" : "") + ">" + y + "학년도</option>";
    return h;
  }
  $("gp-year").innerHTML = yearOptions(YEAR);
  $("gp-show").innerHTML = yearOptions(YEAR) + '<option value="">전체 학년도</option>';
  $("gp-show").addEventListener("change", function () { loadList(); });
  function showYear(y) { if ($("gp-show").value) $("gp-show").value = String(y); }

  // ---------- 처음 화면 ----------
  function home(prefill, why) {
    $("gp-room").hidden = true; $("gp-home").hidden = false;
    $("gp-join").hidden = admin; $("gp-filter").hidden = !admin; openMake(false);
    if (prefill) $("gp-code").value = prefill;
    $("gp-join-err").textContent = why || "";
    loadList();
  }
  function loadList() {
    msg("불러오는 중이에요…");
    var col = fs.collection(db, "groups");
    var y = +$("gp-show").value;
    var q = admin ? (y ? fs.query(col, fs.where("year", "==", y)) : fs.query(col, fs.orderBy("createdAt", "desc"), fs.limit(500)))
                  : fs.query(col, fs.where("uids", "array-contains", uid));
    return fs.getDocs(q).then(function (s) {
      if (y !== +$("gp-show").value) return; // 그사이 다른 학년도를 골랐어요
      msg("");
      var at = function (g) { return g.createdAt ? g.createdAt.toMillis() : 0; };
      drawList(s.docs.map(function (d) { var g = d.data(); g.code = d.id; return g; }).sort(function (a, b) { return at(b) - at(a) || byName(a.cls, b.cls); }));
      if (admin && !s.size) openMake(true);
      findClasses();
    }).catch(function (e) {
      console.warn(e);
      msg(e.code === "permission-denied" ? "아직 조별 탐구를 쓸 준비가 안 됐어요. 선생님이 Firebase 보안 규칙을 새로 게시해야 해요." : "목록을 불러오지 못했어요. 새로고침해 주세요.");
    });
  }
  function card(g) {
    var p = percent(g), names = roster(g);
    return '<div class="gp-card"><h3>' + esc(g.name) + (g.open ? "" : " 🔒") + "</h3>" +
      ("<p>" + esc(g.year) + "학년도 " + esc(g.cls) + (g.task ? " · " + esc(g.task) : "") + "</p>") +
      "<p>" + (names ? esc(names) : "아직 들어온 사람이 없어요") + "</p>" +
      '<div class="gp-bar"><i style="width:' + p + '%"></i></div>' +
      "<p>" + (g.at ? "마지막 저장 " + when(g.at) : "아직 쓰지 않았어요") + "</p>" +
      '<div class="gp-card-btns"><button class="btn small" type="button" data-go="' + esc(g.code) + '">' + "이어서 쓰기</button></div></div>";
  }
  // 한 번에 만든 조들을 한 묶음으로 봐요. 주제 기능 전에 만든 조는 반과 만든 시각으로 묶어요.
  function setOf(g) { return g.set || g.year + "|" + g.cls + "|" + (g.createdAt ? g.createdAt.toMillis() : 0); }
  function no(g) { return parseInt(g.name, 10) || 0; }
  var sets = {}; // 묶음 id → 조 목록 (번호 순서)
  var opened = {}; // 펴 둔 주제. 처음에는 모두 접혀 있어요
  function unfold(year, task) { opened[topicOf({ year: year, task: task })] = true; } // 방금 만들거나 고친 주제는 펴서 보여 줘요
  function drawList(list) {
    sets = {};
    list.forEach(function (g) { var c = setOf(g); (sets[c] = sets[c] || []).push(g); });
    Object.keys(sets).forEach(function (c) { sets[c].sort(function (a, b) { return no(a) - no(b); }); });
    if (admin) { drawClassFilter(); drawTopics(); return; }
    $("gp-list").innerHTML = list.length ? '<div class="gp-cls-head"><h2>내가 들어간 조</h2></div><div class="gp-cards">' + list.map(card).join("") + "</div>" : "";
  }

  // ---------- 선생님: 코드 찾아보기 (주제 > 반 > 조) ----------
  function topicOf(g) { return g.year + "|" + (g.task || ""); }
  function drawClassFilter() {
    var sel = $("gp-showcls"), cur = sel.value, all = {};
    Object.keys(sets).forEach(function (c) { all[sets[c][0].cls] = 1; });
    sel.innerHTML = '<option value="">모든 반</option>' + Object.keys(all).sort(byName).map(function (c) { return "<option>" + esc(c) + "</option>"; }).join("");
    if (all[cur]) sel.value = cur;
  }
  // 띄어 쓴 낱말이 모두 들어 있는 조를 찾아요. "3-1"도 3학년 1반으로 알아들어요. "1반"으로 11반이 나오지는 않아요.
  function matcher() {
    var ws = $("gp-find").value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    return ws.length && function (g) {
      var m = g.cls.match(/^(\d)학년 (\d+)반$/), hay = " " + [g.task, g.cls, m ? m[1] + "-" + m[2] + " " : "", g.name, g.code].concat(g.names || "", people(g).map(function (p) { return p.name + " " + p.sid; })).join(" ").toLowerCase() + " ";
      return ws.every(function (w) {
        for (var i = hay.indexOf(w); i >= 0; i = hay.indexOf(w, i + 1)) {
          if (!(/^\d/.test(w) && /\d/.test(hay[i - 1])) && !(/^\d-\d+$/.test(w) && /\d/.test(hay[i + w.length]))) return true;
        }
        return false;
      });
    };
  }
  function chip(g, hit) {
    var n = people(g).length, names = roster(g), p = percent(g);
    return '<button type="button" class="gp-chip' + (hit ? " hit" : "") + '" data-go="' + esc(g.code) + '" title="보고서 보기' + (names ? ": " + esc(names) : "") + '"><span>' + esc(g.name) + (g.open ? "" : " 🔒") + '<b class="gp-codeview">' + esc(g.code) + "</b></span>" +
      "<small>" + (names ? esc(names) : "아직 아무도 없어요") + "</small>" + (g.names ? "<small>" + (n ? n + "명 들어옴" : "아직 안 들어옴") + "</small>" : "") + '<div class="gp-bar" aria-label="' + p + '% 씀"><i style="width:' + p + '%"></i></div></button>';
  }
  function row(id, hits) {
    var gs = sets[id], g = gs[0];
    return '<div class="gp-set" data-set="' + esc(id) + '"><h3>' + esc(g.cls) + "<small>" + gs.length + '개 조</small></h3><div class="gp-chips">' +
      gs.map(function (x) { return chip(x, hits && hits.length < gs.length && hits.indexOf(x) >= 0); }).join("") + "</div>" +
      '<div class="gp-rbtns"><button class="btn ghost small" type="button" data-copyall aria-label="' + esc(g.cls) + ' 코드 복사">복사</button><button class="btn ghost small" type="button" data-names>조원 이름</button><button class="btn ghost small" type="button" data-edit>고치기</button></div>' +
      '<form class="box gp-set-edit gp-names" hidden><h4>조원 이름 <small>쉼표(,)로 나눠 적어요. 선생님만 고칠 수 있고, 아이들에게는 보이기만 해요.</small></h4><div class="gp-names-grid">' +
      gs.map(function (x) { return "<label>" + esc(x.name) + '<input type="text" maxlength="200" data-namesof="' + esc(x.code) + '" value="' + esc(x.names || "") + '" placeholder="예) 김민준, 이서연, 박지우" autocomplete="off"></label>'; }).join("") +
      '</div><div class="row"><button class="btn" type="submit">이름 저장하기</button><button class="btn ghost" type="button" data-names>닫기</button></div><p class="gp-err" role="alert"></p></form>' +
      '<form class="box gp-set-edit gp-change" hidden><div class="gp-make-row">' +
      '<div class="gp-w-year"><label>학년도<select name="year">' + yearOptions(g.year) + "</select></label></div>" +
      '<div><label>탐구 주제<input type="text" name="task" maxlength="60" value="' + esc(g.task || "") + '"></label></div>' +
      '<div><label>반 이름<input type="text" name="cls" maxlength="20" value="' + esc(g.cls) + '"></label></div>' +
      '<div class="gp-w-n"><label>조 개수<input type="number" name="n" min="1" max="12" value="' + gs.length + '"></label></div>' +
      '<button class="btn" type="submit">저장하기</button><button class="btn ghost" type="button" data-edit>닫기</button></div>' +
      '<p class="tip">조 개수를 늘리면 새 코드가 생기고, 줄이면 번호가 큰 조부터 지워요. 쓴 글이 있는 조는 지우기 전에 다시 물어봐요.</p>' +
      '<div class="gp-dels"><b>코드 지우기</b>' + gs.map(function (x) { return '<button class="btn ghost small" type="button" data-delcode="' + esc(x.code) + '">' + esc(x.name) + "</button>"; }).join("") +
      '<button class="btn ghost small" type="button" data-delset>이 반 모두</button></div><p class="gp-err" role="alert"></p></form></div>';
  }
  function drawTopics() {
    var hit = matcher(), cls = $("gp-showcls").value, topics = {}, order = [], total = 0, shown = 0;
    Object.keys(sets).forEach(function (id) {
      var gs = sets[id], hits = hit ? gs.filter(hit) : null;
      total += gs.length;
      if ((cls && gs[0].cls !== cls) || (hits && !hits.length)) return;
      var t = topicOf(gs[0]); if (!topics[t]) { topics[t] = []; order.push(t); }
      topics[t].push({ id: id, hits: hits }); shown += hits ? hits.length : gs.length;
    });
    var some = hit || cls, year = $("gp-show").value;
    $("gp-count").innerHTML = !total ? "" : some ? (shown ? "조 " + shown + "개를 찾았어요." : "찾는 조가 없어요.") + '<button class="btn ghost small" type="button" data-clear>거르기 지우기</button>' + (!shown && year ? '<button class="btn ghost small" type="button" data-allyears>모든 학년도에서 찾기</button>' : "")
      : "주제 " + order.length + "개, 조 " + total + "개예요. 주제를 누르면 조 코드가 펼쳐져요.";
    $("gp-list").innerHTML = order.map(function (t) {
      var rows = topics[t].sort(function (a, b) { return byName(sets[a.id][0].cls, sets[b.id][0].cls); }), g = sets[rows[0].id][0];
      var n = rows.reduce(function (a, r) { return a + sets[r.id].length; }, 0);
      var open = some || opened[t]; // 찾은 것은 바로 펴서 보여 줘요
      return '<details class="gp-topic" data-topic="' + esc(t) + '"' + (open ? " open" : "") + "><summary><h2>" + (g.task ? esc(g.task) : "주제 없음") + "</h2><span>" + esc(g.year) + "학년도 · " + rows.length + "개 반 · " + n + '개 조</span><span class="gp-tbtns">' +
        '<button class="btn ghost small" type="button" data-copytopic>코드 모두 복사</button><button class="btn ghost small" type="button" data-rename>주제 고치기</button></span></summary>' +
        '<form class="gp-rename" hidden><input type="text" name="task" maxlength="60" aria-label="새 탐구 주제" value="' + esc(g.task || "") + '"><button class="btn small" type="submit">보이는 ' + rows.length + "개 반 모두 바꾸기</button></form>" +
        rows.map(function (r) { return row(r.id, r.hits); }).join("") + "</details>";
    }).join("") || (total ? "" : '<div class="empty"><span class="e">🐣</span>' + (year ? year + "학년도에 " : "") + "아직 만든 조가 없어요. <b>새 코드 만들기</b>를 눌러 주세요.</div>");
  }
  function codeText(ids) {
    return ids.map(function (id) { var gs = sets[id]; return "[" + gs[0].cls + "]\n" + gs.map(function (g) { return g.name + ": " + g.code + (g.names ? " (" + g.names + ")" : ""); }).join("\n"); }).join("\n\n");
  }
  $("gp-find").addEventListener("input", drawTopics);
  $("gp-showcls").addEventListener("change", drawTopics);
  $("gp-count").addEventListener("click", function (e) {
    if ("clear" in e.target.dataset) { $("gp-find").value = ""; $("gp-showcls").value = ""; drawTopics(); }
    if ("allyears" in e.target.dataset) { $("gp-show").value = ""; loadList(); }
  });
  $("gp-list").addEventListener("toggle", function (e) { // 검색 중에 저절로 펴진 것은 기억하지 않아요
    var d = e.target; if (d.dataset.topic != null && !matcher() && !$("gp-showcls").value) opened[d.dataset.topic] = d.open;
  }, true);
  function openMake(on) { $("gp-make").hidden = !on; $("gp-new").setAttribute("aria-expanded", on); $("gp-new").textContent = on ? "✖ 만들기 닫기" : "새 코드 만들기"; }
  $("gp-new").addEventListener("click", function () { var on = $("gp-make").hidden; openMake(on); if (on) $("gp-task").focus(); });
  function setBox(el) { return el.closest("[data-set]"); }
  function rowIds(top) { return [].map.call(top.querySelectorAll("[data-set]"), function (x) { return x.dataset.set; }); }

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
    var line = function (g) { var n = roster(g); return "· " + g.name + (n ? " (" + n + ")" : ""); };
    var names = gs.map(function (g) { return g.name; }).join(", ");
    if (full.length) return confirm("아이들이 쓴 보고서가 있는 조예요!\n" + full.map(line).join("\n") + "\n\n" + names + "의 코드를 지우면 이 보고서도 함께 사라지고, 되돌릴 수 없어요.\n정말 지울까요?");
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
  function retitle(code, task, cls, year) {
    return fs.runTransaction(db, function (tx) {
      return tx.get(ref(code)).then(function (d) {
        if (!d.exists()) return;
        var g = d.data(), now = fv(g, "topic"), up = { task: task, cls: cls, year: year };
        if (now !== task && (!now.trim() || now === g.task)) { up["f.topic"] = { v: task, u: uid, t: Date.now() }; up.rev = (g.rev || 0) + 1; }
        tx.update(ref(code), up);
      });
    });
  }
  function newGroup(b, name, o) {
    var f = o.task ? { topic: { v: o.task, u: uid, t: Date.now() } } : {};
    b.set(ref(newCode()), { cls: o.cls, name: name, task: o.task, set: o.set, year: o.year, open: true, createdAt: o.createdAt || fs.serverTimestamp(), uids: [], members: {}, f: f, here: {}, rev: 0, say: "" });
  }
  function renameTopic(form) {
    var task = form.task.value.trim(), btn = form.querySelector("button"), gs = [];
    rowIds(form.closest("[data-topic]")).forEach(function (id) { gs = gs.concat(sets[id]); });
    btn.disabled = true;
    Promise.all(gs.map(function (g) { return retitle(g.code, task, g.cls, g.year); })).then(function () { toast("주제를 바꿨어요 🐥"); unfold(gs[0].year, task); return loadList(); })
      .catch(function (x) { toast(why(x)); btn.disabled = false; });
  }
  // 바뀐 조만 저장해요
  function saveNames(form) {
    var btn = form.querySelector("[type=submit]"), b = fs.writeBatch(db), n = 0, all = {};
    sets[setBox(form).dataset.set].forEach(function (g) { all[g.code] = g; });
    form.querySelectorAll("[data-namesof]").forEach(function (el) {
      var g = all[el.dataset.namesof], names = tidyNames(el.value);
      if (names !== (g.names || "")) { b.update(ref(g.code), { names: names }); n++; }
    });
    if (!n) { form.hidden = true; return; }
    btn.disabled = true;
    b.commit().then(function () { toast("조원 이름을 저장했어요 🐥"); return loadList(); })
      .catch(function (x) { console.warn(x); form.querySelector(".gp-err").textContent = "저장하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요."; btn.disabled = false; });
  }
  $("gp-list").addEventListener("submit", function (e) {
    e.preventDefault();
    if (e.target.classList.contains("gp-names")) return saveNames(e.target);
    if (e.target.classList.contains("gp-rename")) return renameTopic(e.target);
    var form = e.target, err = form.querySelector(".gp-err"), id = setBox(form).dataset.set, old = sets[id];
    var task = form.task.value.trim(), cls = form.cls.value.trim(), year = +form.year.value, n = Math.round(+form.n.value), btn = form.querySelector("[type=submit]");
    err.textContent = "";
    if (!cls) { err.textContent = "반 이름을 적어 주세요."; return; }
    if (!(n >= 1 && n <= 12)) { err.textContent = "조 개수는 1부터 12까지 적어 주세요."; return; }
    btn.disabled = true;
    fresh(old.map(function (g) { return g.code; })).then(function (gs) {
      gs.sort(function (a, b) { return no(a) - no(b); });
      var drop = gs.slice(n), keep = gs.slice(0, n);
      if (drop.length && !askDelete(drop)) return;
      return (drop.length ? removeAll(drop) : Promise.resolve()).then(function () {
        return Promise.all(keep.map(function (g) { return (g.task || "") === task && g.cls === cls && g.year === year ? null : retitle(g.code, task, cls, year); }));
      }).then(function () {
        if (keep.length >= n) return;
        var b = fs.writeBatch(db), used = {}, i = 1, left = n - keep.length;
        keep.forEach(function (g) { used[no(g)] = 1; });
        // 새 조도 같은 묶음에 들어가게, 예전에 만든 조에도 묶음 이름을 적어 둬요
        keep.forEach(function (g) { if (!g.set) b.update(ref(g.code), { set: id }); });
        for (; left > 0; i++) if (!used[i]) { newGroup(b, i + "조", { cls: cls, task: task, set: id, year: year, createdAt: old[0].createdAt }); left--; }
        return b.commit();
      }).then(function () { toast("고쳤어요 🐥"); unfold(year, task); showYear(year); return loadList(); });
    }).catch(function (x) { err.textContent = why(x); }).then(function () { btn.disabled = false; });
  });
  $("gp-list").addEventListener("click", function (e) {
    var b = e.target.closest("[data-go]"); if (b) return go(b.dataset.go);
    b = e.target.closest("button"); if (!b) return;
    var top = b.closest("[data-topic]");
    if ("copytopic" in b.dataset || "rename" in b.dataset) {
      e.preventDefault(); // 주제가 접히지 않게
      if ("rename" in b.dataset) { top.open = true; var f = top.querySelector(".gp-rename"); f.hidden = !f.hidden; if (!f.hidden) f.task.focus(); return; }
      var ids = rowIds(top), g0 = sets[ids[0]][0];
      return copy(g0.year + "학년도 " + (g0.task || "조별 탐구") + "\n\n" + codeText(ids));
    }
    if (!setBox(b)) return;
    var box = setBox(b), gs = sets[box.dataset.set], form = box.querySelector(".gp-change"), names = box.querySelector(".gp-names");
    if ("edit" in b.dataset) { names.hidden = true; form.hidden = !form.hidden; if (!form.hidden) form.task.focus(); }
    else if ("names" in b.dataset) { form.hidden = true; names.hidden = !names.hidden; if (!names.hidden) names.querySelector("input").focus(); }
    else if ("copyall" in b.dataset) copy((gs[0].task ? gs[0].task + "\n" : "") + codeText([box.dataset.set]));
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
  // ---------- 선생님: 반을 눌러서 한 번에 만들기 ----------
  // 반 목록 = 가입한 학생 학번(30105 → 3학년 1반) + 그 학년도에 이미 만든 조의 반 + 선생님이 추가한 반
  var picked = {}, found = {}, SIZE = 12; // picked = { 반: 조 개수(직접 바꿨을 때) 또는 0(위에 적은 개수) }
  function classOf(sid) {
    var m = String(sid).match(/^([1-6])(\d{1,2})(\d{2})$/);
    return m && +m[2] ? m[1] + "학년 " + +m[2] + "반" : "";
  }
  function byName(a, b) { return a.localeCompare(b, "ko", { numeric: true }); }
  function makeYear() { return +$("gp-year").value; }
  function classes() {
    var y = makeYear(), all = {};
    ((found[y] || {}).list || []).concat(store.get("group:classes", {})[y] || [], Object.keys(picked)).forEach(function (c) { all[c] = 1; });
    Object.keys(sets).forEach(function (id) { var g = sets[id][0]; if (g.year === y) all[g.cls] = 1; });
    return Object.keys(all).sort(byName);
  }
  // 학생 명단은 하루에 한 번만 읽어요 (무료 한도 아끼기)
  function findClasses() {
    if (!admin) return;
    var y = makeYear(), kept = store.get("group:found", {});
    if (!found[y] && kept[y] && Date.now() - kept[y].at < 864e5) found[y] = kept[y];
    drawClasses();
    if (found[y]) return;
    found[y] = { list: [], at: Date.now(), wait: true }; drawClasses();
    fs.getDocs(fs.query(fs.collection(db, "users"), fs.where("year", "==", y))).then(function (s) {
      var all = {}; s.docs.forEach(function (d) { var c = classOf(d.data().sid); if (c) all[c] = 1; });
      found[y] = { list: Object.keys(all), at: Date.now() };
      if (found[y].list.length) { kept[y] = found[y]; store.set("group:found", kept); }
    }).catch(function (e) { console.warn(e); found[y] = { list: [], at: 0 }; }).then(drawClasses);
  }
  function sizeOf(c) { return Math.round(picked[c] || +$("gp-n").value); }
  function drawClasses() {
    var cs = classes(), on = Object.keys(picked).sort(byName), y = makeYear();
    $("gp-classes").innerHTML = cs.map(function (c) { return '<button type="button" data-cls="' + esc(c) + '" aria-pressed="' + (c in picked) + '">' + esc(c) + "</button>"; }).join("") +
      (cs.length > 1 ? '<button type="button" class="gp-all" data-allcls>' + (on.length === cs.length ? "모두 빼기" : "모두 고르기") + "</button>" : "") +
      (cs.length ? "" : "<p>" + (found[y] && found[y].wait ? "반을 찾는 중이에요…" : "아직 가입한 학생이 없어요. 아래에서 반을 추가해 주세요.") + "</p>");
    $("gp-picked").innerHTML = on.map(function (c) { return "<label>" + esc(c) + '<input type="number" min="1" max="' + SIZE + '" data-size="' + esc(c) + '" value="' + (sizeOf(c) || "") + '">조</label>'; }).join("");
    drawGo();
  }
  function drawGo() {
    var on = Object.keys(picked), n = on.reduce(function (a, c) { return a + (sizeOf(c) || 0); }, 0);
    $("gp-go").textContent = on.length ? on.length + "개 반, 코드 " + n + "개 한 번에 만들기" : "공유코드 만들기";
  }
  $("gp-classes").addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    var cs = classes(), key = b.dataset.cls;
    if (key) { if (key in picked) delete picked[key]; else picked[key] = 0; }
    else if (Object.keys(picked).length === cs.length) picked = {};
    else cs.forEach(function (c) { if (!(c in picked)) picked[c] = 0; });
    drawClasses();
    var again = key ? [].filter.call($("gp-classes").children, function (x) { return x.dataset.cls === key; })[0] : $("gp-classes").querySelector(".gp-all");
    if (again) again.focus();
  });
  function addClass() {
    var c = $("gp-newcls").value.trim().replace(/\s+/g, " "), m = c.match(/^(\d)\s*-\s*(\d{1,2})$/);
    if (m) c = m[1] + "학년 " + +m[2] + "반";
    if (!c) return;
    var y = makeYear(), mine = store.get("group:classes", {}), l = mine[y] || (mine[y] = []);
    if (l.indexOf(c) < 0) { l.push(c); store.set("group:classes", mine); }
    if (!(c in picked)) picked[c] = 0;
    $("gp-newcls").value = ""; drawClasses();
  }
  $("gp-addcls").addEventListener("click", addClass);
  $("gp-newcls").addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); addClass(); } });
  $("gp-n").addEventListener("input", drawClasses);
  $("gp-picked").addEventListener("input", function (e) { picked[e.target.dataset.size] = +e.target.value; drawGo(); });
  $("gp-year").addEventListener("change", function () { picked = {}; findClasses(); });

  $("gp-make").addEventListener("submit", function () {
    var err = $("gp-make-err"), btn = $("gp-go"), year = makeYear(), task = $("gp-task").value.trim();
    err.textContent = "";
    if ($("gp-newcls").value.trim()) addClass(); // 적기만 하고 "반 추가"를 안 누른 경우
    var on = Object.keys(picked).sort(byName);
    if (!on.length) { err.textContent = "반을 하나 이상 눌러 주세요."; return; }
    var odd = on.filter(function (c) { return !(sizeOf(c) >= 1 && sizeOf(c) <= SIZE); });
    if (odd.length) { err.textContent = "조 개수는 1부터 " + SIZE + "까지 적어 주세요. (" + odd.join(", ") + ")"; return; }
    var dup = on.filter(function (c) { return Object.keys(sets).some(function (id) { var g = sets[id][0]; return g.year === year && g.cls === c && (g.task || "") === task; }); });
    if (dup.length && !confirm(dup.join(", ") + "에는 같은 주제로 만든 코드가 이미 있어요. 새로 더 만들까요?\n(전에 만든 코드는 그대로 있어요)")) return;
    var b = fs.writeBatch(db);
    on.forEach(function (c) {
      var o = { cls: c, task: task, set: newCode(), year: year };
      for (var i = 1; i <= sizeOf(c); i++) newGroup(b, i + "조", o);
    });
    btn.disabled = true;
    b.commit().then(function () { $("gp-task").value = ""; picked = {}; openMake(false); $("gp-find").value = ""; $("gp-showcls").value = ""; toast(on.length + "개 반의 공유코드를 만들었어요 🎉"); unfold(year, task); showYear(year); return loadList(); })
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
      '<div id="gp-crewbox"><h3>조원</h3>' + (admin ? '<form class="gp-crew" id="gp-crewform" onsubmit="return false"><textarea id="gp-crewin" rows="2" maxlength="200" aria-label="조원 이름" placeholder="예) 김민준, 이서연"></textarea><button class="btn ghost small" type="submit">이름 저장</button></form>' : '<p class="gp-crew" id="gp-crew"></p>') + "</div>" +
      '<h3>함께 쓰는 사람</h3><ul class="gp-people" id="gp-people"></ul>' +
      '<h3>보고서 순서</h3><ul class="gp-nav">' + SECTIONS.map(function (s) { return '<li><a href="#' + s.id + '"><span>' + s.title + '</span><span data-done="' + s.id + '"></span></a></li>'; }).join("") + "</ul>" +
      '<h3>같은 조로 자세히 쓰기</h3><div class="gp-btns" style="margin-top:0"><a class="btn small" href="../design/index.html?g=' + r.code + '">탐구 설계</a><a class="btn small" href="../results/index.html?g=' + r.code + '">결과 정리</a></div>' +
      '<p class="gp-save" id="gp-save" role="status">' + (admin ? "선생님은 읽기만 할 수 있어요." : "저절로 저장되지만, 다 쓰면 임시저장도 눌러 주세요.") + "</p>" +
      '<div class="gp-btns">' + (admin ? "" : '<button class="btn" type="button" data-gsave>임시저장</button>') + '<button class="btn ghost small" type="button" id="gp-print">인쇄하기</button>' +
      (admin ? '<button class="btn ghost small" type="button" id="gp-lock"></button><button class="btn ghost small" type="button" id="gp-del">이 조 지우기</button>' : "") + "</div></div>";
    $("gp-report").innerHTML = '<div class="gp-print-head"><h1 id="gp-ptitle"></h1><p id="gp-pnames"></p></div>' +
      (admin ? '<form class="box gp-say no-print" id="gp-sayform" onsubmit="return false"><h2>선생님 한마디</h2><textarea id="gp-sayin" maxlength="2000" aria-label="선생님 한마디" placeholder="조원 모두에게 보여요"></textarea><div class="row"><button class="btn small" type="submit">보내기</button></div></form>'
             : '<div class="box gp-say no-print" id="gp-saybox" hidden><h2>선생님 한마디</h2><p id="gp-saytext"></p></div>') +
      SECTIONS.map(function (s) {
        return '<section class="box"><h2 id="' + s.id + '">' + s.title + "</h2>" + (s.table ? '<div id="gp-table"></div>' : "") +
          s.fields.map(field).join("") + (s.people ? '<div id="gp-mine"></div>' : "") + "</section>";
      }).join("") + (admin ? "" : '<div class="row gp-end"><button class="btn" type="button" data-gsave>임시저장</button></div>');
    $("gp-back").onclick = function (e) { e.preventDefault(); go(""); };
    $("gp-copy").onclick = function () { copy(r.code); };
    $("gp-print").onclick = function () { window.print(); };
    if (admin) teacher(r);
  }
  function teacher(r) {
    var fail = function (e) { console.warn(e); toast("하지 못했어요. 다시 눌러 주세요."); };
    $("gp-sayin").value = r.g.say || "";
    $("gp-sayform").onsubmit = function () { fs.updateDoc(ref(r.code), { say: $("gp-sayin").value.trim() }).then(function () { toast("보냈어요 💌"); }, fail); return false; };
    $("gp-crewin").value = r.g.names || "";
    $("gp-crewform").onsubmit = function () {
      var names = tidyNames($("gp-crewin").value); $("gp-crewin").value = names;
      fs.updateDoc(ref(r.code), { names: names }).then(function () { toast("조원 이름을 저장했어요 🐥"); }, fail); return false;
    };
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
    box.innerHTML = h + '</tbody></table></div><div class="row no-print" id="gp-tctl"><button class="btn small" type="button" data-rows="1">줄 추가</button><button class="btn ghost small" type="button" data-rows="-1">마지막 줄 빼기</button>' +
      '<label for="gp-trials" style="margin:0">측정 횟수</label><select id="gp-trials" class="gp-trials">' + [1, 2, 3, 4, 5].map(function (n) { return '<option value="' + n + '"' + (n === tr ? " selected" : "") + ">" + n + "번</option>"; }).join("") + "</select>" +
      '<select id="gp-gtype" class="gp-trials" aria-label="1번 그래프 모양">' + window.scienceGraph.TYPES.map(function (t) { return '<option value="' + t[0] + '">' + t[2] + "</option>"; }).join("") + '</select><a class="btn ghost small" style="text-decoration:none" href="../results/index.html?g=' + r.code + '#s3">그래프 더 넣기·고치기</a></div>' +
      '<div class="g-grid" id="gp-graphs"></div>';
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
    var G = window.scienceGraph, graphs = [{ t: G.unpack(r.val.g0).t }];
    for (i = 1; i < G.MAX; i++) if (r.val["g" + i]) graphs.push(G.unpack(r.val["g" + i]));
    var all = G.list({ gtype: r.val.gtype, graphs: graphs, xn: r.val.iv, yn: r.val.dv }), many = all.length > 1;
    all.forEach(function (g, i) { if (!i || graphs[i].src === "table") g.data = data; });
    if (!data.length) all = all.filter(function (g) { return g.data.length; });
    var box = $("gp-graphs"), cols = G.columns(all.length, box.clientWidth || 640), W = many ? 400 : 640;
    box.className = "g-grid" + (many ? " many" : ""); box.style.setProperty("--cols", cols);
    box.innerHTML = G.cards(all, W, many ? 250 : 320);
    $("gp-gtype").value = G.typeOf(r.val.gtype)[0];
  }
  function grow(el) { if (el.tagName === "TEXTAREA") { el.style.height = "auto"; el.style.height = el.scrollHeight + 4 + "px"; } }

  // 화면을 지금 내용에 맞춰요. 쓰고 있는 칸의 커서는 그대로 둬요.
  function paint(r) {
    var g = r.g, ps = people(g), who = ps.map(function (p) { return p.uid; }).join();
    $("gp-title").textContent = g.cls + " " + g.name + (g.task ? " · " + g.task : "");
    $("gp-ptitle").textContent = g.cls + " " + g.name + " 탐구 보고서" + (g.task ? ": " + g.task : "");
    $("gp-pnames").textContent = g.year + "학년도 · " + (g.names ? "조원: " + g.names + " · " : "") + "함께 쓴 사람: " + ps.map(function (p) { return p.sid + " " + p.name; }).join(", ");
    if (!admin) { $("gp-crewbox").hidden = !g.names; $("gp-crew").textContent = g.names || ""; }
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
    if (admin) $("gp-lock").textContent = g.open ? "쓰기 닫기" : "쓰기 열기";
    else {
      $("gp-saybox").hidden = !g.say; $("gp-saytext").textContent = g.say || "";
      if (!g.open) saveText("선생님이 쓰기를 닫았어요. 읽기만 할 수 있어요.");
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
