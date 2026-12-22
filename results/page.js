// 탐구 결과 정리
(function () {
  var MAXT = 5;
  var $ = function (id) { return document.getElementById(id); };
  var info = $("results"), text = $("results-text");
  var colors = ["#ffd43b", "#ffa94d", "#ff8787", "#74c0fc", "#8ce99a", "#b197fc", "#f783ac"];

  function blank() { var r = [""]; for (var i = 0; i < MAXT; i++) r.push(""); return r; }
  function fit(r) { r = (r || []).slice(0, MAXT + 1); while (r.length < MAXT + 1) r.push(""); return r; }
  var rows = store.get("rows", [blank(), blank(), blank()]).map(fit);
  var trials = store.get("trials", 3);
  var gtype = store.get("gtype", "bar");

  function num(v) { return parseFloat(String(v).replace(",", ".")); }
  function nums(r) {
    return r.slice(1, trials + 1).map(num).filter(function (v) { return !isNaN(v); });
  }
  function avg(r) {
    var n = nums(r);
    return n.length ? Math.round(n.reduce(function (a, b) { return a + b; }, 0) / n.length * 100) / 100 : null;
  }
  function bad(v) { return String(v).trim() !== "" && isNaN(num(v)); }
  function saveRows() { store.set("rows", rows); }

  // ── 측정 횟수 고르기
  var tBox = $("r-trials");
  for (var t = 1; t <= MAXT; t++) {
    tBox.insertAdjacentHTML("beforeend", '<input type="radio" name="trials" id="t' + t + '" value="' + t + '"' + (t === trials ? " checked" : "") + '><label for="t' + t + '">' + t + "번</label>");
  }
  tBox.addEventListener("change", function (e) {
    trials = +e.target.value; store.set("trials", trials); drawTable(); drawChart(); check();
  });

  // ── 표
  var head = $("r-head"), body = $("r-body");
  function drawTable() {
    var h = '<tr><th scope="col">' + esc(info.xname.value || "조건") + "</th>";
    for (var i = 1; i <= trials; i++) h += '<th scope="col">' + i + "회</th>";
    head.innerHTML = h + '<th scope="col" class="avg-h">평균</th><th class="no-print"><span class="sr-only">지우기</span></th></tr>';
    body.innerHTML = rows.map(function (r, i) {
      var s = '<tr><td><input type="text" data-r="' + i + '" data-c="0" value="' + esc(r[0]) + '" aria-label="' + (i + 1) + '번째 조건" placeholder="' + (i === 0 ? "예) 면" : "") + '"></td>';
      for (var j = 1; j <= trials; j++) {
        s += '<td><input type="text" inputmode="decimal" data-r="' + i + '" data-c="' + j + '" value="' + esc(r[j]) + '" aria-label="' + (i + 1) + "번째 조건 " + j + '회"' + (bad(r[j]) ? ' class="bad"' : "") + "></td>";
      }
      var a = avg(r);
      return s + '<td class="avg">' + (a == null ? "-" : a) + '</td><td class="no-print"><button type="button" class="del-row" data-del="' + i + '" aria-label="' + (i + 1) + '번째 줄 지우기">✖</button></td></tr>';
    }).join("");
  }
  body.addEventListener("input", function (e) {
    var el = e.target; if (!el.dataset.r) return;
    var r = rows[el.dataset.r]; r[el.dataset.c] = el.value; saveRows();
    if (+el.dataset.c > 0) el.classList.toggle("bad", bad(el.value));
    var a = avg(r); el.closest("tr").querySelector(".avg").textContent = a == null ? "-" : a;
    drawChart(); check();
  });
  body.addEventListener("click", function (e) {
    var b = e.target.closest("[data-del]"); if (!b) return;
    var r = rows[+b.dataset.del];
    if (r.join("") && !confirm("이 줄을 지울까요?")) return;
    rows.splice(+b.dataset.del, 1); if (!rows.length) rows.push(blank());
    saveRows(); drawTable(); drawChart(); check();
  });
  $("r-add").addEventListener("click", function () {
    rows.push(blank()); saveRows(); drawTable();
    var ins = body.querySelectorAll("tr:last-child input"); if (ins[0]) ins[0].focus();
  });

  // ── 그래프
  var svg = $("r-chart");
  document.querySelectorAll("input[name=gtype]").forEach(function (r) {
    r.checked = r.value === gtype;
    r.addEventListener("change", function () { gtype = r.value; store.set("gtype", gtype); drawChart(); });
  });
  function nice(v) { return Math.round(v * 100) / 100; }
  function drawChart() {
    var data = rows.map(function (r) { return { name: r[0] || "?", v: avg(r) }; }).filter(function (d) { return d.v != null; });
    var W = 640, H = 320, L = 60, B = 52, T = 26, R = 18;
    if (!data.length) {
      svg.innerHTML = '<text x="320" y="150" text-anchor="middle" font-size="40">🐣</text><text x="320" y="192" text-anchor="middle" fill="#7a6a2c" font-size="18">표에 숫자를 넣으면 그래프가 나타나요</text>';
      svg.setAttribute("aria-label", "아직 그래프가 없어요");
      return;
    }
    var vals = data.map(function (d) { return d.v; });
    var max = Math.max.apply(null, vals.concat([0])), min = Math.min.apply(null, vals.concat([0]));
    if (max === min) max = min + 1;
    max += (max - min) * 0.08;
    var y = function (v) { return T + (H - T - B) * (max - v) / (max - min); };
    var bw = (W - L - R) / data.length;
    var cx = function (i) { return L + i * bw + bw / 2; };
    var s = "";
    for (var k = 0; k <= 4; k++) {
      var val = min + (max - min) * k / 4, yy = y(val);
      s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + yy + '" y2="' + yy + '" stroke="#f5e08a" stroke-dasharray="4 4"/>';
      s += '<text x="' + (L - 8) + '" y="' + (yy + 4) + '" text-anchor="end" font-size="12" fill="#7a6a2c">' + nice(val) + "</text>";
    }
    s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(0) + '" y2="' + y(0) + '" stroke="#a86f00" stroke-width="2"/>';
    s += '<line x1="' + L + '" x2="' + L + '" y1="' + T + '" y2="' + (H - B) + '" stroke="#a86f00" stroke-width="2"/>';
    if (gtype === "line") {
      var pts = data.map(function (d, i) { return cx(i) + "," + y(d.v); }).join(" ");
      s += '<polyline points="' + pts + '" fill="none" stroke="#fab005" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>';
      data.forEach(function (d, i) {
        s += '<circle cx="' + cx(i) + '" cy="' + y(d.v) + '" r="8" fill="#fff" stroke="#f08c00" stroke-width="3"/>';
        s += '<text x="' + cx(i) + '" y="' + (y(d.v) - 14) + '" text-anchor="middle" font-size="14" font-weight="700" fill="#3a2e05">' + d.v + "</text>";
      });
    } else {
      data.forEach(function (d, i) {
        var w = Math.min(bw * 0.64, 110), x = cx(i) - w / 2, top = y(Math.max(d.v, 0)), bot = y(Math.min(d.v, 0));
        s += '<rect x="' + x + '" y="' + top + '" width="' + w + '" height="' + Math.max(bot - top, 1) + '" rx="10" fill="' + colors[i % colors.length] + '" stroke="#a86f00" stroke-opacity=".25" stroke-width="2"/>';
        s += '<text x="' + cx(i) + '" y="' + (d.v >= 0 ? top - 7 : bot + 18) + '" text-anchor="middle" font-size="14" font-weight="700" fill="#3a2e05">' + d.v + "</text>";
      });
    }
    data.forEach(function (d, i) {
      s += '<text x="' + cx(i) + '" y="' + (H - B + 20) + '" text-anchor="middle" font-size="14" fill="#3a2e05">' + esc(d.name.length > 10 ? d.name.slice(0, 9) + "…" : d.name) + "</text>";
    });
    var mid = T + (H - T - B) / 2;
    s += '<text x="' + ((W + L) / 2) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="13" fill="#7a6a2c">' + esc(info.xname.value || "조건") + "</text>";
    s += '<text x="16" y="' + mid + '" text-anchor="middle" font-size="13" fill="#7a6a2c" transform="rotate(-90 16 ' + mid + ')">' + esc(info.yname.value || "평균") + "</text>";
    svg.innerHTML = s;
    svg.setAttribute("aria-label", (info.xname.value || "조건") + "별 평균 " + (gtype === "line" ? "꺾은선" : "막대") + "그래프: " + data.map(function (d) { return d.name + " " + d.v; }).join(", "));
  }
  info.addEventListener("input", function () { drawChart(); head.rows[0].cells[0].textContent = info.xname.value || "조건"; check(); });

  // ── CSV 그래프(csv.js)가 이 표를 채울 때 써요
  window.resultsTable = {
    // 조 모드(group/mode.js): 조원이 고친 표·그래프 모양·가설 비교를 화면에 넣어요. 쓰고 있는 칸은 그대로 둬요.
    sync: function (o) {
      var same = rows.length === o.rows.length && trials === o.trials && body.rows.length === o.rows.length;
      var at = document.activeElement, r = at && at.dataset ? at.dataset.r : null, c = r != null ? at.dataset.c : null;
      rows = o.rows.map(fit); trials = o.trials; gtype = o.gtype; match = o.match;
      $("t" + trials).checked = true;
      document.querySelectorAll("input[name=gtype]").forEach(function (x) { x.checked = x.value === gtype; });
      text.querySelectorAll("input[name=match]").forEach(function (x) { x.checked = x.value === match; });
      if (same) {
        body.querySelectorAll("input[data-r]").forEach(function (x) {
          var v = rows[x.dataset.r][x.dataset.c];
          if (x.value !== v) x.value = v;
          if (+x.dataset.c > 0) x.classList.toggle("bad", bad(v));
        });
        rows.forEach(function (x, i) { var a = avg(x); body.rows[i].querySelector(".avg").textContent = a == null ? "-" : a; });
      } else {
        drawTable();
        var el = r != null && body.querySelector('[data-r="' + r + '"][data-c="' + c + '"]'); if (el) el.focus();
      }
      drawChart(); showTip(); check();
    },
    used: function () { return rows.some(function (r) { return r.join("").trim(); }); },
    fill: function (list, n, xname, yname) {
      rows = list.map(fit); trials = n;
      saveRows(); store.set("trials", trials); $("t" + n).checked = true;
      if (!info.xname.value) info.xname.value = xname;
      if (!info.yname.value) info.yname.value = yname;
      info.dispatchEvent(new Event("input"));
      drawTable(); drawChart(); check();
    }
  };

  // ── 탐구 설계 불러오기 (최종안 우선, 없으면 초안)
  function designConds(d) {
    var unit = String(d.ivUnit || "").trim();
    return String(d.iv2 || "").split(/[,，、\/]/).map(function (p) {
      p = p.trim(); if (!p) return "";
      var m = p.match(/(-?\d+(?:\.\d+)?)\s*([^\d\s]*)$/);
      return m ? m[1] + ((m[2] || unit) ? " " + (m[2] || unit) : "") : p;
    }).filter(Boolean);
  }
  $("r-import").addEventListener("click", function () {
    var fin = store.get("design:final", null), d = fin && Object.keys(fin).length ? fin : store.get("design:draft", {});
    var v = function (k) { return String(d[k] == null ? "" : d[k]).trim(); };
    var withUnit = function (t, u) { return v(t) ? v(t) + (v(u) ? "(" + v(u) + ")" : "") : ""; };
    var map = {
      title: v("question") || v("topic"),
      xname: withUnit("ivTerm", "ivUnit"),
      yname: withUnit("dvTerm", "dvUnit"),
      cv: [1, 2, 3, 4, 5, 6].map(function (i) { return v("cv" + i); }).filter(Boolean).join(", "),
      date: /^\d{4}-\d{2}-\d{2}$/.test(v("date")) ? v("date") : ""
    };
    var conds = designConds(d), reps = parseInt(v("reps"), 10);
    var keys = Object.keys(map).filter(function (k) { return map[k]; });
    if (!keys.length && !conds.length) { toast("탐구 설계에 적은 내용이 아직 없어요 📝"); return; }
    var clash = keys.some(function (k) { return info[k].value && info[k].value !== map[k]; });
    var over = clash && confirm("이미 적은 칸이 있어요. 탐구 설계 내용으로 바꿀까요?\n(취소를 누르면 빈칸만 채워요)");
    var n = 0;
    keys.forEach(function (k) { if (!info[k].value || over) { info[k].value = map[k]; n++; } });
    if (conds.length) {
      var used = rows.some(function (r) { return r.slice(1).some(function (x) { return String(x).trim(); }); });
      if (!used || confirm("표의 조건을 탐구 설계의 조건(" + conds.join(", ") + ")으로 바꿀까요?\n(전에 적은 숫자는 지워져요)")) {
        rows = conds.map(function (c) { var r = blank(); r[0] = c; return r; }); saveRows(); n++;
        if (reps >= 1 && reps <= MAXT) { trials = reps; store.set("trials", trials); var tr = $("t" + reps); if (tr) tr.checked = true; }
      }
    }
    info.dispatchEvent(new Event("input"));
    drawTable(); drawChart(); check();
    toast(n ? "탐구 설계 " + (fin && Object.keys(fin).length ? "최종안" : "초안") + "에서 가져왔어요 🐥" : "채울 빈칸이 없어요");
  });

  // ── 사진
  var pIn = $("r-photo"), pImg = $("r-photo-img"), pEmpty = $("r-photo-empty"), pDel = $("r-photo-del");
  function showPhoto(src) {
    pImg.hidden = !src; pEmpty.hidden = !!src; pDel.hidden = !src;
    pImg.closest("div").classList.toggle("no-photo", !src);
    if (src) pImg.src = src; else pImg.removeAttribute("src");
  }
  showPhoto(store.get("photo", ""));
  pIn.addEventListener("change", function () {
    var f = pIn.files[0]; if (!f) return;
    var img = new Image(), url = URL.createObjectURL(f);
    img.onload = function () {
      var k = Math.min(1, 900 / Math.max(img.width, img.height));
      var c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      var data = c.toDataURL("image/jpeg", 0.75);
      URL.revokeObjectURL(url);
      store.set("photo", data);
      showPhoto(data);
      toast(store.get("photo", "") ? "사진을 붙였어요 📷" : "사진이 너무 커서 저장은 못 했어요. 인쇄는 할 수 있어요!");
    };
    img.onerror = function () { URL.revokeObjectURL(url); toast("이 파일은 사진으로 열 수 없어요"); };
    img.src = url;
    pIn.value = "";
  });
  pDel.addEventListener("click", function () { store.set("photo", ""); showPhoto(""); });

  // ── 문장 틀
  document.querySelectorAll(".frame").forEach(function (b) {
    b.addEventListener("click", function () {
      var ta = $(b.dataset.target), start = ta.value.trim() ? ta.value.replace(/\s*$/, "\n") : "";
      ta.value = start + b.dataset.frame;
      ta.dispatchEvent(new Event("input", { bubbles: true }));
      var p = ta.value.indexOf("[  ]", start.length);
      ta.focus(); if (p >= 0) ta.setSelectionRange(p, p + 4);
    });
  });

  // ── 가설 비교
  var tips = {
    "맞았다": "👍 좋아요! 결론에 \"가설처럼 ~했다\"라고 써 보세요.",
    "일부 맞았다": "🤔 어떤 부분이 맞고 어떤 부분이 달랐는지 나눠서 써 보세요.",
    "틀렸다": "🌱 가설이 달라도 괜찮아요! 과학자들도 자주 그래요. 왜 달랐을지 생각해 보는 게 진짜 탐구예요."
  };
  var match = store.get("match", "");
  function showTip() { var tp = $("r-match-tip"); tp.hidden = !match; tp.textContent = tips[match] || ""; }
  text.querySelectorAll("input[name=match]").forEach(function (r) {
    r.checked = r.value === match;
    r.addEventListener("change", function () { match = r.value; store.set("match", match); showTip(); check(); });
  });
  showTip();
  text.addEventListener("input", check);

  // ── 스스로 점검
  var filled = function () { return rows.filter(function (r) { return avg(r) != null; }); };
  var items = [
    ["탐구 질문을 적었어요", "", function () { return info.title.value.trim(); }],
    ["가로축과 세로축 이름을 적었어요", "잰 것 뒤에 (g), (cm), (초) 같은 단위도 붙여요", function () { return info.xname.value.trim() && info.yname.value.trim(); }],
    ["두 가지 넘는 조건을 비교했어요", "", function () { return filled().length >= 2; }],
    ["조건마다 3번 넘게 쟀어요", "한 번만 재면 실수가 섞일 수 있어요", function () { var d = filled(); return d.length && d.every(function (r) { return nums(r).length >= 3; }); }],
    ["결과에서 알게 된 규칙을 적었어요", "", function () { return text.found.value.trim(); }],
    ["가설과 비교했어요", "", function () { return match; }],
    ["결론을 한 문장으로 썼어요", "", function () { return text.conclusion.value.trim(); }],
    ["아쉬운 점이나 더 궁금한 점을 적었어요", "", function () { return text.improve.value.trim() || text.next.value.trim(); }]
  ];
  var cheers = ["시작해 볼까요? 🐣", "좋아요, 한 칸씩 채워 봐요! 🐣", "절반 넘게 왔어요! 🐥", "거의 다 왔어요! 🐥✨", "완벽해요! 멋진 꼬마 과학자 🐔🎉"];
  var last = null;
  function check() {
    var done = 0;
    $("r-check").innerHTML = items.map(function (it) {
      var ok = !!it[2](); if (ok) done++;
      return '<li class="' + (ok ? "ok" : "") + '"><span class="mark" aria-hidden="true">' + (ok ? "✔" : "") + "</span><span>" + it[0] + (it[1] ? "<small>" + it[1] + "</small>" : "") + '<span class="sr-only">' + (ok ? " (했어요)" : " (아직)") + "</span></span></li>";
    }).join("");
    var p = done / items.length;
    $("r-meter").style.width = p * 100 + "%";
    $("r-chick").style.left = Math.max(3, Math.min(97, p * 100)) + "%";
    $("r-chick").textContent = p === 1 ? "🐔" : p >= .5 ? "🐥" : "🐣";
    $("r-cheer").textContent = cheers[p === 1 ? 4 : p >= .75 ? 3 : p >= .5 ? 2 : p > 0 ? 1 : 0];
    if (p === 1 && last !== null && last < 1) toast("모두 해냈어요! 🎉");
    last = p;
  }

  // ── 인쇄, 지우기
  function grow() { document.querySelectorAll("textarea").forEach(function (ta) { ta.style.height = "auto"; ta.style.height = ta.scrollHeight + 4 + "px"; }); }
  window.addEventListener("beforeprint", grow);
  $("r-print").addEventListener("click", function () { grow(); window.print(); });

  // ── 임시저장: 이 기기 + (로그인했으면) 내 계정 saves/{uid}/pages/results
  // 학생은 저장(덮어쓰기)만 해요. 저장본 지우기는 선생님(관리자)만 할 수 있어요.
  // 탐구 고급(pro/page.js)은 이 파일을 같이 쓰면서 window.withDesign을 먼저 만들어 둬요. 그러면 탐구 설계도 함께 저장하고 불러와요.
  //   { state(): 지금 설계 글자, ask(): 저장해도 되면 true, save(): 계정에 저장, load(): 계정에서 읽기, offer(결과 저장본, 설계 저장본, restore) }
  var duo = window.withDesign || null;
  var SDK = "https://www.gstatic.com/firebasejs/13.4.0/";
  var FORMS = ["results", "results-obs", "results-text"];
  var cloud = null; // { fs, ref }
  function snapshot() {
    // Firestore는 배열 안의 배열을 못 담아서 줄마다 {v: [...]}로 감싸요
    var data = { rows: rows.map(function (r) { return { v: r }; }), trials: trials, gtype: gtype, match: match, csv: JSON.stringify(store.get("csv", null)) };
    FORMS.forEach(function (k) { data["form_" + k.replace("-", "_")] = store.get("form:" + k, {}); });
    return data;
  }
  function restore(data) {
    if (!data) return;
    FORMS.forEach(function (k) { var v = data["form_" + k.replace("-", "_")]; if (v) store.set("form:" + k, v); });
    if (data.rows) store.set("rows", data.rows.map(function (r) { return r && r.v ? r.v : r; }));
    if (data.trials) store.set("trials", data.trials);
    if (data.gtype) store.set("gtype", data.gtype);
    store.set("match", data.match || "");
    if (data.csv) store.set("csv", JSON.parse(data.csv));
    location.reload();
  }
  function when(ms) {
    var d = new Date(ms), now = new Date();
    var t = d.toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit" });
    return d.toDateString() === now.toDateString() ? "오늘 " + t : (d.getMonth() + 1) + "월 " + d.getDate() + "일 " + t;
  }
  function showSaved() {
    var at = store.get("results:savedAt", 0), where = store.get("results:savedWhere", "");
    $("r-save-status").textContent = at ? "💾 마지막 임시저장: " + when(at) + (where === "cloud" ? " (내 계정에 저장됨 ☁️)" : " (이 기기에 저장됨)") : (cloud ? "☁️ 로그인되어 있어요. 임시저장하면 다른 기기에서도 이어 쓸 수 있어요." : "");
  }
  function state() { return JSON.stringify(snapshot()) + (duo ? duo.state() : ""); }
  function save() {
    if (duo && !duo.ask(!!cloud, checked)) return Promise.resolve();
    var at = Date.now(), data = snapshot();
    store.set("results:saved", { at: at, data: data });
    store.set("results:savedAt", at); store.set("results:savedWhere", "local");
    if (!cloud) { showSaved(); toast("이 기기에 임시저장했어요 💾"); return Promise.resolve(); }
    $("r-save").disabled = $("r-save-fab").disabled = true;
    var now = state();
    return Promise.all([cloud.save({ at: at, data: JSON.parse(JSON.stringify(data)) }), duo && duo.save()]).then(function () {
      store.set("results:savedWhere", "cloud"); asLoaded = now; showSaved(); toast("내 계정에 임시저장했어요 ☁️");
      document.dispatchEvent(new Event("report:saved"));
    }).catch(function (e) {
      console.warn(e); showSaved(); toast("계정 저장은 실패했지만 이 기기에는 저장했어요");
    }).then(function () { $("r-save").disabled = $("r-save-fab").disabled = false; });
  }
  // 다른 번호의 보고서로 넘어갈 때(assets/reports.js): 고친 내용이 있으면 계정에도 저장해요.
  // 계정에 있던 내용을 아직 확인하지 못했거나 불러올지 묻는 중이면 덮어쓰지 않아요. (이 기기에는 이미 저장돼 있어요)
  var asLoaded = state(), checked = false;
  // discard = true: 보고서를 지우는 중이라 저장하지 않고 나가요.
  window.reportSave = function (discard) {
    return !discard && checked && $("r-cloud").hidden && state() !== asLoaded ? save() : Promise.resolve();
  };
  $("r-save").addEventListener("click", save);
  $("r-save-fab").addEventListener("click", save);
  document.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); save(); }
  });

  // 계정 저장: 공통 assets/auth.js의 window.scienceCloud(users/{uid}/saves/results)를 먼저 쓰고,
  // 없으면 window.siteAuth로 직접 Firestore(saves/{uid}/pages/results)에 저장해요.
  function offer(v) {
    if (!v || !v.at || v.at <= store.get("results:savedAt", 0) || store.get("results:skipAt", 0) === v.at) { $("r-cloud").hidden = true; return; }
    $("r-cloud-msg").textContent = "☁️ 내 계정에 " + when(v.at) + "에 임시저장한 내용이 있어요. 불러올까요?";
    $("r-cloud").hidden = false;
    $("r-cloud-load").onclick = function () {
      store.set("results:savedAt", v.at); store.set("results:savedWhere", "cloud"); restore(v.data);
    };
    $("r-cloud-skip").onclick = function () { store.set("results:skipAt", v.at); $("r-cloud").hidden = true; };
  }
  function ready(c) {
    cloud = c; showSaved();
    if (c && duo) Promise.all([c.load(), duo.load()]).then(function (v) { duo.offer(v[0], v[1], restore); checked = true; }).catch(function (e) { console.warn(e); });
    else if (c) c.load().then(function (v) { offer(v); checked = true; }).catch(function (e) { console.warn(e); });
    else $("r-cloud").hidden = true;
  }
  function viaScienceCloud() {
    var sc = window.scienceCloud;
    if (!sc || !sc.user) return false;
    ready(sc.user() ? { save: function (o) { return sc.save(window.reportKey("results"), o); }, load: function () { return sc.load(window.reportKey("results")); } } : null);
    return true;
  }
  function viaSiteAuth(a) {
    if (viaScienceCloud()) return;
    if (!a || !a.app || !a.user || window.REPORT_NO > 1) { // 이 예전 자리에는 No.1만 있어요
      ready(null); return; }
    import(SDK + "firebase-firestore.js").then(function (fs) {
      var ref = fs.doc(fs.getFirestore(a.app), "saves", a.user.uid, "pages", "results");
      ready({
        save: function (o) { return fs.setDoc(ref, o); },
        load: function () { return fs.getDoc(ref).then(function (s) { return s.exists() ? s.data() : null; }); }
      });
    }).catch(function (e) { console.warn(e); ready(null); });
  }
  function hook() {
    if (viaScienceCloud()) return;
    if (window.siteAuth && window.siteAuth.ready) window.siteAuth.ready.then(viaSiteAuth, function () { ready(null); });
  }
  document.addEventListener("science:auth", hook);
  (function wait(n) {
    if (window.scienceCloud || (window.siteAuth && window.siteAuth.ready)) { hook(); return; }
    if (n > 0) setTimeout(function () { wait(n - 1); }, 300);
  })(30);
  showSaved();

  // ── 작성자: 로그인 정보(학년도·학번·이름)를 그대로 보여 줘요
  function showWho(p) {
    var el = $("r-who");
    if (!p || (!p.sid && !p.name)) { el.textContent = "🐣 로그인하면 학번과 이름이 나와요"; el.classList.add("none"); return; }
    el.textContent = "👤 " + [p.year ? p.year + "학년도" : "", p.sid, p.name].filter(Boolean).join(" ");
    el.classList.remove("none");
  }
  try { showWho(window.siteAuth && window.siteAuth.who ? window.siteAuth.who() : JSON.parse(localStorage.getItem("science:who") || "null")); } catch (e) { showWho(null); }
  document.addEventListener("science:auth", function (e) { showWho(e.detail); });
  (function waitWho(n) {
    if (window.siteAuth && window.siteAuth.ready) { window.siteAuth.ready.then(function (a) { showWho(a && a.profile); }); return; }
    if (n > 0) setTimeout(function () { waitWho(n - 1); }, 300);
  })(30);

  drawTable(); drawChart(); check();
})();
