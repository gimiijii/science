// 🔑 학생 비밀번호 초기화 (선생님 화면)
// 무료(Spark) Firebase는 다른 사람 비밀번호를 바꿀 수 없어서, 이렇게 해요.
//  1) 선생님 화면에서 같은 학번의 새 계정 "학년도-학번.6글자@science-class.local"을 임시 비밀번호로 만들어요.
//  2) 예전 계정의 임시저장(users/{uid}/saves, saves/{uid}/pages), 제출·피드백(submissions)을 새 계정으로 옮겨요.
//     조별 탐구(groups)의 조원 uid도 바꿔요. 불편함 기록소 글은 학번·학년도로 묶여 있어서 그대로 이어져요.
//  3) resets/{학년도-학번} = { suffix, uid(새 계정), temp:true } 를 적으면, 로그인 화면이 새 계정으로 들어가게 해요.
//     예전 계정은 더 이상 못 들어오고, 예전 users 문서는 지워요(예전 임시저장은 백업으로 남아요).
(function () {
  var R = window.scienceReview, A = window.siteAuth;
  var $ = function (id) { return document.getElementById(id); };
  var F = null, found = null;

  R.ready().then(function (x) {
    if (!x.admin) return;
    F = x;
    $("rs-box").hidden = false;
    var now = new Date(), cur = now.getFullYear() - (now.getMonth() < 2 ? 1 : 0), h = "";
    for (var y = 2026; y <= Math.max(2030, cur + 1); y++) h += '<option value="' + y + '"' + (y === cur ? " selected" : "") + ">" + y + "학년도</option>";
    $("rs-year").innerHTML = h;
  });

  function msg(t, bad) { var m = $("rs-msg"); m.textContent = t || ""; m.className = "rs-msg" + (bad ? " bad" : ""); }
  function keyOf(d) { return d.year ? d.year + "-" + d.sid : d.sid; }
  function resetDoc(key) {
    return F.fs.getDoc(F.fs.doc(F.db, "resets", key)).then(function (s) { return s.exists() ? s.data() : null; }, function () { return null; });
  }

  // ---------- 이름이나 학번으로 찾기 ----------
  // 이름은 모든 학년도에서 찾아요. 여러 명이면 학년도·학번을 보고 고르게 해요.
  var seq = 0;
  function users(q) { return F.fs.getDocs(q).then(function (snap) { return snap.docs.map(function (d) { var o = d.data(); o.uid = d.id; return o; }); }); }
  $("rs-find").addEventListener("submit", function (e) {
    e.preventDefault();
    var word = $("rs-sid").value.replace(/\s/g, ""), year = +$("rs-year").value, col = F.fs.collection(F.db, "users"), my = ++seq;
    found = null; $("rs-found").hidden = true; $("rs-pick").hidden = true; msg("");
    if (!word) return msg("이름이나 학번을 적어 주세요.", true);
    var isSid = /^[0-9]+$/.test(word);
    msg("찾는 중이에요…");
    (isSid ? users(F.fs.query(col, F.fs.where("sid", "==", word))) : users(col).then(function (all) {
      // 숫자 학번인 학생만. 이름이 똑같은 학생이 없으면 그 글자가 들어간 이름을 보여 줘요.
      all = all.filter(function (d) { return /^[0-9]+$/.test(d.sid || ""); });
      function nm(d) { return String(d.name || "").replace(/\s/g, ""); }
      var same = all.filter(function (d) { return nm(d) === word; });
      return same.length ? same : all.filter(function (d) { return nm(d).indexOf(word) >= 0; });
    })).then(function (list) {
      if (my !== seq) return;
      msg("");
      if (isSid) {
        var here = list.filter(function (d) { return !d.year || d.year === year; });
        if (here.length) return choose(here, my);
      }
      if (!list.length) return msg((isSid ? "학번 " : "이름 ") + word + " 학생을 찾지 못했어요. 아직 가입하지 않았다면 초기화 없이 새로 가입하면 돼요.", true);
      if (!isSid && list.length === 1) return choose(list, my);
      drawPick(list, isSid ? year + "학년도에는 없고 다른 학년도에 있어요. 맞는 학생을 눌러 주세요." : list.length + "명을 찾았어요. 맞는 학생을 눌러 주세요.");
    }).catch(function (x) { if (my !== seq) return; console.warn(x); msg("찾지 못했어요 (" + (x.code || x.message) + ")", true); });
  });

  function label(d) { return (d.year ? d.year + "학년도 · " : "") + d.sid + " " + d.name; }
  function drawPick(list, text) {
    list.sort(function (a, b) { return (b.year || 0) - (a.year || 0) || String(a.sid).localeCompare(String(b.sid), "ko", { numeric: true }); });
    $("rs-pick-text").textContent = text;
    var box = $("rs-pick-list"); box.textContent = "";
    list.forEach(function (d) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "btn ghost small"; b.textContent = label(d);
      b.addEventListener("click", function () {
        $("rs-pick").hidden = true;
        choose([d], ++seq).catch(function (x) { console.warn(x); msg("찾지 못했어요 (" + (x.code || x.message) + ")", true); });
      });
      box.appendChild(b);
    });
    $("rs-pick").hidden = false;
  }

  // 고른 학생 보여 주기. 같은 학번의 옛 계정(학년도 없음)이 같이 있으면 지금 쓰는 계정을 골라요.
  function choose(list, my) {
    list.sort(function (a, b) { return (b.year || 0) - (a.year || 0); });
    var d = list[0];
    return resetDoc(keyOf(d)).then(function (r) {
      if (my !== seq) return;
      if (r && list.some(function (x) { return x.uid === r.uid; })) d = list.filter(function (x) { return x.uid === r.uid; })[0];
      found = d;
      $("rs-who").textContent = label(d) + (r ? " (전에 초기화한 적 있어요)" : "");
      // 학년도 바꾸기: 지금 학년도가 아닌 것만 보여 줘요
      $("rs-move").hidden = !d.year;
      $("rs-to").innerHTML = Array.prototype.map.call($("rs-year").options, function (o) { return +o.value; })
        .filter(function (y) { return y !== d.year; })
        .map(function (y) { return '<option value="' + y + '">' + y + "학년도</option>"; }).join("");
      // 임시 비밀번호는 학생 자기 학번. 바꿔 적어도 돼요.
      $("rs-pw").value = d.sid;
      $("rs-found").hidden = false; $("rs-pw").focus();
    });
  }

  // ---------- 초기화 ----------
  $("rs-go").addEventListener("click", function () { run(0); });
  $("rs-year-go").addEventListener("click", function () {
    if (!found) return;
    var d = found, to = +$("rs-to").value, btn = $("rs-year-go");
    btn.disabled = true; msg("옮길 수 있는지 보는 중이에요…");
    // 그 학년도에 같은 학번이 이미 있으면 덮어쓰지 않게 멈춰요
    Promise.all([
      F.fs.getDocs(F.fs.query(F.fs.collection(F.db, "users"), F.fs.where("sid", "==", d.sid), F.fs.where("year", "==", to))),
      F.fs.getDoc(F.fs.doc(F.db, "resets", to + "-" + d.sid))
    ]).then(function (r) {
      msg("");
      if (!r[0].empty || r[1].exists()) return msg(to + "학년도 " + d.sid + " 학생이 이미 있어서 옮기지 않았어요.", true);
      run(to);
    }).catch(function (x) { console.warn(x); msg("확인하지 못했어요. 다시 눌러 주세요. (" + (x.code || x.message) + ")", true); })
      .then(function () { btn.disabled = false; });
  });

  // to = 0이면 비밀번호 초기화, 학년도(예: 2026)이면 그 학년도의 새 계정으로 옮기기.
  // 옮길 때는 예전 users 문서를 남겨 둬요(잘 옮겨졌는지 본 뒤 선생님이 정리).
  function run(to) {
    if (!found) return;
    var pw = $("rs-pw").value.trim();
    if (pw.length < 4) return msg("임시 비밀번호는 4자 이상 적어 주세요.", true);
    var d = found;
    if (!confirm(to ? d.sid + " " + d.name + " 학생을 " + d.year + "학년도에서 " + to + "학년도로 옮길까요?\n임시 비밀번호는 \"" + pw + "\"예요. 계정에 저장한 글과 제출·피드백도 같이 옮겨요."
      : d.sid + " " + d.name + " 학생의 비밀번호를 \"" + pw + "\"(으)로 초기화할까요?\n저장한 글과 제출·피드백은 그대로 이어져요.")) return;
    var btn = $("rs-go"), what = to ? "옮기" : "초기화하"; btn.disabled = $("rs-year-go").disabled = true; msg(what + "는 중이에요… 창을 닫지 말아 주세요.");
    var key = to ? to + "-" + d.sid : keyOf(d), suffix = rand6(), oldUid = d.uid, newUid, fs = F.fs, db = F.db;
    function moved(o) { if (to) o.year = to; return o; }
    var profile = to ? { sid: d.sid, name: d.name, year: to } : d.year ? { sid: d.sid, name: d.name, year: d.year } : { sid: d.sid, name: d.name };

    // 1) 새 계정 만들기: 선생님 로그인이 풀리지 않게 따로 띄운 Firebase 앱에서 만들어요.
    Promise.all([import(A.sdkBase + "firebase-app.js"), import(A.sdkBase + "firebase-auth.js")]).then(function (m) {
      var app2 = m[0].initializeApp(A.config, "reset-" + Date.now());
      var auth2 = m[1].initializeAuth(app2, { persistence: m[1].inMemoryPersistence });
      return m[1].createUserWithEmailAndPassword(auth2, key + "." + suffix + A.domain, A.tempPw(pw)).then(function (c) {
        newUid = c.user.uid;
        return m[1].updateProfile(c.user, { displayName: d.name }).catch(function () {});
      }).then(function () { return m[1].signOut(auth2); }).then(function () { return m[0].deleteApp(app2); });
    })
    // 2) 저장한 것 옮기기
    .then(function () {
      return fs.getDocs(fs.collection(db, "users", oldUid, "saves")).then(function (snap) {
        return Promise.all(snap.docs.map(function (s) { return fs.setDoc(fs.doc(db, "users", newUid, "saves", s.id), moved(s.data())); }));
      });
    }).then(function () {
      return Promise.all(["design", "results"].map(function (pg) {
        return fs.getDoc(fs.doc(db, "saves", oldUid, "pages", pg)).then(function (s) {
          if (s.exists()) return fs.setDoc(fs.doc(db, "saves", newUid, "pages", pg), s.data());
        });
      }));
    }).then(function () {
      // 보고서를 번호별로 여러 개 냈을 수 있어서 이 학생의 제출을 모두 찾아 옮겨요 (id = uid_페이지 또는 uid_페이지_번호)
      return fs.getDocs(fs.query(fs.collection(db, "submissions"), fs.where("uid", "==", oldUid))).then(function (snap) {
        return Promise.all(snap.docs.map(function (s) {
          var o = moved(s.data()); o.uid = newUid;
          return fs.setDoc(fs.doc(db, "submissions", newUid + s.id.slice(oldUid.length)), o).then(function () { return fs.deleteDoc(s.ref); });
        }));
      });
    }).then(function () {
      // 결과 정리와 함께 낸 사진(submissionPhotos)도 같은 id 규칙으로 옮겨요
      return fs.getDocs(fs.query(fs.collection(db, "submissionPhotos"), fs.where("uid", "==", oldUid))).then(function (snap) {
        return Promise.all(snap.docs.map(function (s) {
          var o = s.data(); o.uid = newUid;
          return fs.setDoc(fs.doc(db, "submissionPhotos", newUid + s.id.slice(oldUid.length)), o).then(function () { return fs.deleteDoc(s.ref); });
        }));
      }).catch(function (x) {
        // 새 보안 규칙(submissionPhotos)을 게시하기 전이면 사진만 못 옮기고 나머지 초기화는 계속해요
        if (/permission/i.test(x.code || x.message || "")) { console.warn("사진은 옮기지 못했어요 (보안 규칙 게시 전)", x); return; }
        throw x;
      });
    })
    // 내가 그리는 미래: 게시판에 낸 글(futures)과 통과(futurePass)도 문서 id(uid)만 바꿔 옮겨요.
    .then(function () {
      return Promise.all(["futures", "futurePass"].map(function (c) {
        return fs.getDoc(fs.doc(db, c, oldUid)).then(function (s) {
          if (!s.exists()) return;
          return fs.setDoc(fs.doc(db, c, newUid), c === "futures" ? moved(s.data()) : s.data()).then(function () { return fs.deleteDoc(s.ref); });
        });
      })).catch(function (x) {
        if (/permission/i.test(x.code || x.message || "")) { console.warn("미래 글은 옮기지 못했어요 (보안 규칙 게시 전)", x); return; }
        throw x;
      });
    })
    // 조별 탐구: 조원 목록(uids, members, here)의 예전 uid를 새 uid로 바꿔요.
    .then(function () {
      return fs.getDocs(fs.query(fs.collection(db, "groups"), fs.where("uids", "array-contains", oldUid))).then(function (snap) {
        return Promise.all(snap.docs.map(function (s) {
          var g = s.data();
          var uids = (g.uids || []).map(function (u) { return u === oldUid ? newUid : u; });
          var members = Object.assign({}, g.members || {}), here = Object.assign({}, g.here || {});
          if (members[oldUid]) { members[newUid] = moved(Object.assign({}, members[oldUid])); delete members[oldUid]; }
          if (here[oldUid]) { here[newUid] = here[oldUid]; delete here[oldUid]; }
          return fs.updateDoc(s.ref, { uids: uids, members: members, here: here });
        }));
      });
    })
    // 3) 새 계정 프로필, 초기화 표시(이때부터 새 계정으로 들어가요), 예전 프로필 지우기
    .then(function () { return fs.setDoc(fs.doc(db, "users", newUid), profile); })
    .then(function () { return fs.setDoc(fs.doc(db, "resets", key), { suffix: suffix, uid: newUid, temp: true, at: fs.serverTimestamp() }); })
    .then(function () { if (!to) return fs.deleteDoc(fs.doc(db, "users", oldUid)).catch(function (x) { console.warn("예전 프로필 삭제 실패", x); }); })
    // 불편함 기록소 글의 학년도는 보안 규칙 때문에 여기서 못 바꿔서, 고칠 글을 알려 줘요.
    .then(function () {
      if (!to) return [];
      return fs.getDocs(fs.query(fs.collection(db, "discomforts"), fs.where("sid", "==", d.sid))).then(function (snap) {
        return snap.docs.filter(function (s) { return s.data().year === d.year; });
      }, function () { return []; });
    })
    .then(function (posts) {
      if (to) msg("✅ " + to + "학년도로 옮겼어요! " + d.sid + " " + d.name + " 학생은 로그아웃한 뒤 " + to + "학년도와 임시 비밀번호 \"" + pw + "\"로 들어오면 새 비밀번호를 정하게 돼요." +
        (posts.length ? " 불편함 기록소 글 " + posts.length + "개는 아직 " + d.year + "학년도예요. Firebase에서 글의 year를 " + to + "(으)로 고쳐 주세요." : ""));
      else msg("✅ 초기화했어요! " + d.sid + " " + d.name + " 학생은 학번과 임시 비밀번호 \"" + pw + "\"로 들어오면 바로 새 비밀번호를 정하게 돼요.");
      $("rs-found").hidden = true; $("rs-sid").value = ""; found = null;
      toast(to ? to + "학년도로 옮겼어요 📅" : "비밀번호를 초기화했어요 🔑");
    }, function (x) {
      console.warn(x);
      var c = x.code || x.message || "";
      msg(/permission/i.test(c) ? what + "지 못했어요: Firestore 보안 규칙을 새 버전으로 게시했는지 확인해 주세요. (" + c + ")"
        : what + "지 못했어요. 다시 눌러 주세요. (" + c + ")", true);
    }).then(function () { btn.disabled = $("rs-year-go").disabled = false; });
  }

  function rand6() {
    var a = "abcdefghijklmnopqrstuvwxyz0123456789", b = new Uint8Array(6), s = "";
    crypto.getRandomValues(b);
    for (var i = 0; i < 6; i++) s += a[b[i] % 36];
    return s;
  }
})();
