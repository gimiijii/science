// 🗂️ 선생님 화면: 탐구 주제와 번호 적기. Firestore settings/topics { list: [{ no, title, old, share }], at }
// 아이들 화면은 assets/topics.js와 assets/reports.js가, 드라이브의 주제별 폴더는 선생님 앱스크립트가 이 목록을 써요.
(function () {
  var R = window.scienceReview, MAX = window.REPORT_MAX, LONG = 60;
  var $ = function (id) { return document.getElementById(id); };
  var F = null, ref = null, saved = [];
  var direct = location.hash === "#tp-box"; // 탐구 설계의 "같이 쓸 내용"에서 왔을 때 (teacher.js가 주소를 바꾸기 전에 봐요)
  function msg(t, bad) { $("tp-msg").textContent = t || ""; $("tp-msg").className = "rs-msg" + (bad ? " bad" : ""); }
  function failed(e, what) {
    console.warn(e);
    msg(/permission/i.test(e.code || e.message || "") ? "아직 " + what + " 수 없어요. 새 보안 규칙을 Firebase에 게시해 주세요." : what + " 수 없었어요. 인터넷 연결을 확인하고 새로고침해 주세요.", true);
  }
  function row(no, title) {
    var d = document.createElement("div");
    d.className = "tp-row";
    d.innerHTML = '<label>No. <input type="number" min="1" max="' + MAX + '" value="' + esc(no) + '"></label>' +
      '<input type="text" maxlength="' + LONG + '" aria-label="탐구 주제" placeholder="예) 빛과 광합성" value="' + esc(title || "") + '">' +
      '<button class="btn ghost small" type="button">빼기</button>';
    $("tp-list").appendChild(d);
    return d;
  }
  function read() {
    return [].map.call($("tp-list").children, function (d) {
      var i = d.querySelectorAll("input");
      return { no: +i[0].value, title: i[1].value.replace(/\s+/g, " ").trim() };
    }).filter(function (t) { return t.title; }); // 주제를 안 적은 줄은 빼요
  }
  function draw() {
    $("tp-list").innerHTML = "";
    saved.forEach(function (t) { row(t.no, t.title); });
    if (!saved.length) row(1);
  }

  R.ready().then(function (x) {
    if (!x.admin) return;
    F = x; ref = x.fs.doc(x.db, "settings", "topics");
    return x.fs.getDoc(ref).then(function (s) {
      saved = s.exists() ? s.data().list || [] : [];
      draw();
      $("tp-add").disabled = $("tp-save").disabled = false; // 불러온 뒤에만 열어요. 못 불러왔을 때 빈 목록으로 덮어쓰지 않게요
      if (direct) { $("tp-box").open = true; $("tp-box").scrollIntoView(); }
      msg(saved.length ? "지금 주제 " + saved.length + "개예요." : "아직 적은 주제가 없어요.");
    });
  }).catch(function (e) { failed(e, "불러올"); });

  $("tp-add").addEventListener("click", function () {
    var top = [].reduce.call($("tp-list").querySelectorAll("input[type=number]"), function (m, i) { return Math.max(m, +i.value || 0); }, 0);
    row(Math.min(top + 1, MAX)).querySelector("input[type=text]").focus();
  });
  $("tp-list").addEventListener("click", function (e) { if (e.target.closest("button")) e.target.closest(".tp-row").remove(); });

  $("tp-form").addEventListener("submit", function (e) {
    e.preventDefault();
    if (!F) return;
    var list = read().sort(function (a, b) { return a.no - b.no; }), renamed = [], bad = "";
    list.forEach(function (t, i) {
      if (!(t.no >= 1 && t.no <= MAX && t.no % 1 === 0)) bad = "번호는 1부터 " + MAX + "까지 적어 주세요: " + t.title;
      list.slice(0, i).forEach(function (o) {
        if (o.no === t.no) bad = "No." + t.no + "이 두 번 있어요.";
        if (o.title === t.title) bad = "같은 주제가 두 번 있어요: " + t.title;
      });
    });
    if (bad) { msg(bad, true); return; }
    // 이름을 고친 주제는 예전 이름을 기억해요. 이미 시작한 아이들 보고서도 같은 주제로 모이게요.
    list.forEach(function (t) {
      var was = saved.filter(function (o) { return o.no === t.no; })[0];
      if (!was) return;
      if (was.title !== t.title) renamed.push("No." + t.no + " " + was.title + " → " + t.title);
      var old = (was.old || []).concat(was.title !== t.title ? was.title : []).filter(function (x) { return !list.some(function (o) { return o.title === x; }); });
      if (old.length) t.old = old.slice(-5);
    });
    if (renamed.length && !confirm("주제 이름을 고칠까요?\n" + renamed.join("\n") + "\n\n이미 시작한 아이들의 보고서도 새 이름으로 모여요. 아예 다른 주제라면 취소하고 새 번호로 추가해 주세요.")) return;
    $("tp-save").disabled = true;
    // 아이들과 같이 쓸 내용(share, assets/share.js)은 새로 읽어서 그대로 이어 줘요
    F.fs.runTransaction(F.db, function (tx) {
      return tx.get(ref).then(function (s) {
        var now = s.exists() ? s.data().list || [] : [];
        list.forEach(function (t) {
          var was = now.filter(function (o) { return o.no === t.no; })[0];
          if (was && was.share) t.share = was.share; else delete t.share;
        });
        tx.set(ref, { list: list, at: F.fs.serverTimestamp() });
      });
    }).then(function () {
      saved = list; draw();
      msg("저장했어요. 지금 주제 " + list.length + "개예요. 아이들 화면은 새로고침하면 바뀌어요.");
      toast("주제를 저장했어요 🐥");
    }, function (x) { failed(x, "저장할"); }).then(function () { $("tp-save").disabled = false; });
  });
})();
