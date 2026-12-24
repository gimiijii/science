// 🧑‍🏫 선생님 화면: 제출 모아 보기 + 칸별 피드백 (제출과 피드백 쓰레드 담당)
(function () {
  var R = window.scienceReview;
  var $ = function (id) { return document.getElementById(id); };
  var F = null, page = new URLSearchParams(location.search).get("page") === "results" ? "results" : "design";
  var docs = [], unsub = null, open = null, dirty = false;

  R.ready().then(function (x) {
    F = x;
    if (!x.admin) {
      $("rv-gate").innerHTML = '<span class="e">🔒</span>선생님(관리자) 계정만 볼 수 있는 화면이에요.';
      return;
    }
    $("rv-gate").hidden = true; $("rv-app").hidden = false;
    setPage(page);
  }).catch(function (e) {
    console.warn(e);
    $("rv-gate").innerHTML = '<span class="e">⚠️</span>불러오지 못했어요. 새로고침해 주세요.';
  });

  function setPage(p) {
    if (dirty && !confirm("보내지 않은 피드백이 있어요. 그래도 다른 페이지로 갈까요?")) return;
    page = p; closeDetail();
    history.replaceState(null, "", "?page=" + p + location.hash);
    document.querySelectorAll("[data-page]").forEach(function (b) { b.setAttribute("aria-selected", b.dataset.page === p ? "true" : "false"); });
    if (unsub) unsub();
    docs = []; drawList();
    var q = F.fs.query(F.fs.collection(F.db, "submissions"), F.fs.where("page", "==", p));
    unsub = F.fs.onSnapshot(q, function (snap) {
      loadNumbers(snap.docChanges());
      docs = snap.docs.map(function (d) { var o = d.data(); o.id = d.id; o.no = R.noOf(d.id); return o; });
      numberAll(); drawYears(); drawList(); checkOpen();
    }, function (e) {
      console.warn(e);
      $("rv-count").textContent = "불러오지 못했어요 (" + (e.code || e.message) + ")";
    });
  }
  document.querySelectorAll("[data-page]").forEach(function (b) { b.addEventListener("click", function () { setPage(b.dataset.page); }); });

  // ---------- 보고서 번호 ----------
  // 학생 화면에 보이는 번호와 똑같이 보여 줘요. 학생의 보고서 목록(users/{uid}/saves/reports)과 지정 주제로 정해요(assets/topics.js의 number).
  var T = window.scienceTopics, lists = {};
  function loadNumbers(changes) {
    var ids = {};
    changes.forEach(function (c) { var u = c.doc.data().uid; if (c.type === "modified" || (c.type === "added" && !lists[u])) ids[u] = 1; });
    Object.keys(ids).forEach(function (u) {
      F.fs.getDoc(F.fs.doc(F.db, "users", u, "saves", "reports")).then(function (s) { return (s.exists() && s.data().list) || []; })
        .catch(function (e) { console.warn("보고서 번호 불러오기 실패", e); return lists[u] || []; })
        .then(function (a) { lists[u] = a; renumber(); });
    });
  }
  function numberAll() {
    docs.forEach(function (d) {
      if (!lists[d.uid]) { d.num = ""; return; }
      var data = parse(d.json), topic = [data.topic, (data.final || {}).topic, (data.draft || {}).topic].map(function (x) { return String(x || "").trim(); }).filter(Boolean)[0];
      var a = lists[d.uid].map(function (r) { return Object.assign({}, r); }), r = a.filter(function (x) { return x.no === d.no; })[0];
      if (!r || r.gone) { a = a.filter(function (x) { return x !== r; }); r = { no: d.no }; a.push(r); } // 목록이 아직 계정에 없으면 제출한 글로 봐요
      if (!r.title) r.title = topic || "";
      d.num = T.number(a)[d.no];
    });
  }
  function renumber() {
    numberAll(); drawList();
    var d = open && docs.filter(function (x) { return x.id === open.id; })[0];
    if (d && $("rv-num")) $("rv-num").textContent = "No." + d.num;
  }
  document.addEventListener("topics:change", renumber);

  function drawYears() {
    var sel = $("rv-year"), cur = sel.value;
    var years = {}; docs.forEach(function (d) { years[d.year || 0] = 1; });
    var ys = Object.keys(years).map(Number).sort(function (a, b) { return b - a; });
    sel.innerHTML = '<option value="">모든 학년도</option>' + ys.map(function (y) { return '<option value="' + y + '">' + (y ? y + "학년도" : "학년도 없음") + "</option>"; }).join("");
    if (cur && years[cur]) sel.value = cur;
    else if (!cur && ys.length) {
      var now = new Date(), sy = now.getFullYear() - (now.getMonth() < 2 ? 1 : 0);
      if (years[sy]) sel.value = String(sy);
    }
  }
  $("rv-year").addEventListener("change", drawList);
  $("rv-filter").addEventListener("change", drawList);

  $("rv-report").addEventListener("change", drawList);
  $("rv-class").addEventListener("change", drawList);
  $("rv-search").addEventListener("input", drawList);
  // 반: 학번 5자리면 첫 자리 = 학년, 다음 두 자리 = 반 (예: 30215 → 3학년 2반)
  function classOf(d) { var s = String(d.sid || ""); return /^[0-9]{5}$/.test(s) ? s[0] + "-" + Number(s.slice(1, 3)) : ""; }
  function className(k) { if (!k) return "반 모름"; var a = k.split("-"); return a[0] + "학년 " + a[1] + "반"; }
  function reportName(n) { var t = T && T.at(Number(n)); return "No." + n + " · " + (t ? t.title : "자유 주제"); }
  function fillSel(id, keys, name, sort) {
    var sel = $(id), cur = sel.value, first = sel.options[0].outerHTML;
    keys = keys.filter(function (k, i) { return keys.indexOf(k) === i; }).sort(sort);
    var h = first + keys.map(function (k) { return '<option value="' + esc(k) + '">' + esc(name(k)) + "</option>"; }).join("");
    if (sel.dataset.h !== h) { sel.innerHTML = h; sel.dataset.h = h; sel.value = keys.indexOf(cur) >= 0 ? cur : ""; }
  }
  function drawPickers(base) {
    fillSel("rv-report", base.filter(function (d) { return d.num; }).map(function (d) { return String(d.num); }), reportName, function (a, b) { return a - b; });
    fillSel("rv-class", base.map(classOf), className, function (a, b) { return String(a).localeCompare(String(b), "ko", { numeric: true }); });
  }
  function todo(d) { return d.status === "submitted" || d.status === "resubmitted"; }
  function shown() {
    var y = $("rv-year").value, f = $("rv-filter").value, rp = $("rv-report").value, cl = $("rv-class").value;
    var q = $("rv-search").value.trim().toLowerCase().replace(/\s+/g, "");
    var base = docs.filter(function (d) { return y === "" || String(d.year || 0) === y; });
    drawPickers(base); rp = $("rv-report").value; cl = $("rv-class").value;
    return base.filter(function (d) {
      if (rp && String(d.num) !== rp) return false;
      if (cl && classOf(d) !== cl) return false;
      if (q && (String(d.name || "") + String(d.sid || "")).toLowerCase().replace(/\s+/g, "").indexOf(q) < 0) return false;
      if (f === "todo") return todo(d);
      if (f === "feedback") return d.status === "feedback";
      if (f === "approved") return d.status === "approved";
      return true;
    }).sort(function (a, b) {
      return (todo(b) - todo(a)) || String(a.sid).localeCompare(String(b.sid), "ko", { numeric: true }) || (a.year || 0) - (b.year || 0) || (a.num || a.no) - (b.num || b.no);
    });
  }
  function drawList() {
    var list = shown(), n = docs.filter(todo).length;
    $("rv-count").textContent = "전체 " + docs.length + "개 · 확인할 것 " + n + "개";
    $("rv-none").hidden = list.length > 0;
    $("rv-list").innerHTML = list.map(function (d) {
      var S = R.STATUS[d.status] || R.STATUS.none;
      var label = R.label(d) + ((d.status === "feedback" || d.status === "approved") && d.seen ? " · 학생이 읽음" : "");
      return '<tr class="' + (todo(d) ? "rv-todo" : "") + '"><td>' + esc(d.sid) + "</td><td>" + esc(d.name) + "</td><td>" + (d.num ? "No." + d.num : "…") + '</td><td><span class="rv-badge ' + S[0] + '">' + label + "</span></td><td>" +
        esc(R.when(d.submittedAt)) + "</td><td>" + (d.count || 1) + '</td><td><button class="btn small" type="button" data-open="' + esc(d.id) + '">' + (todo(d) ? "읽고 피드백 ✍️" : "보기") + "</button></td></tr>";
    }).join("");
  }
  $("rv-list").addEventListener("click", function (e) {
    var b = e.target.closest("[data-open]"); if (!b) return;
    if (dirty && !confirm("보내지 않은 피드백이 있어요. 그래도 다른 보고서를 볼까요?")) return;
    openDetail(b.dataset.open);
  });

  // ---------- 한 학생 자세히 보기 ----------
  var QUICK = ["아주 잘 썼어요!", "초록색으로 표시한 칸을 다시 생각해 보세요.", "숫자와 단위를 더 구체적으로 써 보세요.", "탐구버디와 같이 읽고 고쳐 보세요.", "✅ 이대로 실험해도 좋아요!"];
  function parse(j) { try { return JSON.parse(j || "{}"); } catch (e) { return {}; } }
  function plain(h) { return String(h || "").replace(/<[^>]*>/g, "").trim(); }
  function openDetail(id) {
    var d = docs.filter(function (x) { return x.id === id; })[0]; if (!d) return;
    open = { id: id, at: d.submittedAt && d.submittedAt.toMillis ? d.submittedAt.toMillis() : 0 };
    dirty = false;
    var data = parse(d.json), prev = d.prevJson ? parse(d.prevJson) : null;
    var secs = R.sections(page, data), before = prev ? R.sections(page, prev) : null;
    var fb = d.feedback || {}, ff = R.notes(fb);
    var stage = R.stageOf(d);
    // 학생이 고쳐서 다시 냈거나 최종안을 새로 냈으면 피드백 칸은 비워 두고, 지난번 피드백은 작게 보여 줘요
    var fresh = d.status === "resubmitted" || d.status === "submitted";
    var h = '<div class="box"><div class="rv-detail-head"><h2>' + esc(d.sid) + " " + esc(d.name) + ' · <span id="rv-num">No.' + (d.num || "…") + "</span></h2>" +
      '<span class="rv-badge ' + (R.STATUS[d.status] || R.STATUS.none)[0] + '">' + esc(R.label(d)) + "</span>" +
      '<span class="rv-when">' + esc(R.when(d.submittedAt)) + " 제출 · " + (d.count || 1) + "번째</span>" +
      '<button class="btn ghost small" type="button" id="rv-close" style="margin-left:auto">✖ 목록으로</button></div>' +
      '<p class="tip">' + (stage === "draft" ? "지금은 <b>초안</b>을 보는 차례예요. 통과시키면 학생은 초안을 더 못 고치고, 피드백을 보며 최종안을 써요."
        : "초안은 통과했고, 지금은 <b>최종안</b>을 보는 차례예요. 최종안에서 초안과 달라진 곳은 학생 화면처럼 빨간색으로 보여요.") +
      (prev ? " 오른쪽 칸 목록의 빨간 표시는 지난번 제출과 달라진 칸이에요." : "") + "</p>" +
      '<p class="tip" id="rv-newer" hidden>이 학생이 방금 다시 제출했어요. <button class="btn small" type="button" id="rv-reload">새 제출 보기</button></p>' +
      "</div>";
    h += '<div class="rv-split"><div class="rv-screen">' +
      '<div class="tabs" role="tablist" aria-label="초안과 최종안">' +
      '<button class="tab" type="button" role="tab" data-v="draft">초안' + (R.draftDone(d) ? " ✅" : "") + '</button>' +
      '<button class="tab" type="button" role="tab" data-v="final">최종안</button>' +
      '<span class="rv-when">아래는 학생 화면 그대로예요 (고칠 수는 없어요)</span></div>' +
      '<iframe id="rv-frame" title="학생이 낸 보고서 화면" loading="eager"></iframe></div>' +
      '<aside class="rv-side"><h3 class="rv-side-h">칸별 피드백</h3><div id="rv-secs">';
    secs.forEach(function (s, i) {
      var empty = !plain(s.html), changed = before && plain(before[i].html) !== plain(s.html) ? before[i] : null;
      h += '<div class="rv-sec' + (empty ? " rv-empty" : "") + (changed ? " rv-changed" : "") + '"' + (s.ver ? ' data-ver="' + s.ver + '"' : "") + ">" +
        '<h3><button type="button" class="rv-go" data-go="' + i + '" title="학생 화면에서 이 칸 보기">' + esc(s.label) + "</button>" + (empty ? ' <small class="rv-mute">(비어 있음)</small>' : "") + (changed ? '<span class="rv-tag">지난 제출과 달라짐</span>' : "") + "</h3>" +
        (changed ? '<details class="rv-prev"><summary>지난번 내용</summary>' + (plain(changed.html) ? changed.html : "<i>(비어 있었어요)</i>") + "</details>" : "") +
        (fresh && ff[s.fkey] ? '<p class="rv-old">지난번 피드백: ' + esc(ff[s.fkey]) + "</p>" : "") +
        '<textarea data-fkey="' + s.fkey + '" rows="1" placeholder="이 칸 피드백 (비워 두면 안 보내요)" aria-label="' + esc(s.label) + ' 피드백">' + (fresh ? "" : esc(ff[s.fkey] || "")) + "</textarea></div>";
    });
    h += "</div>";
    h += '<div class="rv-overall-box"><h3 class="rv-side-h">전체 피드백</h3><div class="rv-quick">' +
      QUICK.map(function (q) { return '<button type="button" class="btn ghost small" data-quick="' + esc(q) + '">' + esc(q) + "</button>"; }).join("") +
      '</div><textarea id="rv-overall" rows="3" placeholder="예) 탐구 질문이 아주 구체적이에요! 통제 변인을 두 개만 더 찾아볼까요?">' + (fresh ? "" : esc(fb.overall || "")) + "</textarea>" + (fresh && fb.overall ? '<p class="rv-old">지난번 전체 피드백: ' + esc(fb.overall) + "</p>" : "") + "</div>";
    h += '<div class="rv-send-bar"><button class="btn" type="button" id="rv-sendfb" data-st="feedback">↩️ 고쳐 오도록 되돌려 보내기</button>' +
      '<button class="btn rv-ok" type="button" id="rv-approve" data-st="approved">' + (stage === "draft" ? "✅ 초안 통과 (최종안 쓰게 하기)" : "✅ 최종안 통과") + "</button>" +
      '<span class="rv-when" id="rv-sendmsg">' + (d.feedbackAt ? "지난 피드백: " + esc(R.when(d.feedbackAt)) + (d.seen ? " · 학생이 읽음 ✅" : "") : "") + "</span>" +
      '<button class="btn ghost small" type="button" id="rv-next">다음 보고서 →</button></div>';
    h += "</aside></div>";
    var box = $("rv-detail");
    box.innerHTML = h; box.hidden = false; $("rv-listbox").hidden = true;
    open.secs = secs; open.stage = stage;
    showVer(stage);
    box.querySelectorAll("textarea").forEach(grow);
    loadPhoto(id).then(function (photo) { showScreen(id, data, photo, stage); });
    window.scrollTo({ top: box.offsetTop - 80, behavior: "smooth" });
  }

  // ---------- 학생 화면 그대로 보기 (iframe) ----------
  // 제출본을 학생 페이지의 저장 모양으로 바꿔 localStorage "science:rvview"에 넣고, 학생 페이지를 "?rvview=1"로 열어요(assets/common.js).
  // 그 페이지는 메모리 저장 공간만 써서 선생님 기기·계정에는 아무것도 저장하지 않아요. 여기서는 모든 칸을 읽기 전용으로 잠가요.
  var HIDE = ".top, .foot, .menu-btn, .toast, #rp-bar, .rv-box, .save-top, [data-save], .save-fab, #r-save-fab, #r-save, .cloud-banner, #g-copy, #r-copy, .rv-final-card, .rv-lock, #rv-final-card { display: none !important; }" +
    " body { padding-left: 0 !important; background: #fff; } .wrap { padding-top: 14px !important; padding-bottom: 24px !important; max-width: none !important; }";
  function frameDoc() { var f = $("rv-frame"); try { return f && f.contentDocument; } catch (e) { return null; } }
  function showScreen(id, data, photo, ver) {
    if (!open || open.id !== id) return;
    var f = $("rv-frame"), d = docs.filter(function (x) { return x.id === id; })[0] || {};
    localStorage.setItem("science:rvview", JSON.stringify({ at: Date.now(), who: { sid: d.sid, name: d.name, year: d.year }, store: R.viewStore(page, data, photo) }));
    f.onload = function () {
      var doc = frameDoc(); if (!doc) return;
      var st = doc.createElement("style"); st.textContent = HIDE; doc.head.appendChild(st);
      lockFrame();
      new MutationObserver(function () { clearTimeout(lockT); lockT = setTimeout(lockFrame, 80); }).observe(doc.body, { childList: true, subtree: true });
      doc.addEventListener("click", function () { setTimeout(lockFrame, 80); }, true);
      setTimeout(function () { frameVer(open && open.ver || ver); fit(); }, 300);
      if (window.ResizeObserver) new ResizeObserver(fit).observe(doc.body);
      setTimeout(fit, 1200);
      localStorage.removeItem("science:rvview"); // 다 읽었으니 지워요
    };
    f.src = "../" + page + "/index.html?no=" + R.noOf(id) + "&rvview=1";
  }
  var lockT;
  function lockFrame() {
    var doc = frameDoc(); if (!doc) return;
    doc.querySelectorAll("input, textarea, select, button").forEach(function (el) {
      if (el.matches("[data-ver], [data-rver], [role=tab], .g-pick, .g-pick *, summary, [data-view-ok]")) return; // data-view-ok: 인쇄·복사처럼 글을 바꾸지 않는 단추
      if (/^(text|date|number|search|url|email|tel)$/.test(el.type) || el.tagName === "TEXTAREA") el.readOnly = true; else el.disabled = true;
    });
    var w = $("rv-frame").contentWindow;
    if (w && w.resultsTable && w.resultsTable.lock) try { w.resultsTable.lock(true); } catch (e) {}
  }
  function fit() {
    var f = $("rv-frame"), doc = frameDoc(); if (!f || !doc || !doc.documentElement) return;
    f.style.height = Math.max(400, doc.documentElement.scrollHeight) + "px";
  }
  // 학생 화면의 초안/최종안 탭도 같이 바꿔요
  function frameVer(v) {
    var doc = frameDoc(); if (!doc) return;
    var b = doc.querySelector('[data-ver="' + v + '"], [data-rver="' + v + '"]');
    if (b && b.getAttribute("aria-selected") !== "true") b.click();
    setTimeout(function () { lockFrame(); fit(); }, 150);
  }
  function goField(s) {
    var doc = frameDoc(); if (!doc) return;
    if (s.ver) frameVer(s.ver);
    setTimeout(function () {
      var el = doc.querySelector(s.go); if (!el) { toast("학생 화면에서 그 칸을 찾지 못했어요"); return; }
      var w = $("rv-frame").contentWindow;
      if (w.designReveal) w.designReveal(el);
      setTimeout(function () {
        var r = el.getBoundingClientRect(), fr = $("rv-frame").getBoundingClientRect();
        window.scrollTo({ top: window.scrollY + fr.top + r.top - 120, behavior: "smooth" });
        el.classList.add("rv-flag"); setTimeout(function () { el.classList.remove("rv-flag"); }, 2500);
        fit();
      }, 120);
    }, 200);
  }

  // 결과 정리 사진: submissionPhotos/{제출 id} 문서에서 불러와요 (학생 화면 보기에 넣어요)
  function loadPhoto(id) {
    document.querySelectorAll("#rv-secs .rv-prev .rv-photo").forEach(function (el) { el.textContent = "(지난번 사진은 따로 남기지 않아요)"; });
    if (page !== "results") return Promise.resolve("");
    return F.fs.getDoc(F.fs.doc(F.db, "submissionPhotos", id)).then(function (s) {
      var src = s.exists() ? String(s.data().photo || "") : "";
      return /^data:image\//.test(src) ? src : "";
    }, function (e) { console.warn("사진 불러오기 실패", e); return ""; });
  }
  function showVer(v) {
    if (open) open.ver = v;
    document.querySelectorAll("#rv-detail [data-v]").forEach(function (b) { b.setAttribute("aria-selected", b.dataset.v === v ? "true" : "false"); });
    document.querySelectorAll("#rv-secs .rv-sec").forEach(function (s) { s.hidden = s.dataset.ver && s.dataset.ver !== v; });
    frameVer(v);
  }
  function grow(ta) { ta.style.height = "auto"; ta.style.height = Math.max(44, ta.scrollHeight + 4) + "px"; }
  function closeDetail() {
    open = null; dirty = false;
    $("rv-detail").hidden = true; $("rv-detail").innerHTML = ""; $("rv-listbox").hidden = false;
  }
  function checkOpen() {
    if (!open) return;
    var d = docs.filter(function (x) { return x.id === open.id; })[0];
    var at = d && d.submittedAt && d.submittedAt.toMillis ? d.submittedAt.toMillis() : 0;
    if (d && at && open.at && at !== open.at && $("rv-newer")) $("rv-newer").hidden = false;
  }

  $("rv-detail").addEventListener("input", function (e) { if (e.target.tagName === "TEXTAREA") { dirty = true; grow(e.target); } });
  $("rv-detail").addEventListener("click", function (e) {
    var t = e.target;
    if (t.id === "rv-close") { if (!dirty || confirm("보내지 않은 피드백이 있어요. 그래도 목록으로 갈까요?")) closeDetail(); return; }
    if (t.id === "rv-reload") { openDetail(open.id); return; }
    if (t.dataset.v) { showVer(t.dataset.v); return; }
    var g = t.closest && t.closest(".rv-go"); if (g) { goField(open.secs[+g.dataset.go]); return; }
    if (t.dataset.quick) {
      var o = $("rv-overall"); o.value = (o.value.trim() ? o.value.trim() + "\n" : "") + t.dataset.quick; grow(o); dirty = true; o.focus(); return;
    }
    if (t.id === "rv-next") {
      if (dirty && !confirm("보내지 않은 피드백이 있어요. 그래도 다음 보고서로 갈까요?")) return;
      var list = shown(), i = list.map(function (x) { return x.id; }).indexOf(open.id);
      var nx = list.filter(function (x, j) { return j > i && x.id !== open.id; })[0] || list.filter(function (x) { return x.id !== open.id; })[0];
      if (nx) openDetail(nx.id); else { toast("다음 보고서가 없어요"); closeDetail(); }
      return;
    }
    if (t.id === "rv-sendfb" || t.id === "rv-approve") sendFeedback(t, t.dataset.st);
  });

  function sendFeedback(btn, status) {
    var fields = {};
    document.querySelectorAll("#rv-secs textarea[data-fkey]").forEach(function (ta) { var v = ta.value.trim(); if (v) fields[ta.dataset.fkey] = v.slice(0, 2000); });
    var overall = $("rv-overall").value.trim().slice(0, 4000);
    if (status !== "approved" && !overall && !Object.keys(fields).length) { toast("어디를 고치면 좋을지 피드백을 한 칸 이상 적어 주세요"); return; }
    btn.disabled = true;
    var fbk = { overall: overall, fields: fields }, draftOk = status === "approved" && open.stage === "draft";
    var up = { feedback: fbk, feedbackAt: F.fs.serverTimestamp(), status: status, seen: false };
    // 초안 통과: 학생은 초안을 더 못 고치고, 이 피드백이 최종안 맨 위에 보여요
    if (draftOk) { up.draftApproved = true; up.draftFeedback = fbk; up.draftApprovedAt = F.fs.serverTimestamp(); }
    var dref = F.fs.doc(F.db, "submissions", open.id);
    F.fs.updateDoc(dref, up).catch(function (x) {
      // 새 보안 규칙 게시 전: 초안 통과 표시 없이 보내요. 학생 화면은 "통과"를 초안 통과로 봐요(common-review.js draftDone)
      if (!draftOk || !/permission/i.test(x.code || x.message || "")) throw x;
      delete up.draftApproved; delete up.draftFeedback; delete up.draftApprovedAt;
      return F.fs.updateDoc(dref, up);
    }).then(function () {
      dirty = false;
      toast(draftOk ? "초안을 통과시켰어요! 이제 학생이 최종안을 써요 🎉" : status === "approved" ? "최종안을 통과시켰어요! 🎉" : "학생에게 되돌려 보냈어요 ↩️");
      $("rv-sendmsg").textContent = draftOk ? "방금 초안을 통과시켰어요 ✅ 학생 화면에 최종안을 쓰라는 안내가 떠요." : status === "approved" ? "방금 통과시켰어요 ✅" : "방금 되돌려 보냈어요. 학생이 고쳐서 다시 내면 '확인할 것'에 다시 떠요.";
    }, function (e) {
      console.warn(e);
      toast(/permission/i.test(e.code || e.message || "") ? "보내지 못했어요: Firestore 보안 규칙을 확인해 주세요" : "보내지 못했어요. 인터넷 연결을 확인해 주세요");
    }).then(function () { btn.disabled = false; });
  }
  window.addEventListener("beforeunload", function (e) { if (dirty) { e.preventDefault(); e.returnValue = ""; } });
})();
