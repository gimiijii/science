// 📮 학생 화면: "선생님께 제출" 상자 (제출과 피드백 쓰레드 담당)
// 페이지에서 이렇게 한 줄만 넣어요:  <script src="../review/submit.js?v=1" data-page="design"></script>
// 학생은 계속 자기 작업본(이 기기·내 계정 임시저장)을 가지고 있고, 제출하면 그 순간 내용이 제출본으로 복사돼요.
(function () {
  var me = document.currentScript;
  var page = me && me.dataset.page;
  if (!page) return;
  // 탐구 고급(pro/)처럼 한 화면에 설계와 결과가 같이 있으면 data-into="#자리"를 적어요. 그 자리에 작은 상자로 들어가요.
  var into = me.dataset.into;
  if (window.GROUP_CODE) return; // 조 모드에서는 조 글이 내 이름으로 제출되지 않게 상자를 띄우지 않아요
  if (document.documentElement.classList.contains("rp-empty")) return; // 보고서를 모두 지웠으면 제출할 것이 없어요 (assets/reports.js)
  var base = new URL("./", me.src).href;
  var css = document.createElement("link");
  css.rel = "stylesheet"; css.href = base + "review.css?v=8";
  document.head.appendChild(css);
  var lib = document.createElement("script");
  lib.src = base + "common-review.js?v=9";
  lib.onload = start;
  document.head.appendChild(lib);

  function start() {
    var R = window.scienceReview, NO = window.REPORT_NO || 1; // 저장 자리. 화면에는 shown()을 보여 줘요
    function shown() { return window.scienceTopics ? window.scienceTopics.label() : NO; }
    var box = document.createElement("section");
    box.className = "box rv-box no-print";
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

    var F = null, sub = null, ref = null;
    R.ready().then(function (x) {
      F = x;
      if (x.admin) $("rv-teacher").hidden = false;
      ref = x.fs.doc(x.db, "submissions", R.docId(x.user.uid, page, NO));
      x.fs.onSnapshot(ref, function (s) { sub = s.exists() ? s.data() : null; draw(); },
        function (e) { console.warn("제출 상태 불러오기 실패", e); sub = null; draw("제출 상태를 불러오지 못했어요. 새로고침해 보세요."); });
    }).catch(function (e) { console.warn(e); $("rv-badge").textContent = "로그인하면 제출할 수 있어요"; });

    function changedSinceSubmit() {
      if (!sub || !sub.json) return false;
      return !R.same(page, JSON.stringify(R.collect(page)), sub.json);
    }
    function draw(err) {
      var st = sub ? sub.status : "none", S = R.STATUS[st] || R.STATUS.none;
      var badge = $("rv-badge");
      var fresh = (st === "feedback" || st === "approved") && !sub.seen;
      badge.className = "rv-badge " + S[0] + (fresh ? " rv-new" : "");
      badge.textContent = fresh ? (st === "approved" ? "통과했어요!" : "선생님이 되돌려 보냈어요!") : S[1];
      $("rv-send").disabled = !F;
      $("rv-send").textContent = sub ? "고친 내용 다시 제출하기" : "선생님께 제출하기";
      $("rv-when").textContent = sub ? "마지막 제출: " + R.when(sub.submittedAt) + (sub.count > 1 ? " (" + sub.count + "번째)" : "") : "";
      var msg = err || (
        !sub ? "다 쓰면 선생님께 제출해요. 제출한 뒤에도 내 글은 그대로 있어서 계속 고칠 수 있어요." :
        st === "feedback" ? "↩️ 선생님이 고쳐 오라고 되돌려 보냈어요. 피드백을 읽고 글을 고친 다음, 아래 버튼으로 다시 제출해 주세요." :
        st === "approved" ? "✅ 선생님이 통과시켰어요! 더 고치고 싶으면 고친 다음 다시 제출해도 돼요." :
        "선생님이 읽고 피드백을 보내 주실 거예요. 그동안에도 계속 고칠 수 있어요.");
      if (into && !err) msg = ""; // 탐구 고급에서는 안내 글을 빼요
      if (sub && !err && changedSinceSubmit()) msg += " ✏️ 제출한 뒤에 고친 내용이 있어요.";
      $("rv-msg").textContent = msg;
      drawFeedback();
    }

    // ---------- 피드백 보여 주기 ----------
    var fbList = [], flagged = [];
    function clearFlags() { flagged.forEach(function (el) { el.classList.remove("rv-flag"); el.removeAttribute("title"); }); flagged = []; }
    function drawFeedback() {
      var fb = sub && sub.feedback, box = $("rv-fb");
      clearFlags();
      fbList = [];
      var ok = sub && sub.status === "approved";
      var fields = R.notes(fb);
      if (!ok && (!fb || (!String(fb.overall || "").trim() && !Object.keys(fields).length))) { box.hidden = true; return; }
      fb = fb || {};
      var secs = R.sections(page, {});
      var byKey = {}; secs.forEach(function (s) { byKey[s.fkey] = s; });
      Object.keys(fields).forEach(function (k) {
        var note = String(fields[k] || "").trim();
        if (note && byKey[k]) fbList.push({ s: byKey[k], note: note });
      });
      fbList.sort(function (a, b) { return secs.indexOf(a.s) - secs.indexOf(b.s); });
      var h = '<h3>' + (ok ? "통과했어요!" : sub.status === "feedback" ? "↩️ 고쳐 오도록 되돌아왔어요" : "선생님 피드백") + ' <small>' + esc(R.when(sub.feedbackAt)) + "</small></h3>";
      if (String(fb.overall || "").trim()) h += '<p class="rv-overall">' + esc(fb.overall).replace(/\n/g, "<br>") + "</p>";
      if (fbList.length) {
        h += '<ul class="rv-notes">' + fbList.map(function (f, i) {
          return '<li><b>' + esc(f.s.label) + (f.s.part ? " <small>(" + f.s.part + ")</small>" : "") + "</b>" +
            '<span>' + esc(f.note).replace(/\n/g, "<br>") + '</span><button type="button" class="btn ghost small" data-go="' + i + '">이 칸 보기</button></li>';
        }).join("") + "</ul>";
      }
      if ((sub.status === "feedback" || sub.status === "approved") && !sub.seen) h += '<button type="button" class="btn small" data-rv="rv-seen">✅ ' + (ok ? "확인했어요" : "피드백 읽었어요") + '</button>';
      box.innerHTML = h; box.hidden = false;
      flagFields();
    }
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
    $("rv-fb").addEventListener("click", function (e) {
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

    // ---------- 제출 ----------
    $("rv-send").addEventListener("click", function () {
      if (!F) { toast("로그인하면 제출할 수 있어요"); return; }
      // 지금 보이는 칸을 이 기기에 먼저 저장해요 (탐구 설계는 칸을 바꿀 때마다 저장돼요)
      var data = R.collect(page);
      if (!R.hasContent(page, data)) { toast("아직 적은 내용이 없어요"); return; }
      var json = JSON.stringify(data);
      if (sub && R.same(page, sub.json, json)) { toast("지난번 제출한 내용과 똑같아요. 고친 다음 다시 제출해 주세요"); return; }
      if (json.length > 150000) { toast("내용이 너무 길어서 제출할 수 없어요. 선생님께 말해 주세요"); return; }
      var what = page === "design" || data.ver === "final" ? "초안과 최종안을 모두" : "지금 내용을";
      if (!confirm("No." + shown() + " 보고서예요. " + (sub ? "고친 내용으로 다시 제출할까요?" : "선생님께 제출할까요?") + "\n" + what + " 보내요. 제출한 뒤에도 내 글은 그대로 있어서 계속 고칠 수 있어요.")) return;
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
          return F.fs.setDoc(ref, { uid: F.user.uid, sid: String(p.sid || ""), name: String(p.name || ""), year: p.year || 0, page: page,
            json: json, count: 1, status: "submitted", submittedAt: F.fs.serverTimestamp() });
        });
      } else {
        job = sendPhoto.then(function () {
          return F.fs.updateDoc(ref, { json: json, prevJson: sub.json, count: (sub.count || 1) + 1, status: "resubmitted",
            submittedAt: F.fs.serverTimestamp() });
        });
      }
      job.then(function () {
        toast(photoFailed ? "글은 제출했지만 사진은 못 보냈어요. 선생님께 알려 주세요" : !first ? "다시 제출했어요! 🐥" : "선생님께 제출했어요! 📮");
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
