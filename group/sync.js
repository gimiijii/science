// 🤝 조별 함께 쓰기 엔진: 조별 탐구(group/page.js)와 조 모드의 탐구 설계·결과 정리(group/mode.js)가 같이 써요.
// Firestore groups/{공유코드} 문서의 f(칸)를 읽고 써요. 문서 구조는 group/page.js 맨 위에 있어요.
//
// 무료 요금제의 하루 읽기·쓰기 한도를 아끼려고, 글자마다 저장하지 않고 잠깐 멈추거나 칸을 옮길 때 저장해요.
// 저장은 트랜잭션으로 해요. 같은 칸을 둘이 동시에 고쳐도 merge()가 두 사람 글을 모두 남겨요.
window.groupSync = (function () {
  var SDK = "https://www.gstatic.com/firebasejs/13.4.0/";
  var IDLE = 2500, GAP = 8000, HERE_MS = 120000, MAX_ROWS = 20;
  var COLORS = ["#fab005", "#4dabf7", "#ff8787", "#51cf66", "#b197fc", "#ff922b", "#22b8cf", "#f783ac", "#94d82d", "#868e96"];
  // 여러 줄 칸: 동시에 고치면 글을 합쳐요. 나머지 한 줄 칸은 나중에 쓴 글이 남아요.
  var AREA = /^(roles|question|cv|materials|steps|observe|found|conclusion|improve|r_odd|r_next|r_feeling|d_iv3|me_.+)$/;
  var S = {}, fs, db, R = null;

  S.clean = function (c) { return String(c || "").toUpperCase().replace(/[^0-9A-Z]/g, ""); };
  S.ref = function (code) { return fs.doc(db, "groups", code); };
  S.fv = function (g, k) { return (g.f && g.f[k] && g.f[k].v) || ""; };
  S.rowsOf = function (v) { return Math.min(MAX_ROWS, Math.max(1, parseInt(v.rows, 10) || 4)); };
  S.trialsOf = function (v) { return Math.min(5, Math.max(1, parseInt(v.trials, 10) || 3)); };
  S.MAX_ROWS = MAX_ROWS;
  // 비밀번호 초기화로 계정이 바뀐 학생이 다시 들어오면 같은 학번이 두 번 있을 수 있어서 한 번만 보여 줘요.
  S.people = function (g) {
    var seen = {}, out = [];
    (g.uids || []).slice().reverse().forEach(function (u) {
      var m = (g.members || {})[u]; if (!m) return;
      var id = m.year + "-" + m.sid; if (seen[id]) return; seen[id] = 1;
      out.unshift({ uid: u, sid: m.sid, name: m.name });
    });
    return out;
  };
  S.color = function (g, u) { return COLORS[Math.max(0, (g.uids || []).indexOf(u)) % COLORS.length]; };
  S.name = function (g, u) { var m = (g.members || {})[u]; return m ? m.name : "선생님"; };

  var ready;
  S.init = function () {
    return ready || (ready = window.siteAuth.ready.then(function (a) {
      S.uid = a.user.uid;
      return import(SDK + "firebase-firestore.js").then(function (m) {
        S.fs = fs = m; S.db = db = fs.getFirestore(a.app);
        return Promise.all([fs.getDoc(fs.doc(db, "users", S.uid)), fs.getDoc(fs.doc(db, "admins", S.uid))]);
      }).then(function (r) {
        var u = r[0].exists() ? r[0].data() : a.profile;
        S.me = { sid: u.sid, name: u.name, year: Number(u.year) || 0 };
        S.admin = r[1].exists();
        return S;
      });
    }));
  };

  // 코드로 들어가기: 이미 들어간 조면 그대로, 아니면 조원으로 넣어요. 실패하면 학생에게 보여 줄 글을 담은 Error.
  S.join = function (raw) {
    var code = S.clean(raw);
    if (code.length !== 6) return Promise.reject(new Error("코드 6글자를 모두 적어 주세요."));
    return S.init().then(function () {
      // 조원이 아니면 읽기가 막혀 있어요
      return fs.getDoc(S.ref(code)).then(function (s) { return s.exists(); }, function () { return false; });
    }).then(function (mine) {
      if (mine) return;
      var up = { uids: fs.arrayUnion(S.uid) }; up["members." + S.uid] = S.me;
      return fs.updateDoc(S.ref(code), up);
    }).then(function () { return code; }, function (e) {
      console.warn(e);
      throw new Error(/permission-denied|not-found/.test(e.code) ? "들어갈 수 없는 코드예요. 글자를 다시 확인하고, 그래도 안 되면 선생님께 말해 주세요." : "인터넷 연결을 확인하고 다시 눌러 주세요.");
    });
  };

  // 조 안에서는 윗줄 메뉴의 탐구 설계·결과 정리·조별 탐구도 같은 조로 가요. code가 ""이면 원래대로.
  S.menu = function (code) {
    document.querySelectorAll(".menu a").forEach(function (a) {
      if (/\/(design|results|group)\/index\.html/.test(a.href)) a.href = a.href.split("?")[0] + (code ? "?g=" + code : "");
    });
  };

  // ---------- 조 열기 ----------
  // on = { data(r, first), save(글, 문제인지), focusKey(), gone(), fail(e) }
  S.open = function (code, on) {
    var r = R = { code: code, on: on, g: null, val: {}, base: {}, dirty: {}, seen: {}, hereSent: "", last: 0, busy: false, held: null, unsub: function () {} };
    r.unsub = fs.onSnapshot(S.ref(code), function (s) {
      if (R !== r) return;
      if (!s.exists()) { S.close(); return on.gone(); }
      if (r.busy) r.held = s.data(); else receive(r, s.data());
    }, function (e) {
      console.warn(e);
      if (R !== r) return;
      S.close(); on.fail(e);
    });
    return r;
  };
  S.close = function () {
    if (!R) return;
    S.flush(); R.unsub(); clearTimeout(R.timer); clearTimeout(R.hereTimer); R = null;
  };
  S.canWrite = function (r) { return !S.admin && !!r.g && r.g.open; };

  // 서버에서 온 내용 받기. 내가 고치는 중인 칸은 덮어쓰지 않고 합쳐요.
  function receive(r, g) {
    if ((g.rev || 0) < (r.rev || 0)) return; // 방금 내가 저장한 것보다 옛날 내용
    var first = !r.g; r.g = g; r.rev = g.rev || 0;
    var keys = {};
    Object.keys(g.f || {}).concat(Object.keys(r.val)).forEach(function (k) { keys[k] = 1; });
    Object.keys(keys).forEach(function (k) {
      var remote = S.fv(g, k);
      if (r.dirty[k]) {
        if (remote !== (r.base[k] || "") && AREA.test(k)) r.val[k] = merge(r.base[k] || "", r.val[k], remote);
      } else r.val[k] = remote;
      r.base[k] = remote;
    });
    if (first) restore(r);
    Object.keys(g.here || {}).forEach(function (u) {
      var h = g.here[u], old = r.seen[u];
      if (!old || old.t !== h.t) r.seen[u] = { t: h.t, at: first ? Math.min(h.t, Date.now()) : Date.now() };
    });
    r.on.data(r, first);
  }

  // base에서 갈라진 두 글을 합쳐요. 먼저 줄 단위로 나눠서, 서로 다른 줄을 고쳤으면 둘 다 그대로 반영해요.
  function merge(base, mine, theirs) {
    if (mine === theirs || theirs === base) return mine;
    if (mine === base) return theirs;
    if (!base) return theirs + "\n" + mine;
    var B = base.split("\n"), M = mine.split("\n"), T = theirs.split("\n");
    var mm = matchLines(B, M), mt = matchLines(B, T), out = [], b = 0, m = 0, t = 0;
    for (var i = 0; i <= B.length; i++) {
      if (i < B.length && (mm[i] < 0 || mt[i] < 0)) continue;
      var end = i === B.length, m2 = end ? M.length : mm[i], t2 = end ? T.length : mt[i];
      out = out.concat(mergePart(B.slice(b, i), M.slice(m, m2), T.slice(t, t2)));
      if (!end) out = out.concat(mergeChars(B[i], M[m2], T[t2]).split("\n"));
      b = i + 1; m = m2 + 1; t = t2 + 1;
    }
    return out.join("\n");
  }
  // 두 글에서 서로 짝이 되는 줄 찾기(그대로인 줄 3점, 조금 고친 줄 2점, 합이 가장 크게). 결과[i] = base의 i번째 줄의 짝, 없으면 -1.
  function matchLines(B, X) {
    var n = B.length, k = X.length, L = [], i, j;
    for (i = 0; i <= n; i++) L.push(new Array(k + 1).fill(0));
    for (i = n - 1; i >= 0; i--) for (j = k - 1; j >= 0; j--) {
      var p = alike(B[i], X[j]);
      L[i][j] = Math.max(p ? L[i + 1][j + 1] + p : 0, L[i + 1][j], L[i][j + 1]);
    }
    var r = new Array(n).fill(-1);
    for (i = 0, j = 0; i < n && j < k;) {
      if (L[i][j] === L[i + 1][j]) i++;
      else if (L[i][j] === L[i][j + 1]) j++;
      else r[i++] = j++;
    }
    return r;
  }
  function alike(a, b) {
    if (a === b) return 3;
    if (!a || !b) return 0;
    var c = change(a, b);
    return (a.length - (c.to - c.from)) * 2 >= Math.min(a.length, b.length) ? 2 : 0;
  }
  function mergePart(B, M, T) {
    if (!B.length) return T.concat(M);
    var b = B.join("\n"), m = M.join("\n"), t = T.join("\n");
    if (M.length && m === b) return T;
    if (T.length && t === b) return M;
    // 한 명이 지운 줄: 다른 사람이 그대로 두고 아래에 덧붙였으면 덧붙인 것만, 고쳤으면 고친 글을 남겨요.
    if (!M.length) return T.slice(0, B.length).join("\n") === b ? T.slice(B.length) : T;
    if (!T.length) return M.slice(0, B.length).join("\n") === b ? M.slice(B.length) : M;
    return mergeChars(b, m, t).split("\n");
  }
  // 같은 줄을 둘이 고쳤을 때: 고친 자리가 다르면 둘 다 반영하고, 겹치면 두 글을 모두 남겨요.
  function mergeChars(base, mine, theirs) {
    if (mine === theirs || theirs === base) return mine;
    if (mine === base) return theirs;
    var a = change(base, mine), b = change(base, theirs), same = a.from === b.from && a.to === b.to;
    // 한 명은 이 줄을 이어 쓰고 한 명은 다음 줄을 새로 쓴 경우: 이어 쓴 글이 먼저예요.
    if (same && a.from === a.to && /^\n/.test(b.txt) && !/^\n/.test(a.txt)) return base.slice(0, a.from) + a.txt + b.txt + base.slice(a.to);
    if (a.to <= b.from && !same) return base.slice(0, a.from) + a.txt + base.slice(a.to, b.from) + b.txt + base.slice(b.to);
    if (b.to <= a.from && !same) return base.slice(0, b.from) + b.txt + base.slice(b.to, a.from) + a.txt + base.slice(a.to);
    var from = Math.min(a.from, b.from), to = Math.max(a.to, b.to);
    var A = base.slice(from, a.from) + a.txt + base.slice(a.to, to), B = base.slice(from, b.from) + b.txt + base.slice(b.to, to);
    return base.slice(0, from) + B + (!A || !B || /\n$/.test(B) || /^\n/.test(A) ? "" : "\n") + A + base.slice(to);
  }
  function change(base, x) {
    var p = 0, s = 0, n = Math.min(base.length, x.length);
    while (p < n && base[p] === x[p]) p++;
    while (s < n - p && base[base.length - 1 - s] === x[x.length - 1 - s]) s++;
    return { from: p, to: base.length - s, txt: x.slice(p, x.length - s) };
  }

  // 다른 사람 글이 끼어들어도 커서는 내가 쓰던 줄에 그대로 있게 해요.
  function shift(old, now, pos) {
    var from = old.lastIndexOf("\n", pos - 1) + 1, to = old.indexOf("\n", pos), line = old.slice(from, to < 0 ? old.length : to);
    if (line) {
      var best = -1, at = 0;
      now.split("\n").forEach(function (l) { if (l === line && (best < 0 || Math.abs(at - from) < Math.abs(best - from))) best = at; at += l.length + 1; });
      if (best >= 0) return best + pos - from;
    }
    var c = change(old, now);
    return pos <= c.from ? pos : pos >= c.to ? pos + now.length - old.length : c.from + c.txt.length;
  }
  // 글을 바꿔도 커서가 튀지 않게 넣어요
  S.put = function (el, v) {
    if (el.value === v) return;
    var at = el === document.activeElement && /^(text|textarea)$/.test(el.type) ? shift(el.value, v, el.selectionStart) : null;
    el.value = v; if (at !== null) el.setSelectionRange(at, at);
  };

  // ---------- 저장 ----------
  S.edit = function (k, v) {
    var r = R; if (!r || !S.canWrite(r)) return;
    r.val[k] = v; r.dirty[k] = 1; backup(r);
    r.on.save("✏️ 쓰는 중…");
    clearTimeout(r.timer);
    r.timer = setTimeout(S.flush, Math.max(IDLE, r.last + GAP - Date.now()));
  };
  // 저장되기 전에 창이 닫혀도 잃어버리지 않게 이 기기에도 잠깐 적어 둬요. (혼자 쓰는 글과는 다른 자리)
  function backup(r) {
    var o = {}; Object.keys(r.dirty).forEach(function (k) { o[k] = { v: r.val[k], b: r.base[k] || "" }; });
    window.myStore.set("group:" + r.code, o);
  }
  function restore(r) {
    var o = window.myStore.get("group:" + r.code, {}), n = 0;
    if (!S.canWrite(r)) return;
    Object.keys(o).forEach(function (k) {
      var now = r.base[k] || "", v = AREA.test(k) ? merge(o[k].b, o[k].v, now) : (now === o[k].b ? o[k].v : now);
      if (v !== now) { r.val[k] = v; r.dirty[k] = 1; n++; }
    });
    if (n) r.timer = setTimeout(S.flush, 500);
  }
  function focusKey(r) { return R === r && !document.hidden && S.canWrite(r) ? r.on.focusKey() || "" : ""; }
  S.flush = function () {
    var r = R; if (!r || !r.g || !S.canWrite(r)) return;
    if (r.busy) { r.again = true; return; }
    var keys = Object.keys(r.dirty), sent = {};
    clearTimeout(r.timer);
    if (!keys.length) return;
    keys.forEach(function (k) { sent[k] = r.val[k]; });
    var base = Object.assign({}, r.base), here = focusKey(r), done;
    r.busy = true; r.dirty = {}; r.last = Date.now();
    fs.runTransaction(db, function (tx) {
      return tx.get(S.ref(r.code)).then(function (s) {
        var g = s.data(), up = {}, t = Date.now(); done = {};
        keys.forEach(function (k) {
          done[k] = AREA.test(k) ? merge(base[k] || "", sent[k], S.fv(g, k)) : sent[k];
          up["f." + k] = { v: done[k], u: S.uid, t: t };
        });
        up.rev = (g.rev || 0) + 1; up.at = fs.serverTimestamp(); up["here." + S.uid] = { k: here, t: t };
        done.rev = up.rev;
        tx.update(S.ref(r.code), up);
      });
    }).then(function () {
      r.rev = done.rev; r.hereSent = here; r.fail = 0;
      keys.forEach(function (k) {
        r.val[k] = r.dirty[k] ? (AREA.test(k) ? merge(sent[k], r.val[k], done[k]) : r.val[k]) : done[k];
        r.base[k] = done[k];
      });
      backup(r);
      if (R === r) r.on.save(Object.keys(r.dirty).length ? "✏️ 쓰는 중…" : "✅ 모두 저장됐어요");
    }, function (e) {
      console.warn(e);
      keys.forEach(function (k) { r.dirty[k] = 1; });
      r.fail = (r.fail || 0) + 1;
      if (R === r) r.on.save("⚠️ 저장하지 못했어요. 쓴 글은 이 기기에 있고, 곧 다시 저장해 볼게요.", true);
    }).then(function () {
      r.busy = false;
      if (R !== r) return;
      if (r.held) { var g = r.held; r.held = null; receive(r, g); }
      r.on.data(r, false);
      if (Object.keys(r.dirty).length) r.timer = setTimeout(S.flush, r.fail ? Math.min(60000, 5000 * r.fail) : (r.again ? 300 : GAP));
      r.again = false;
    });
  };
  // 💾 임시저장 버튼: 기다리지 않고 바로 저장하고, 정말 저장된 뒤에 알려 줘요
  S.saveNow = function () {
    var r = R; if (!r || !S.canWrite(r)) return;
    var fail = r.fail || 0, until = Date.now() + 15000;
    r.on.save("💾 저장하는 중…"); S.flush();
    (function wait() {
      if (R !== r) return;
      if ((r.fail || 0) > fail || Date.now() > until) return toast("⚠️ 인터넷이 안 돼서 이 기기에만 저장했어요. 연결되면 저절로 저장돼요.");
      if (r.busy || Object.keys(r.dirty).length) { if (!r.busy) S.flush(); return setTimeout(wait, 150); }
      var d = new Date();
      r.on.save("✅ " + d.getHours() + ":" + String(d.getMinutes()).padStart(2, "0") + "에 임시저장했어요");
      toast("💾 임시저장했어요! 조원 모두에게 보여요");
    })();
  };
  // "누가 어디를 쓰는 중" 알림. 저장할 때 같이 보내고, 칸만 옮겼을 때는 따로 한 번 보내요.
  S.sendHere = function () {
    var r = R; if (!r || !r.g || !S.canWrite(r)) return;
    clearTimeout(r.hereTimer);
    r.hereTimer = setTimeout(function () {
      if (Object.keys(r.dirty).length) return S.flush();
      var k = focusKey(r); if (r.busy || k === r.hereSent) return;
      var up = {}; up["here." + S.uid] = { k: k, t: Date.now() }; r.hereSent = k;
      fs.updateDoc(S.ref(r.code), up).catch(function (e) { console.warn(e); });
    }, 900);
  };
  document.addEventListener("visibilitychange", function () { if (document.hidden) { S.flush(); S.sendHere(); } });
  window.addEventListener("pagehide", S.flush);
  window.addEventListener("online", S.flush);

  // 지금 쓰는 중인 다른 사람들: [{ u, k }]
  S.writing = function (r) {
    return (r.g.uids || []).filter(function (u) {
      var h = (r.g.here || {})[u];
      return u !== S.uid && h && h.k && Date.now() - r.seen[u].at <= HERE_MS;
    }).map(function (u) { return { u: u, k: r.g.here[u].k }; });
  };
  S.merge = merge;
  return S;
})();
