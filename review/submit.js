// 📮 학생 화면: "선생님께 제출" 상자 (제출과 피드백 쓰레드 담당)
// 페이지에서 이렇게 한 줄만 넣어요:  <script src="../review/submit.js?v=1" data-page="design"></script>
// 학생은 계속 자기 작업본(이 기기·내 계정 임시저장)을 가지고 있고, 제출하면 그 순간 내용이 제출본으로 복사돼요.
(function () {
  var me = document.currentScript;
  var page = me && me.dataset.page;
  if (!page) return;
  // 탐구 고급(pro/)처럼 한 화면에 설계와 결과가 같이 있으면 data-into="#자리"를 적어요. 그 자리에 작은 상자로 들어가요.
  var into = me.dataset.into;
  if (window.GROUP_CODE || window.REVIEW_VIEW) return; // 조 모드에서는 조 글이 내 이름으로 제출되지 않게 상자를 띄우지 않아요
  if (document.documentElement.classList.contains("rp-empty")) return; // 보고서를 모두 지웠으면 제출할 것이 없어요 (assets/reports.js)
  var base = new URL("./", me.src).href;
  var css = document.createElement("link");
  css.rel = "stylesheet"; css.href = base + "review.css?v=15";
  document.head.appendChild(css);
  var lib = document.createElement("script");
  lib.src = base + "common-review.js?v=13";
  lib.onload = start;
  document.head.appendChild(lib);

  function start() {
    var R = window.scienceReview, NO = window.REPORT_NO || 1; // 저장 자리. 화면에는 shown()을 보여 줘요
    function shown() { return window.scienceTopics ? window.scienceTopics.label() : NO; }
    var box = document.createElement("section");
    box.className = "box rv-box no-print rv-quiet"; // rv-quiet: 아직 낸 적이 없고 알릴 것도 없어요 (탐구 설계는 이때 상자를 숨겨요)
    box.id = into ? "rv-box-" + page : "rv-box";
    box.setAttribute("aria-live", "polite");
    box.innerHTML =
      '<div class="rv-head"><h2>' + (into ? (page === "design" ? "설계 제출" : "결과 제출") : '선생님께 제출하기 <small data-rv="rv-no">No.' + shown() + '</small>') + '</h2><span class="rv-badge rv-st-none" data-rv="rv-badge">불러오는 중…</span></div>' +
      '<p class="rv-msg" data-rv="rv-msg">다 쓰면 선생님께 제출해요. 제출한 뒤에도 내 글은 그대로 있어서 계속 고칠 수 있어요.</p>' +
      '<div class="rv-fb" data-rv="rv-fb" hidden></div>' +
      '<div class="rv-actions"><button class="btn" type="button" data-rv="rv-send" disabled>선생님께 제출하기</button>' +
      '<span class="rv-when" data-rv="rv-when"></span>' +
      '<a class="btn ghost small" data-rv="rv-teacher" href="' + base + 'index.html?page=' + page + '#submissions" hidden style="text-decoration:none">관리 (제출 보기)</a></div>';
    var head = document.getElementById("rp-bar") || document.querySelector("main .page-head");
    if (into) document.querySelector(into).appendChild(box);
    else if (head) head.insertAdjacentElement("afterend", box); else document.querySelector("main").prepend(box);
    var $ = function (id) { return box.querySelector('[data-rv="' + id + '"]'); };
    // 선생님 피드백은 제출 상자 밖, 바로 아래로 꺼내서 화면을 내려도 맨 위에 붙어 있게 해요 (사용자 요청)
    var fbBox = $("rv-fb");
    if (!into) { fbBox.classList.add("rv-pin"); box.insertAdjacentElement("afterend", fbBox); }
    var fbOpen = true; try { fbOpen = sessionStorage.getItem("science:rvpin") !== "0"; } catch (e) {}
    // 위에 붙는 머리 줄(사이트 맨 위 줄, 탐구 설계 윗줄, 결과 정리 탭 줄) 바로 아래에 붙여요
    function pinTop() {
      var t = 0;
      document.querySelectorAll(".top, main > .dz-top, .res .r-ver").forEach(function (el) {
        var cs = getComputedStyle(el);
        if (cs.display === "none" || (cs.position !== "sticky" && cs.position !== "fixed")) return;
        if (el.offsetHeight > innerHeight * 0.4 || el.getBoundingClientRect().width < innerWidth * 0.5) return; // 옆 메뉴처럼 길쭉한 것은 빼요
        t = Math.max(t, (parseFloat(cs.top) || 0) + el.offsetHeight);
      });
      if (fbBox.style.top !== t + "px") fbBox.style.top = t + "px";
    }
    var pinRaf = 0;
    function pinSoon() { if (!pinRaf) pinRaf = requestAnimationFrame(function () { pinRaf = 0; if (!fbBox.hidden) pinTop(); }); }
    if (!into) { window.addEventListener("resize", pinSoon); window.addEventListener("scroll", pinSoon, { passive: true }); setTimeout(pinTop, 300); }

    var F = null, sub = null, ref = null;
    R.ready().then(function (x) {
      F = x;
      if (x.admin) $("rv-teacher").hidden = false;
      ref = x.fs.doc(x.db, "submissions", R.docId(x.user.uid, page, NO));
      x.fs.onSnapshot(ref, function (s) { sub = s.exists() ? s.data() : null; draw(); },
        function (e) { console.warn("제출 상태 불러오기 실패", e); sub = null; draw("제출 상태를 불러오지 못했어요. 새로고침해 보세요."); });
    }).catch(function (e) { console.warn(e); box.classList.remove("rv-quiet"); $("rv-badge").textContent = "로그인하면 제출할 수 있어요"; });

    function changedSinceSubmit() {
      if (!sub || !sub.json) return false;
      return !R.same(page, JSON.stringify(R.collect(page)), sub.json);
    }
    function draw(err) {
      var st = sub ? sub.status : "none", S = R.STATUS[st] || R.STATUS.none;
      var badge = $("rv-badge");
      var fresh = (st === "feedback" || st === "approved") && !sub.seen;
      box.classList.toggle("rv-quiet", !sub && !err);
      badge.className = "rv-badge " + S[0] + (fresh ? " rv-new" : "");
      var stage = R.stageOf(sub), done = R.draftDone(sub);
      badge.textContent = !sub ? S[1] : fresh ? (st === "approved" ? (stage === "draft" ? "초안 통과! 최종안을 써요" : "최종안까지 통과했어요!") : "선생님이 되돌려 보냈어요!") : R.label(sub);
      $("rv-send").disabled = !F;
      $("rv-send").textContent = !sub ? "초안 제출하기" : !done ? "고친 초안 다시 제출하기" : stage === "draft" ? "최종안 제출하기" : "고친 최종안 다시 제출하기";
      if (into) $("rv-send").textContent = sub ? "다시 제출하기" : "선생님께 제출하기";
      $("rv-when").textContent = sub ? "마지막 제출: " + R.when(sub.submittedAt) + (sub.count > 1 ? " (" + sub.count + "번째)" : "") : "";
      var msg = err || (
        !sub ? "초안을 다 쓰면 선생님께 제출해요. 선생님이 초안을 통과시키면 최종안을 써요." :
        st === "feedback" ? (stage === "draft" ? "↩️ 선생님이 초안을 고쳐 오라고 되돌려 보냈어요. 피드백을 읽고 초안을 고친 다음, 다시 제출해 주세요." : "↩️ 선생님이 최종안을 고쳐 오라고 되돌려 보냈어요. 피드백을 읽고 최종안을 고친 다음, 다시 제출해 주세요.") :
        st === "approved" && stage === "draft" ? "✅ 초안이 통과됐어요! 초안은 이제 고칠 수 없어요. '최종안' 탭에서 선생님 피드백을 보며 최종안을 쓰고 제출해 주세요." :
        st === "approved" ? "🎉 최종안까지 통과했어요! 수고했어요." :
        stage === "final" ? "최종안을 제출했어요. 선생님이 읽고 피드백을 보내 주실 거예요." :
        "초안을 제출했어요. 선생님이 읽고 피드백을 보내 주실 거예요. 그동안에도 계속 고칠 수 있어요.");
      if (into && !err) msg = ""; // 탐구 고급에서는 안내 글을 빼요
      if (sub && !err && changedSinceSubmit()) msg += " ✏️ 제출한 뒤에 고친 내용이 있어요.";
      $("rv-msg").textContent = msg;
      drawFeedback();
      flow();
    }

    // ---------- 피드백 보여 주기 ----------
    var fbList = [], flagged = [];
    function clearFlags() { flagged.forEach(function (el) { el.classList.remove("rv-flag"); el.removeAttribute("title"); }); flagged = []; }
    function drawFeedback() {
      var box = fbBox, st = sub && sub.status;
      clearFlags();
      fbList = [];
      var ok = st === "approved", fb, title;
      // 지금 고칠 때 봐야 하는 피드백을 골라요
      if (st === "feedback") { fb = sub.feedback; title = "↩️ 고쳐 오도록 되돌아왔어요"; }
      else if (ok && (into || R.stageOf(sub) === "final")) { fb = sub.feedback; title = "🎉 통과했어요!"; }
      else if (!into && R.draftDone(sub)) { fb = R.draftFeedback(sub); title = "📌 선생님 피드백 <small>초안을 통과시키며 남긴 말 · 최종안에 반영해요</small>"; }
      else { fb = sub && sub.feedback; title = "선생님 피드백"; }
      var fields = R.notes(fb);
      if (!ok && (!fb || (!String(fb.overall || "").trim() && !Object.keys(fields).length))) { box.hidden = true; box.innerHTML = ""; return; }
      fb = fb || {};
      var secs = R.sections(page, {});
      var byKey = {}; secs.forEach(function (s) { byKey[s.fkey] = s; });
      Object.keys(fields).forEach(function (k) {
        var note = String(fields[k] || "").trim();
        if (note && byKey[k]) fbList.push({ s: byKey[k], note: note });
      });
      fbList.sort(function (a, b) { return secs.indexOf(a.s) - secs.indexOf(b.s); });
      var h = '<h3>' + title + ' <small>' + esc(R.when(sub.feedbackAt)) + "</small>" +
        (into ? "" : '<button type="button" class="btn ghost small rv-pin-t" data-rvpin aria-expanded="' + fbOpen + '">' + (fbOpen ? "접기 ▲" : "펴기 ▼") + "</button>") + "</h3>";
      h += '<div class="rv-pin-body"' + (!into && !fbOpen ? " hidden" : "") + ">";
      if (String(fb.overall || "").trim()) h += '<p class="rv-overall">' + esc(fb.overall).replace(/\n/g, "<br>") + "</p>";
      if (fbList.length) {
        h += '<ul class="rv-notes">' + fbList.map(function (f, i) {
          return '<li><b>' + esc(f.s.label) + (f.s.part ? " <small>(" + f.s.part + ")</small>" : "") + "</b>" +
            '<span>' + esc(f.note).replace(/\n/g, "<br>") + '</span><button type="button" class="btn ghost small" data-go="' + i + '">이 칸 보기</button></li>';
        }).join("") + "</ul>";
      }
      if ((sub.status === "feedback" || sub.status === "approved") && !sub.seen) h += '<button type="button" class="btn small" data-rv="rv-seen">✅ ' + (ok ? "확인했어요" : "피드백 읽었어요") + '</button>';
      h += "</div>";
      box.innerHTML = h; box.hidden = false;
      if (!into) pinTop();
      flagFields();
      popup();
    }
    // ---------- 통과·피드백이 오면 팝업으로 알려 줘요 (사용자 요청) ----------
    // "확인했어요"를 누르면 읽음(seen)으로 표시해서 다시 안 떠요. "닫기"는 이 창을 닫을 때까지만 안 떠요.
    var pop = null;
    function popKey() { return "science:rvpop:" + (ref && ref.id) + ":" + ((sub && sub.feedbackAt && sub.feedbackAt.seconds) || ""); }
    function popup() {
      var fresh = sub && (sub.status === "feedback" || sub.status === "approved") && !sub.seen;
      if (!fresh) { if (pop) { pop.remove(); pop = null; } return; }
      try { if (sessionStorage.getItem(popKey())) return; } catch (e) {}
      if (pop || document.querySelector(".rv-pop")) return; // 한 번에 하나만 (탐구 고급은 상자가 둘이에요)
      var ok = sub.status === "approved", draftOk = ok && R.stageOf(sub) === "draft" && !into;
      var fb = sub.feedback || {}, all = String(fb.overall || "").trim();
      var title = draftOk ? "🎉 초안이 통과됐어요!" : ok ? "🎉 " + (into ? "" : "최종안까지 ") + "통과했어요!" : "↩️ 선생님 피드백이 왔어요";
      var guide = draftOk ? "이제 초안은 고칠 수 없어요. 최종안 탭에서 선생님 피드백을 보며 최종안을 써요."
        : ok ? "수고했어요!" : "선생님이 고쳐 오라고 되돌려 보냈어요. 피드백을 읽고 고친 다음 다시 제출해요.";
      var go = draftOk ? "최종안 쓰러 가기 →" : ok ? "확인했어요" : "피드백 보고 고치기";
      pop = document.createElement("div"); pop.className = "rv-pop no-print"; pop.setAttribute("role", "dialog"); pop.setAttribute("aria-modal", "true");
      pop.innerHTML = '<div class="rv-pop-card"><h2>' + title + '</h2><p class="rv-pop-sub">' + esc(page === "design" ? "탐구 설계" : "탐구 결과 정리") + " No." + esc(shown()) + "</p>" +
        (all ? '<p class="rv-pop-fb"><b>선생님:</b> ' + esc(all).replace(/\n/g, "<br>") + "</p>" : "") +
        (fbList.length ? '<p class="rv-pop-n">칸별 피드백 ' + fbList.length + "개가 있어요.</p>" : "") +
        "<p>" + guide + '</p><div class="rv-pop-btns"><button type="button" class="btn ghost" data-pop="later">닫기</button><button type="button" class="btn" data-pop="go">' + go + "</button></div></div>";
      document.body.appendChild(pop);
      pop.querySelector('[data-pop="go"]').focus();
      pop.addEventListener("click", function (e) {
        var b = e.target.closest("[data-pop]"); if (!b && e.target !== pop) return;
        try { sessionStorage.setItem(popKey(), "1"); } catch (x) {}
        pop.remove(); pop = null;
        if (!b || b.dataset.pop === "later") return;
        F.fs.updateDoc(ref, { seen: true }).catch(function (x) { console.warn(x); });
        if (draftOk) { var t = document.querySelector("[" + TAB + '="final"]'); if (t) t.click(); window.scrollTo({ top: 0, behavior: "smooth" }); }
        else if (!ok) fbBox.scrollIntoView({ behavior: "smooth", block: "center" });
      });
    }
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && pop) pop.querySelector('[data-pop="later"]').click(); });
    // 초안·최종안 탭: 탐구 설계는 data-ver, 결과 정리는 data-rver (탐구 고급에는 둘 다 있어요)
    var TAB = page === "design" ? "data-ver" : "data-rver";
    function curVer() {
      var b = document.querySelector("[" + TAB + '][aria-selected="true"]');
      return b ? b.getAttribute(TAB) : null;
    }
    // 피드백 받은 칸에 노란 테두리 표시 (지금 보고 있는 탭만)
    function flagFields() {
      clearFlags();
      var v = curVer();
      fbList.forEach(function (f) {
        if (f.s.ver && f.s.ver !== v) return;
        var el = document.querySelector(f.s.go);
        if (el) { flagged.push(el); el.classList.add("rv-flag"); el.title = "선생님: " + f.note; }
      });
    }
    fbBox.addEventListener("click", function (e) {
      if (e.target.closest("[data-rvpin]")) { fbOpen = !fbOpen; try { sessionStorage.setItem("science:rvpin", fbOpen ? "1" : "0"); } catch (x) {} drawFeedback(); return; }
      if (e.target.dataset.rv === "rv-seen") {
        F.fs.updateDoc(ref, { seen: true }).then(function () { toast("피드백을 읽었다고 표시했어요 🐥"); }, function (x) { console.warn(x); toast("표시하지 못했어요. 다시 눌러 주세요"); });
        return;
      }
      var b = e.target.closest("[data-go]"); if (!b) return;
      var f = fbList[+b.dataset.go];
      if (f.s.ver && f.s.ver !== curVer()) {
        var tab = document.querySelector("[" + TAB + '="' + f.s.ver + '"]'); if (tab) tab.click();
      }
      setTimeout(function () {
        flagFields();
        var el = document.querySelector(f.s.go);
        if (!el) { toast("그 칸을 찾지 못했어요"); return; }
        if (window.designReveal) window.designReveal(el); // 탐구 설계: 닫힌 단계면 열어 줘요
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        setTimeout(function () { try { el.focus({ preventScroll: true }); } catch (x) {} }, 400);
      }, 60);
    });
    document.addEventListener("click", function (e) { if (e.target.closest("[" + TAB + "]")) setTimeout(flagFields, 60); });
    var redrawT;
    document.addEventListener("input", function () { clearTimeout(redrawT); redrawT = setTimeout(function () { if (sub) draw(); }, 800); });


    // ---------- 초안 → 통과 → 최종안 (사용자 요청 2026-12-23) ----------
    // 초안이 통과되면 초안 탭의 칸을 잠그고, 최종안 탭 맨 위에 선생님 피드백과 "초안 불러오기" 단추를 크게 보여 줘요.
    // 화면만 잠가요(글은 그대로 남아요). 탐구 고급(into)은 한 화면이라 여기서는 안 해요.
    var FIELDS = "#design input, #design textarea, #design select, form[data-autosave] input, form[data-autosave] textarea, form[data-autosave] select, #r-body input, #r-trials input";
    var EDIT = "#q-make, #mat-fill, #proc-add, #to-results, #cv-pick button, #proc .x, #r-import, #r-add, #r-body .del-row, .frame, #csv-move, #csv-board, #pain button";
    var locked = [], card = null, bar = null, flowT;
    var COPY = page === "design" ? "g-copy" : "r-copy";
    function tipEl() { return document.getElementById(page === "design" ? "ver-tip" : "r-ver-tip") || document.querySelector("[" + TAB + "]"); }
    // keep: 곧바로 다시 잠글 때. 그래프 칸을 풀었다 잠그면 다시 그려져서 아래 MutationObserver가 끝없이 돌아요
    function unlock(keep) {
      locked.forEach(function (x) { if (x[1]) x[0].readOnly = false; else x[0].disabled = false; });
      locked = [];
      if (!keep && window.resultsTable && window.resultsTable.lock && page === "results") try { window.resultsTable.lock(false); } catch (e) {}
    }
    function lockDraft() {
      document.querySelectorAll(FIELDS + ", " + EDIT).forEach(function (el) {
        if (el.closest(".rv-box, .rv-final, .rv-pin, #rp-bar")) return;
        var ro = /^(text|date|number|search|url|email|tel)$/.test(el.type) || el.tagName === "TEXTAREA";
        if (ro ? el.readOnly : el.disabled) return;
        if (ro) el.readOnly = true; else el.disabled = true;
        locked.push([el, ro]);
      });
      if (window.resultsTable && window.resultsTable.lock && page === "results") try { window.resultsTable.lock(true); } catch (e) {}
    }
    function place(el) {
      var at = tipEl(); if (!at) return;
      // 탭이 왼쪽 옆 칸(aside)에 있으면 좁아서 안 보여요 → 오른쪽 내용 맨 위에 둬요.
      var side = at.closest("aside"), content = side && side.parentNode.querySelector(".content");
      if (content) { var first = content.firstElementChild; if (first !== el && !(first && first.matches(".rv-lock, .rv-final") && first.nextElementSibling === el)) { var keep = content.querySelector(".rv-lock, .rv-final"); content.insertBefore(el, keep && keep !== el ? keep.nextSibling : content.firstChild); } return; }
      var host = at.closest("[" + TAB + "]") ? at.parentNode : at; // 안내 글이 없으면 탭 줄 바로 아래
      if (el.previousElementSibling !== host) host.insertAdjacentElement("afterend", el);
    }
    function flow() {
      if (into || !document.querySelector("[" + TAB + "]")) return;
      var v = curVer(), done = R.draftDone(sub);
      unlock(done && v === "draft");
      // 최종안 탭에서는 단추 글도 최종안에 맞춰요 (통과 전이면 누를 때 까닭을 알려 줘요)
      if (v === "final" && !done) $("rv-send").textContent = "최종안 제출하기 (초안 통과 뒤에)";
      else if (v === "final" && sub && sub.status === "approved" && R.stageOf(sub) === "final") $("rv-send").textContent = "최종안 다시 제출하기";
      // 1) 초안이 통과됐으면: 초안 탭은 잠그고 안내
      if (!bar) { bar = document.createElement("div"); bar.className = "rv-lock no-print"; }
      if (done && v === "draft") {
        lockDraft();
        var bh = "🔒 초안은 선생님이 통과시켜서 더 고칠 수 없어요. 이제 최종안을 써요. " +
          '<button type="button" class="btn small" data-rvgo="final">최종안 쓰러 가기 →</button>';
        if (bar.innerHTML !== bh) bar.innerHTML = bh;
        place(bar); bar.hidden = false;
      } else bar.hidden = true;
      // 2) 최종안 탭: 맨 위에 선생님 피드백 + 초안 불러오기
      if (!card) { card = document.createElement("section"); card.className = "rv-final no-print"; card.id = "rv-final-card"; }
      var orig = document.getElementById(COPY);
      if (orig) orig.classList.add("rv-hide-copy"); // 원래 작은 단추 대신 아래 큰 단추를 써요
      if (v !== "final") { card.hidden = true; return; }
      var fb = done ? R.draftFeedback(sub) : null, fields = R.notes(fb), notes = [];
      var secs = R.sections(page, {}), byKey = {}; secs.forEach(function (x) { byKey[x.fkey] = x; });
      Object.keys(fields).forEach(function (k) { var n = String(fields[k] || "").trim(); if (n && byKey[k]) notes.push([byKey[k], n]); });
      notes.sort(function (a, b) { return secs.indexOf(a[0]) - secs.indexOf(b[0]); });
      var h = "";
      if (done) {
        h += '<h3>✏️ 최종안 쓰기</h3>';
        h += '<p class="rv-guide">' + (fb && (String(fb.overall || "").trim() || notes.length) ? "위에 붙어 있는 선생님 피드백을 보며 최종안을 고쳐 써요." : "선생님이 따로 남긴 말은 없어요. 초안을 다시 읽고 더 좋게 고쳐 봐요.") + " 처음이면 아래 단추로 초안을 불러와서 고쳐 쓰면 돼요.</p>";
        h += '<p class="rv-guide">📮 다 쓰면 맨 위의 노란 <b>최종안 제출하기</b> 단추를 눌러요.</p>';
      } else {
        h += '<h3>최종안 쓰기</h3><ol class="rv-steps">' +
          '<li class="' + (sub ? "ok" : "now") + '">' + (sub ? "✅ 초안 제출했어요" : "👉 <b>초안</b> 탭에서 초안을 다 쓰고 <b>초안 제출하기</b>를 눌러요") + "</li>" +
          '<li class="' + (sub ? "now" : "") + '">' + (sub ? "⏳ 선생님이 초안을 읽고 통과시키기를 기다려요" : "선생님이 초안을 읽고 통과시켜요") + "</li>" +
          "<li>선생님이 통과시키면 여기에 피드백이 뜨고, <b>최종안 제출하기</b> 단추를 누를 수 있어요</li></ol>" +
          '<p class="rv-guide">기다리는 동안 최종안을 미리 써 둬도 돼요.' + (sub ? "" : ' <button type="button" class="btn small" data-rvgo="draft">초안 쓰러 가기 →</button>') + "</p>";
      }
      h += '<button type="button" class="btn rv-copy-big" data-rvcopy>📥 초안 내용 불러오기 <small>초안에서 시작해 고쳐 쓰기</small></button>';
      if (card.dataset.h !== h) { card.innerHTML = h; card.dataset.h = h; }
      place(card); card.hidden = false;
      if (bar.parentNode && !bar.hidden) place(bar);
    }
    document.addEventListener("click", function (e) {
      var g = e.target.closest("[data-rvgo]");
      if (g) { var tab = document.querySelector("[" + TAB + '="' + g.dataset.rvgo + '"]'); if (tab) tab.click(); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
      if (e.target.closest("[data-rvcopy]")) { var o = document.getElementById(COPY); if (o) o.click(); else toast("초안 불러오기 단추를 찾지 못했어요"); return; }
      if (e.target.closest("[" + TAB + "]")) { clearTimeout(flowT); flowT = setTimeout(flow, 80); }
    });
    // 탭을 바꾸면 페이지가 칸을 새로 그려서(실험 과정 줄, 결과 표) 다시 잠가요
    if (!into) new MutationObserver(function (recs) {
      if (!recs.some(function (r) { return !(r.target.closest && r.target.closest(".rv-lock, .rv-final, .rv-box, .rv-pin")) && r.target !== (bar && bar.parentNode); })) return;
      if (R.draftDone(sub) && curVer() === "draft") { clearTimeout(flowT); flowT = setTimeout(flow, 150); }
    })
      .observe(document.querySelector("main") || document.body, { childList: true, subtree: true });

    // 새 보안 규칙(stage)을 게시하기 전이면 stage 없이 한 번 더 보내요 (예전 방식으로라도 제출되게)
    function oldRules(x, again) { if (/permission/i.test(x.code || x.message || "")) return again(); throw x; }
    // ---------- 제출 ----------
    $("rv-send").addEventListener("click", function () {
      if (!F) { toast("로그인하면 제출할 수 있어요"); return; }
      // 지금 보이는 칸을 이 기기에 먼저 저장해요 (탐구 설계는 칸을 바꿀 때마다 저장돼요)
      var data = R.collect(page);
      if (!into && !R.draftDone(sub) && curVer() === "final") {
        toast(sub ? "최종안은 선생님이 초안을 통과시킨 뒤에 제출할 수 있어요. 조금만 기다려요 ⏳" : "먼저 '초안' 탭에서 초안을 제출해요. 선생님이 통과시키면 최종안을 제출해요");
        return;
      }
      var stage = R.draftDone(sub) && !into ? "final" : "draft";
      var has = function (v) { return R.sections(page, data).some(function (x) { return x.ver === v && String(x.html).replace(/<[^>]*>/g, "").trim(); }); };
      if (stage === "final" && !has("final")) { toast("최종안에 쓴 내용이 없어요. '최종안' 탭에서 초안 불러오기를 누르고 고쳐 써요"); return; }
      if (!R.hasContent(page, data)) { toast("아직 적은 내용이 없어요"); return; }
      var json = JSON.stringify(data);
      if (sub && R.same(page, sub.json, json)) { toast("지난번 제출한 내용과 똑같아요. 고친 다음 다시 제출해 주세요"); return; }
      if (json.length > 150000) { toast("내용이 너무 길어서 제출할 수 없어요. 선생님께 말해 주세요"); return; }
      var what = page === "design" || data.ver === "final" ? "초안과 최종안을 모두" : "지금 내용을";
      var ask = into ? (sub ? "고친 내용으로 다시 제출할까요?" : "선생님께 제출할까요?") + "\n" + what + " 보내요."
        : stage === "final" ? (R.stageOf(sub) === "final" ? "고친 최종안을 다시 제출할까요?" : "최종안을 선생님께 제출할까요?")
        : sub ? "고친 초안을 다시 제출할까요?" : "초안을 선생님께 제출할까요?\n선생님이 통과시키면 초안은 더 고칠 수 없고, 최종안을 써요.";
      if (!confirm("No." + shown() + " 보고서예요. " + ask)) return;
      var photo = page === "results" ? String(store.get("photo", "") || "") : "";
      if (photo.length > 900000) { toast("사진이 너무 커요. 사진을 빼거나 다른 사진으로 바꿔 주세요"); return; }
      var btn = $("rv-send"); btn.disabled = true;
      var first = !sub, job;
      // 사진은 크기가 커서 submissionPhotos/{같은 id} 문서에 따로 보내요. 사진을 먼저 보내야 선생님이 글과 사진을 같이 봐요.
      var pref = F.fs.doc(F.db, "submissionPhotos", ref.id);
      var hadPhoto = sub && /"photo":"p/.test(sub.json || "");
      var sendPhoto = page !== "results" ? Promise.resolve()
        : photo ? F.fs.setDoc(pref, { uid: F.user.uid, photo: photo, at: F.fs.serverTimestamp() })
        : hadPhoto ? F.fs.deleteDoc(pref) : Promise.resolve();
      var photoFailed = false;
      // 사진만 못 보내도(예: 새 보안 규칙 게시 전) 글은 제출되게 해요
      sendPhoto = sendPhoto.catch(function (x) { console.warn("사진 보내기 실패", x); photoFailed = !!photo; });
      if (first) {
        // 학번·이름·학년도는 내 users 문서와 똑같이 적어야 해요 (보안 규칙이 확인해요)
        job = sendPhoto.then(function () { return F.fs.getDoc(F.fs.doc(F.db, "users", F.user.uid)); }).then(function (u) {
          var p = u.exists() ? u.data() : (F.profile || {});
          var o = { uid: F.user.uid, sid: String(p.sid || ""), name: String(p.name || ""), year: p.year || 0, page: page,
            json: json, count: 1, status: "submitted", stage: "draft", submittedAt: F.fs.serverTimestamp() };
          return F.fs.setDoc(ref, o).catch(function (x) { return oldRules(x, function () { delete o.stage; return F.fs.setDoc(ref, o); }); });
        });
      } else {
        job = sendPhoto.then(function () {
          var o = { json: json, prevJson: sub.json, count: (sub.count || 1) + 1, status: "resubmitted", stage: stage, submittedAt: F.fs.serverTimestamp() };
          return F.fs.updateDoc(ref, o).catch(function (x) { return oldRules(x, function () { delete o.stage; return F.fs.updateDoc(ref, o); }); });
        });
      }
      job.then(function () {
        toast(photoFailed ? "글은 제출했지만 사진은 못 보냈어요. 선생님께 알려 주세요" : stage === "final" ? "최종안을 제출했어요! 🐥" : !first ? "초안을 다시 제출했어요! 🐥" : "초안을 선생님께 제출했어요! 📮");
        // 임시저장도 같이 해 두면 다른 기기에서도 똑같이 이어 써요
        var save = document.querySelector("[data-save]") || document.getElementById("r-save");
        if (save) setTimeout(function () { save.click(); }, 1900);
      }, function (x) {
        console.warn("제출 실패", x);
        toast(/permission/i.test(x.code || x.message || "") ? "제출하지 못했어요. 선생님께 알려 주세요 (권한)" : "제출하지 못했어요. 인터넷 연결을 확인해 주세요");
      }).then(function () { btn.disabled = false; });
    });
    document.addEventListener("topic:fill", function () { if ($("rv-no")) $("rv-no").textContent = "No." + shown(); }); // 번호가 바뀌었을 때
    draw();
  }
})();
