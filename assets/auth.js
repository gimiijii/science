// 💛 사이트 전체 로그인 (전체 디자인 쓰레드 담당)
// Firebase Authentication(무료 Spark 요금제)의 이메일/비밀번호 방식을 써요.
// 학번은 내부적으로 "학번@science-class.local" 이메일로 바꿔서 써요. 학생은 학번과 비밀번호만 알면 돼요.
// 다른 페이지에서는: window.siteAuth.ready.then(function (a) { a.app, a.user, a.profile.sid, a.profile.name, a.profile.year, a.sdk })
// 이메일: 숫자 학번은 "학년도-학번@science-class.local", 영어 아이디(선생님)는 "아이디@science-class.local".
(function () {
  var CONFIG = {
    apiKey: "AIzaSyAMXMKt9ocsKv5-L7kiUWZU_OrQulLSz0w",
    authDomain: "gimiijii-science.firebaseapp.com",
    projectId: "gimiijii-science",
    storageBucket: "gimiijii-science.firebasestorage.app",
    messagingSenderId: "676951362180",
    appId: "1:676951362180:web:213cb8220d622a29f690d1"
  };
  var SDK = "https://www.gstatic.com/firebasejs/13.4.0/";
  var DOMAIN = "@science-class.local";
  var A = window.siteAuth;
  A.config = CONFIG; A.sdkBase = SDK; A.domain = DOMAIN;
  // 🔑 비밀번호 초기화: 선생님이 초기화하면 새 계정 "기본아이디.6글자@…"가 생기고 resets/{기본아이디}에 적혀요.
  // 기본아이디 = "학년도-학번"(옛 계정은 "학번"). 로그인할 때 resets를 먼저 보고 새 계정으로 들어가요.
  var RESET_TAIL = /\.[a-z0-9]{6}$/;
  var retired = false;
  var auth, au, app;

  var box = document.createElement("div");
  box.className = "login-screen";
  box.innerHTML =
    '<div class="login-card" role="dialog" aria-modal="true" aria-labelledby="lg-title">' +
    '<div class="login-chick" aria-hidden="true">🐥</div>' +
    '<h2 id="lg-title">💛 이지쌤의 이지한 과학 💛</h2>' +
    '<p class="login-sub" id="lg-sub">학번과 비밀번호로 들어와요</p>' +
    '<div class="tabs" role="tablist"><button type="button" class="tab" role="tab" data-m="in" aria-selected="true">로그인</button><button type="button" class="tab" role="tab" data-m="up" aria-selected="false">처음이에요 (가입)</button></div>' +
    '<form id="lg-form" novalidate>' +
    '<label for="lg-year">학년도</label><select id="lg-year"></select>' +
    '<label for="lg-sid">학번</label><input type="text" id="lg-sid" inputmode="numeric" autocomplete="username" placeholder="예) 30105" required>' +
    '<div class="lg-up" hidden><label for="lg-name">이름</label><input type="text" id="lg-name" autocomplete="name" placeholder="예) 김노랑"></div>' +
    '<label for="lg-pw">비밀번호 <small class="lg-up" hidden>(6자 이상)</small></label><input type="password" id="lg-pw" autocomplete="current-password" required>' +
    '<div class="lg-up" hidden><label for="lg-pw2">비밀번호 한 번 더</label><input type="password" id="lg-pw2" autocomplete="new-password"></div>' +
    '<p class="login-err" id="lg-err" role="alert"></p>' +
    '<button class="btn" type="submit" id="lg-go">들어가기 🐥</button>' +
    '</form>' +
    '<p class="login-help">비밀번호를 잊어버렸다면 선생님께 말해 주세요.</p>' +
    '</div>';

  var mode = "in", busy = false;
  // 학년도: 3월에 새 학년이 시작돼요. 1~2월은 지난해 학년도로 골라 둬요.
  // 가입할 때는 이번 학년도만 고를 수 있어요. 로그인은 다른 학년도로 가입한 학생도 들어올 수 있게 모두 보여 줘요.
  function schoolYear(d) { return Math.max(2026, d.getFullYear() - (d.getMonth() < 2 ? 1 : 0)); }
  var curYear = schoolYear(new Date());
  function fillYears(keep) {
    var sel = box.querySelector("#lg-year"), html = "", pick = mode === "up" ? curYear : keep || curYear;
    for (var y = mode === "up" ? curYear : 2026; y <= (mode === "up" ? curYear : Math.max(2030, curYear + 1)); y++)
      html += '<option value="' + y + '"' + (y === pick ? " selected" : "") + ">" + y + "학년도</option>";
    sel.innerHTML = html;
  }
  fillYears();
  // 기기 날짜가 틀린 컴퓨터도 있어서, 사이트 서버가 알려 주는 날짜로 이번 학년도를 다시 맞춰요.
  var yearReady = fetch(location.pathname, { method: "HEAD", cache: "no-store" }).then(function (r) {
    var d = new Date(r.headers.get("date") || ""), was = curYear;
    if (isNaN(d) || schoolYear(d) === was) return;
    curYear = schoolYear(d);
    var v = +box.querySelector("#lg-year").value;
    fillYears(v === was ? 0 : v);
  }).catch(function () {});
  // 숫자 학번은 "학년도-학번", 선생님 같은 영어 아이디는 학년도 없이 써요.
  function emailOf(year, sid) { return (/^[0-9]+$/.test(sid) ? year + "-" + sid : sid).toLowerCase() + DOMAIN; }
  function $(id) { return document.getElementById(id); }
  function err(msg) { $("lg-err").textContent = msg || ""; }
  function setMode(m) {
    mode = m;
    box.querySelectorAll(".tab").forEach(function (t) { t.setAttribute("aria-selected", t.dataset.m === m); });
    box.querySelectorAll(".lg-up").forEach(function (e) { e.hidden = m !== "up"; });
    fillYears(+$("lg-year").value);
    $("lg-pw").autocomplete = m === "up" ? "new-password" : "current-password";
    $("lg-go").textContent = m === "up" ? "가입하고 들어가기 🐣" : "들어가기 🐥";
    $("lg-sub").textContent = m === "up" ? "학번, 이름, 비밀번호를 정해 주세요" : "학번과 비밀번호로 들어와요";
    err("");
  }
  var MSG = {
    "auth/invalid-credential": "학번이나 비밀번호가 맞지 않아요.",
    "auth/wrong-password": "비밀번호가 맞지 않아요.",
    "auth/user-not-found": "아직 가입하지 않은 학번이에요. '처음이에요'를 눌러 가입해 주세요.",
    "auth/email-already-in-use": "이미 가입한 학번이에요. 로그인해 주세요.",
    "auth/weak-password": "비밀번호를 6자 이상으로 정해 주세요.",
    "auth/too-many-requests": "너무 여러 번 틀렸어요. 잠시 뒤에 다시 해 주세요.",
    "auth/network-request-failed": "인터넷 연결을 확인해 주세요.",
    "auth/operation-not-allowed": "아직 로그인 기능이 켜지지 않았어요. 선생님께 알려 주세요.",
    "auth/configuration-not-found": "아직 로그인 기능이 켜지지 않았어요. 선생님께 알려 주세요."
  };
  function showLogin() {
    document.documentElement.classList.add("need-login");
    if (!box.parentNode) document.body.appendChild(box);
    setTimeout(function () { $("lg-sid").focus(); }, 50);
  }

  box.addEventListener("click", function (e) { var t = e.target.closest(".tab"); if (t) setMode(t.dataset.m); });
  box.addEventListener("submit", function (e) {
    e.preventDefault();
    var year = +$("lg-year").value;
    var sid = $("lg-sid").value.replace(/\s/g, "").toLowerCase(), pw = $("lg-pw").value, name = $("lg-name").value.trim();
    if (!/^[0-9A-Za-z]{2,12}$/.test(sid)) return err("학번을 숫자로 적어 주세요.");
    if (mode === "up") {
      if (!name) return err("이름을 적어 주세요.");
      if (pw.length < 6) return err("비밀번호를 6자 이상으로 정해 주세요.");
      if (pw !== $("lg-pw2").value) return err("두 비밀번호가 서로 달라요.");
    } else if (!pw) return err("비밀번호를 적어 주세요.");
    if (!auth) return err("잠깐만요, 아직 준비 중이에요. 다시 눌러 주세요.");
    err(""); $("lg-go").disabled = true; busy = true;
    var email = emailOf(year, sid);
    var withYear = /^[0-9]+$/.test(sid);
    if (mode === "up" && name.length > 20) { busy = false; $("lg-go").disabled = false; return err("이름은 20자까지 적어 주세요."); }
    var job = mode === "up"
      ? yearReady.then(function () {
          year = curYear; email = emailOf(year, sid);
          return resetOf(email.replace(DOMAIN, ""));
        }).then(function (r) {
          // 선생님이 초기화했거나 학년도를 옮겨 준 학번은 이미 계정이 있어요.
          if (r) throw { code: "auth/email-already-in-use" };
          return au.createUserWithEmailAndPassword(auth, email, pw);
        }).then(function (c) {
          return au.updateProfile(c.user, { displayName: name }).then(function () {
            return import(SDK + "firebase-firestore.js").then(function (fs) {
              return fs.setDoc(fs.doc(fs.getFirestore(app), "users", c.user.uid), withYear ? { sid: sid, name: name.slice(0, 20), year: year } : { sid: sid, name: name.slice(0, 20) });
            }).catch(function (x) { console.warn("users 문서 저장 실패", x); });
          }).then(function () { return c.user; });
        })
      : signInKey(email.replace(DOMAIN, ""), pw).catch(function (x) {
          // 학년도를 넣기 전에 가입한 숫자 학번 계정도 들어올 수 있게 한 번 더 시도해요.
          if (withYear && /invalid-credential|user-not-found/.test(x.code || "")) return signInKey(sid, pw);
          throw x;
        }).then(function (c) { return c.user; });
    job.then(function (u) { busy = false; enter(u, name); })
      .catch(function (x) { console.warn(x); err(MSG[x.code] || "들어가지 못했어요. 다시 해 주세요. (" + (x.code || x.message) + ")"); })
      .then(function () { busy = false; $("lg-go").disabled = false; });
  });

  // 선생님이 비밀번호를 초기화한 학번인지 봐요. (로그인 전에도 읽을 수 있는 resets/{기본아이디})
  function resetOf(key) {
    return firestore().then(function (F) { return F.fs.getDoc(F.fs.doc(F.db, "resets", key)); })
      .then(function (s) { var d = s.exists() ? s.data() : null; return d && d.uid && d.suffix ? d : null; }, function () { return null; });
  }
  // 임시 비밀번호는 학번(5자리)처럼 짧아도 돼요. Firebase는 6자 이상만 받아서, 짧으면 안에서 앞에 글자를 붙여요.
  // 선생님 화면(review/reset.js)도 이 함수를 써요. 초기화한 계정에만 쓰니 다른 학생 로그인은 그대로예요.
  A.tempPw = function (pw) { return pw.length < 6 ? "temp-" + pw : pw; };
  function signInKey(key, pw) {
    return resetOf(key).then(function (r) {
      return au.signInWithEmailAndPassword(auth, (r ? key + "." + r.suffix : key) + DOMAIN, r ? A.tempPw(pw) : pw);
    });
  }

  function profileOf(u, nameHint) {
    var id = (u.email || "").replace(DOMAIN, "").replace(RESET_TAIL, ""), m = id.match(/^(\d{4})-(.+)$/);
    var p = { uid: u.uid, sid: m ? m[2] : id, name: u.displayName || nameHint || "" };
    if (m) p.year = +m[1];
    return p;
  }
  function enter(u, nameHint) {
    var p = profileOf(u, nameHint);
    var before = A.who();
    localStorage.setItem("science:who", JSON.stringify(p));
    // 다른 사람이 쓰던 기기였다면 내 저장 공간으로 바꾸려고 새로고침해요.
    if (!before || before.uid !== p.uid) { location.reload(); return; }
    document.documentElement.classList.remove("need-login");
    if (box.parentNode) box.remove();
    A._resolve({ app: app, user: u, profile: p, sdk: { app: SDK + "firebase-app.js", auth: au } });
    cloudUser = p;
    document.dispatchEvent(new CustomEvent("science:auth", { detail: p }));
    listeners.forEach(function (cb) { try { cb(p); } catch (e) {} });
    checkReset(u, p);
  }

  // ---------- 🔑 초기화 확인 ----------
  // 초기화 전 예전 계정으로 들어와 있으면 내보내고, 임시 비밀번호로 들어왔으면 새 비밀번호를 정하게 해요.
  function checkReset(u, p) {
    var key = (u.email || "").replace(DOMAIN, "").replace(RESET_TAIL, "");
    resetOf(key).then(function (r) {
      if (r && r.uid !== u.uid) {
        retired = true; localStorage.removeItem("science:who");
        return au.signOut(auth);
      }
      ensureUserDoc(u, p);
      if (r && r.temp) askNewPassword(u, key);
    });
  }
  function askNewPassword(u, key) {
    var d = document.createElement("div");
    d.className = "login-screen";
    d.innerHTML = '<form class="login-card" novalidate><div class="login-chick" aria-hidden="true">🔑</div><h2>새 비밀번호를 정해 주세요</h2>' +
      '<p class="login-sub">나만 아는 비밀번호로 바꿔 주세요.<br>전에 쓰던 비밀번호를 그대로 써도 돼요.</p>' +
      '<label for="np-1">새 비밀번호 <small>(6자 이상)</small></label><input type="password" id="np-1" autocomplete="new-password">' +
      '<label for="np-2">새 비밀번호 한 번 더</label><input type="password" id="np-2" autocomplete="new-password">' +
      '<p class="login-err" role="alert"></p><button class="btn" type="submit">비밀번호 바꾸기 🐥</button></form>';
    document.body.appendChild(d);
    var e1 = d.querySelector("#np-1"), e2 = d.querySelector("#np-2"), msg = d.querySelector(".login-err"), btn = d.querySelector("button");
    e1.focus();
    d.querySelector("form").addEventListener("submit", function (e) {
      e.preventDefault();
      if (btn.dataset.again) { A.logout(); return; }
      if (e1.value.length < 6) { msg.textContent = "비밀번호를 6자 이상으로 정해 주세요."; return; }
      if (e1.value !== e2.value) { msg.textContent = "두 비밀번호가 서로 달라요."; return; }
      btn.disabled = true; msg.textContent = "";
      au.updatePassword(u, e1.value).then(function () {
        return firestore().then(function (F) { return F.fs.updateDoc(F.fs.doc(F.db, "resets", key), { temp: false }); })
          .catch(function (x) { console.warn("resets 표시 실패", x); });
      }).then(function () {
        d.remove(); if (window.toast) toast("새 비밀번호로 바꿨어요! 다음부터 새 비밀번호로 들어와요 🐥");
      }, function (x) {
        console.warn(x); btn.disabled = false;
        if (x.code === "auth/requires-recent-login") {
          msg.textContent = "로그인한 지 오래되어 바꿀 수 없어요. 선생님이 알려 준 비밀번호로 다시 들어와 주세요.";
          btn.textContent = "다시 로그인하기"; btn.dataset.again = "1";
        } else msg.textContent = MSG[x.code] || "바꾸지 못했어요. 다시 눌러 주세요.";
      });
    });
  }

  // ---------- users/{uid} 문서 확인 (계정을 새로 만든 경우 이름을 다시 물어요) ----------
  function firestore() { return import(SDK + "firebase-firestore.js").then(function (fs) { return { fs: fs, db: fs.getFirestore(app) }; }); }
  function ensureUserDoc(u, p) {
    firestore().then(function (F) {
      var ref = F.fs.doc(F.db, "users", u.uid);
      return F.fs.getDoc(ref).then(function (snap) {
        if (snap.exists()) {
          // 선생님이 users 문서의 이름을 고쳤으면, 로그인 계정과 화면에 보이는 이름도 맞춰요.
          var real = snap.data().name;
          if (!real || real === p.name) return;
          p.name = real; localStorage.setItem("science:who", JSON.stringify(p)); A.drawUser();
          return au.updateProfile(u, { displayName: real });
        }
        askName(p.name, function (name) {
          return F.fs.setDoc(ref, p.year ? { sid: p.sid, name: name, year: p.year } : { sid: p.sid, name: name }).then(function () {
            if (name !== u.displayName) return au.updateProfile(u, { displayName: name });
          }).then(function () {
            p.name = name; localStorage.setItem("science:who", JSON.stringify(p)); A.drawUser();
          });
        });
      });
    }).catch(function (x) { console.warn("users 문서 확인 실패", x); });
  }
  function askName(def, save) {
    var d = document.createElement("div");
    d.className = "login-screen";
    d.innerHTML = '<form class="login-card"><div class="login-chick" aria-hidden="true">🐣</div><h2>이름을 알려 주세요</h2>' +
      '<p class="login-sub">선생님이 누구 글인지 알 수 있게 이름을 한 번만 적어 주세요.</p>' +
      '<label for="nm-in">이름</label><input type="text" id="nm-in" maxlength="20" autocomplete="name">' +
      '<p class="login-err" role="alert"></p><button class="btn" type="submit">저장하기 🐥</button></form>';
    document.body.appendChild(d);
    var inp = d.querySelector("input"); inp.value = def || ""; inp.focus();
    d.querySelector("form").addEventListener("submit", function (e) {
      e.preventDefault();
      var v = inp.value.trim();
      if (!v) { d.querySelector(".login-err").textContent = "이름을 적어 주세요."; return; }
      save(v).then(function () { d.remove(); }, function (x) { console.warn(x); d.querySelector(".login-err").textContent = "저장하지 못했어요. 다시 눌러 주세요."; });
    });
  }

  // ---------- 계정에 임시저장: window.scienceCloud ----------
  // users/{uid}/saves/{key} 문서 하나에 { json: "...", time: 숫자, savedAt: 콘솔에서 날짜로 보이는 저장 시각, sid, name, year, page } 로 저장해요. (Firestore는 배열 속 배열을 못 담아서 글자로 바꿔 저장)
  var cloudUser = null, listeners = [];
  window.scienceCloud = {
    user: function () { return cloudUser; },
    save: function (key, data) {
      if (!cloudUser) return Promise.reject(new Error("로그인 전이에요"));
      var json = JSON.stringify(data);
      if (json.length > 900000) return Promise.reject(new Error("너무 커서 계정에 저장할 수 없어요"));
      return firestore().then(function (F) {
        return F.fs.setDoc(F.fs.doc(F.db, "users", cloudUser.uid, "saves", key), { json: json, time: Date.now(), savedAt: F.fs.serverTimestamp(), sid: cloudUser.sid, name: cloudUser.name, year: cloudUser.year || 0, page: key });
      });
    },
    load: function (key) {
      if (!cloudUser) return Promise.resolve(null);
      return firestore().then(function (F) {
        return F.fs.getDoc(F.fs.doc(F.db, "users", cloudUser.uid, "saves", key)).then(function (s) {
          if (!s.exists()) return null;
          try { return JSON.parse(s.data().json); } catch (e) { return null; }
        });
      });
    },
    onChange: function (cb) { listeners.push(cb); if (cloudUser) cb(cloudUser); }
  };

  A.logout = function () {
    localStorage.removeItem("science:who");
    cloudUser = null;
    document.dispatchEvent(new CustomEvent("science:auth", { detail: null }));
    listeners.forEach(function (cb) { try { cb(null); } catch (e) {} });
    (auth ? au.signOut(auth) : Promise.resolve()).then(function () { location.reload(); });
  };

  // 저장된 로그인 정보가 없으면 바로 로그인 화면을 보여 줘요.
  if (!A.who()) showLogin();

  Promise.all([import(SDK + "firebase-app.js"), import(SDK + "firebase-auth.js")]).then(function (m) {
    au = m[1];
    app = m[0].initializeApp(CONFIG);
    auth = au.getAuth(app);
    au.onAuthStateChanged(auth, function (u) {
      if (busy) return;
      if (u) enter(u);
      else {
        localStorage.removeItem("science:who"); A.drawUser(); showLogin();
        if (retired) { retired = false; err("선생님이 비밀번호를 초기화했어요. 선생님이 알려 준 비밀번호로 다시 들어와 주세요."); }
      }
    });
  }).catch(function (x) {
    console.warn(x);
    showLogin(); err("로그인 기능을 불러오지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요.");
  });
})();
