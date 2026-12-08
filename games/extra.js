// 과학 게임 추가편: 상태 변화 실험실, 전기 회로 퍼즐, 스피드 퀴즈
(function () {
  var $ = function (id) { return document.getElementById(id); };
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  /* ───────── 🧪 상태 변화 실험실 ───────── */
  var STATES = [
    { name: "얼음", kind: "고체", emoji: "🧊" },
    { name: "물", kind: "액체", emoji: "💧" },
    { name: "수증기", kind: "기체", emoji: "💨" }
  ];
  var CHANGE = { "0-1": "융해", "1-0": "응고", "1-2": "기화", "2-1": "응결" };
  var CHANGE_TIP = {
    "융해": "고체가 녹아서 액체가 되는 변화예요.",
    "응고": "액체가 얼어서 고체가 되는 변화예요.",
    "기화": "액체가 기체로 바뀌는 변화예요. 끓음과 증발이 있어요.",
    "응결": "기체가 차가워져 액체로 바뀌는 변화예요. 컵 바깥에 맺히는 물방울!"
  };
  var cv = $("lab-canvas"), cx = cv.getContext("2d"), W = cv.width, H = cv.height;
  var temp = 20, st = 1, parts = [], N = 36;
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  function stateOf(t) { return t < 0 ? 0 : t < 100 ? 1 : 2; }
  (function initParts() {
    var cols = 6, gap = 26, x0 = W / 2 - (cols - 1) * gap / 2, y0 = H - 30 - 5 * gap;
    for (var i = 0; i < N; i++) {
      var hx = x0 + (i % cols) * gap, hy = y0 + Math.floor(i / cols) * gap;
      parts.push({ hx: hx, hy: hy, x: hx, y: hy, vx: Math.random() - .5, vy: Math.random() - .5 });
    }
  })();
  function step() {
    var s = st, speed = s === 0 ? 0 : s === 1 ? .6 + temp / 100 : 1.8 + (temp - 100) / 15;
    parts.forEach(function (p) {
      if (s === 0) {
        var amp = 1 + (temp + 30) / 12;
        p.x += (p.hx - p.x) * .3 + (Math.random() - .5) * amp * .6;
        p.y += (p.hy - p.y) * .3 + (Math.random() - .5) * amp * .6;
        return;
      }
      p.vx += (Math.random() - .5) * .4; p.vy += (Math.random() - .5) * .4 + (s === 1 ? .05 : 0);
      var v = Math.hypot(p.vx, p.vy) || 1; p.vx = p.vx / v * speed; p.vy = p.vy / v * speed;
      p.x += p.vx; p.y += p.vy;
      var top = s === 1 ? H * .45 : 12;
      if (p.x < 12) { p.x = 12; p.vx = Math.abs(p.vx); } if (p.x > W - 12) { p.x = W - 12; p.vx = -Math.abs(p.vx); }
      if (p.y < top) { p.y = top; p.vy = Math.abs(p.vy); } if (p.y > H - 12) { p.y = H - 12; p.vy = -Math.abs(p.vy); }
    });
  }
  function draw() {
    cx.clearRect(0, 0, W, H);
    var bg = st === 0 ? "#e7f5ff" : st === 1 ? "#d0ebff" : "#fff4e6";
    cx.fillStyle = bg; cx.fillRect(0, 0, W, H);
    if (st === 1) { cx.fillStyle = "#a5d8ff"; cx.fillRect(0, H * .42, W, H * .58); }
    var col = st === 0 ? "#4dabf7" : st === 1 ? "#1c7ed6" : "#f59f00";
    parts.forEach(function (p) {
      cx.beginPath(); cx.arc(p.x, p.y, 9, 0, Math.PI * 2); cx.fillStyle = col; cx.fill();
      cx.beginPath(); cx.arc(p.x - 3, p.y - 3, 3, 0, Math.PI * 2); cx.fillStyle = "rgba(255,255,255,.7)"; cx.fill();
    });
  }
  function loop() { step(); draw(); if (!reduce) requestAnimationFrame(loop); }
  if (reduce) { setInterval(function () { step(); draw(); }, 120); } else loop();

  var mission, labS, labN, labLock, labBest = store.get("labBest", 0), LAB_TOTAL = 6;
  function showTemp() {
    var s = STATES[st];
    $("lab-temp").textContent = temp + "℃";
    $("lab-state").textContent = s.emoji + " " + s.name + " (" + s.kind + ")";
    var th = $("lab-thermo"); th.style.setProperty("--lvl", ((temp + 30) / 160 * 100) + "%");
  }
  function newMission() {
    var opts = [[0, 1], [1, 0], [1, 2], [2, 1]].filter(function (m) { return m[0] === st; });
    var m = opts[Math.floor(Math.random() * opts.length)];
    mission = { from: m[0], to: m[1] };
    $("lab-mission").textContent = "🎯 미션 " + (labN + 1) + ": 지금은 " + STATES[m[0]].name + "! " + STATES[m[1]].name + "(" + STATES[m[1]].kind + ")" + (m[1] === 0 ? "으로" : "로") + " 바꿔 보세요.";
    $("lab-ask").hidden = true; $("lab-f").textContent = ""; labLock = false; $("lab-temp-in").disabled = false;
  }
  function labStart() {
    labS = 0; labN = 0; $("lab-s").textContent = 0; $("lab-best").textContent = labBest; $("lab-again").hidden = true;
    newMission();
  }
  $("lab-temp-in").addEventListener("input", function () {
    temp = +this.value; var ns = stateOf(temp);
    if (ns !== st) { st = ns; }
    showTemp();
    if (!labLock && mission && st === mission.to) {
      labLock = true; this.disabled = true;
      $("lab-mission").textContent = "✨ 성공! " + STATES[mission.from].name + " → " + STATES[mission.to].name;
      var ans = CHANGE[mission.from + "-" + mission.to];
      $("lab-ask").hidden = false;
      $("lab-choices").innerHTML = shuffle(["융해", "응고", "기화", "응결"]).map(function (c) { return '<button class="btn ghost" data-c="' + c + '">' + c + "</button>"; }).join("");
      $("lab-choices").dataset.ans = ans;
    }
  });
  $("lab-choices").addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b || $("lab-choices").dataset.done === "1") return;
    $("lab-choices").dataset.done = "1";
    var ans = this.dataset.ans, ok = b.dataset.c === ans;
    if (ok) labS++;
    $("lab-s").textContent = labS;
    this.querySelectorAll("button").forEach(function (x) { x.disabled = true; if (x.dataset.c === ans) x.classList.add("right"); else if (x === b) x.classList.add("wrong"); });
    $("lab-f").textContent = (ok ? "🎉 정답! " : "😅 정답은 '" + ans + "'. ") + CHANGE_TIP[ans];
    setTimeout(function () {
      $("lab-choices").dataset.done = "";
      labN++;
      if (labN < LAB_TOTAL) return newMission();
      if (labS > labBest) { labBest = labS; store.set("labBest", labBest); }
      $("lab-best").textContent = labBest; $("lab-ask").hidden = true; $("lab-temp-in").disabled = false;
      $("lab-mission").textContent = labS === LAB_TOTAL ? "🏆 미션 모두 성공! 상태 변화 박사 병아리!" : "끝! " + LAB_TOTAL + "개 중 " + labS + "개 맞혔어요 🐥 온도는 계속 바꿔 볼 수 있어요.";
      $("lab-again").hidden = false; mission = null;
    }, 2200);
  });
  $("lab-again").addEventListener("click", labStart);
  showTemp(); labStart();

  /* ───────── 🔌 전기 회로 퍼즐 ───────── */
  // 방향 비트: 위 1, 오른쪽 2, 아래 4, 왼쪽 8
  var DIRS = [[1, 0, -1, 4], [2, 1, 0, 8], [4, 0, 1, 1], [8, -1, 0, 2]]; // [비트, dx, dy, 반대 비트]
  var SYM = { "─": ["w", 10], "│": ["w", 5], "┌": ["w", 6], "┐": ["w", 12], "└": ["w", 3], "┘": ["w", 9], "├": ["w", 7], "┤": ["w", 13], "┬": ["w", 14], "┴": ["w", 11],
    "B": ["bat", 10], "L": ["bulb", 10], "l": ["bulb", 5], "S": ["sw", 10], ".": ["x", 0] };
  var LEVELS = [
    { title: "전구 1개 켜기", tip: "전지 → 전선 → 전구 → 전선 → 전지, 끊어진 곳 없이 한 바퀴 이어져야 전구가 켜져요.",
      map: ["┌─L─┐", "│...│", "└─B─┘"] },
    { title: "스위치 달기", tip: "스위치를 눌러 닫아야(연결해야) 전기가 흘러요. 스위치는 회로를 끊었다 이었다 해요.",
      map: ["┌─L─┐", "│...│", "└B─S┘"] },
    { title: "전구 2개 한 줄로 (직렬)", tip: "전구를 한 줄로 이으면 전기가 지나가는 길이 하나뿐이에요. 직렬연결은 전구가 조금 어두워요.",
      map: ["┌L─L┐", "│...│", "└─B─┘"] },
    { title: "전구 2개 나란히 (병렬)", tip: "전구를 여러 갈래 길에 나누어 이으면 병렬연결이에요. 한 전구가 꺼져도 다른 전구는 켜져 있어요.",
      map: ["┌─L─┐", "├─L─┤", "│...│", "└─B─┘"] },
    { title: "병렬 + 스위치", tip: "전지 바로 옆의 스위치는 두 갈래 길 모두를 한꺼번에 끊고 이어요.",
      map: ["┌─L─┐", "├─L─┤", "│...│", "└BS─┘"] }
  ];
  var lvI = store.get("circuitLevel", 0), grid, gw, gh, solved;
  function rot(m) { return ((m << 1) | (m >> 3)) & 15; }
  function buildLevel() {
    var lv = LEVELS[lvI]; gh = lv.map.length; gw = lv.map[0].length; solved = false;
    var deco = [6, 12, 3, 9, 10, 5, 7, 14];
    grid = [];
    lv.map.forEach(function (row, y) {
      Array.prototype.forEach.call(row, function (ch, x) {
        var d = SYM[ch], t = { x: x, y: y, type: d[0], m: d[1], on: false };
        if (t.type === "x") { t.type = "w"; t.m = deco[Math.floor(Math.random() * deco.length)]; }
        if (t.type === "w") { var r = Math.floor(Math.random() * 4); for (var k = 0; k < r; k++) t.m = rot(t.m); }
        grid.push(t);
      });
    });
    if (evalCircuit().win) return buildLevel(); // 섞었는데 이미 풀려 있으면 다시
    $("cir-title").textContent = "단계 " + (lvI + 1) + " / " + LEVELS.length + " · " + lv.title;
    $("cir-tip").textContent = "💡 " + lv.tip;
    $("cir-board").style.gridTemplateColumns = "repeat(" + gw + ", 1fr)";
    $("cir-prev").disabled = lvI === 0; $("cir-next").disabled = lvI === LEVELS.length - 1 || lvI >= store.get("circuitMax", 0);
    render();
  }
  function at(x, y) { return x < 0 || y < 0 || x >= gw || y >= gh ? null : grid[y * gw + x]; }
  // 두 단자 부품(전지, 전구, 스위치)은 양쪽 끝을 서로 다른 점으로 봐요.
  function nodeId(t, bit) {
    if (t.type === "w") return t.y * gw + t.x + ":a";
    var first = t.m === 10 ? 8 : 1; // 가로면 왼쪽, 세로면 위쪽이 a
    return t.y * gw + t.x + (bit === first ? ":a" : ":b");
  }
  function evalCircuit() {
    var adj = {};
    function link(a, b, tag) { (adj[a] = adj[a] || []).push([b, tag]); (adj[b] = adj[b] || []).push([a, tag]); }
    grid.forEach(function (t) {
      DIRS.forEach(function (d) {
        if (!(t.m & d[0])) return;
        var n = at(t.x + d[1], t.y + d[2]);
        if (n && (n.m & d[3])) link(nodeId(t, d[0]), nodeId(n, d[3]), "wire");
      });
      var id = t.y * gw + t.x;
      if (t.type === "bulb") link(id + ":a", id + ":b", "bulb" + id);
      if (t.type === "sw" && t.on) link(id + ":a", id + ":b", "wire");
    });
    function reach(from, skip) {
      var seen = {}, q = [from]; seen[from] = 1;
      while (q.length) { var c = q.shift(); (adj[c] || []).forEach(function (e) { if (skip(e[1]) || seen[e[0]]) return; seen[e[0]] = 1; q.push(e[0]); }); }
      return seen;
    }
    var bat = grid.filter(function (t) { return t.type === "bat"; })[0], bid = bat.y * gw + bat.x;
    var plus = bid + ":a", minus = bid + ":b";
    var shortC = !!reach(plus, function (tag) { return tag !== "wire"; })[minus];
    var bulbs = grid.filter(function (t) { return t.type === "bulb"; }), lit = 0;
    bulbs.forEach(function (b) {
      var id = b.y * gw + b.x, own = "bulb" + id;
      var fromP = reach(plus, function (tag) { return tag === own; });
      var fromM = reach(minus, function (tag) { return tag === own; });
      b.lit = !shortC && ((fromP[id + ":a"] && fromM[id + ":b"]) || (fromP[id + ":b"] && fromM[id + ":a"])) ? true : false;
      if (b.lit) lit++;
    });
    var powered = reach(plus, function () { return false; });
    grid.forEach(function (t) { t.hot = t.type === "w" && !!powered[nodeId(t, 1)] && lit > 0; });
    return { win: !shortC && lit === bulbs.length, shortC: shortC, lit: lit, total: bulbs.length };
  }
  function svgFor(t) {
    var segs = { 1: "M50 50V0", 2: "M50 50H100", 4: "M50 50V100", 8: "M50 50H0" }, p = "";
    DIRS.forEach(function (d) { if (t.m & d[0]) p += segs[d[0]]; });
    var col = t.hot ? "#f08c00" : "#8a7a3c";
    var body = '<path d="' + p + '" stroke="' + col + '" stroke-width="12" stroke-linecap="round" fill="none"/>';
    if (t.type === "w" && t.m) body += '<circle cx="50" cy="50" r="7" fill="' + col + '"/>';
    return '<svg viewBox="0 0 100 100" aria-hidden="true">' + body + "</svg>";
  }
  function render() {
    var r = evalCircuit();
    $("cir-board").innerHTML = grid.map(function (t, i) {
      var inner = svgFor(t), label = "전선", cls = "cell " + t.type;
      if (t.type === "bat") { inner += '<span class="dev bat"><b>+</b>🔋<b>−</b></span>'; label = "전지"; }
      if (t.type === "bulb") { inner += '<span class="dev">💡</span>'; label = t.lit ? "켜진 전구" : "꺼진 전구"; if (t.lit) cls += " lit"; }
      if (t.type === "sw") { inner += '<span class="dev sw">' + (t.on ? "🟢" : "⭕") + "</span>"; label = t.on ? "닫힌 스위치" : "열린 스위치"; if (!t.on) inner = inner.replace(/<path[^>]*>/, '<path d="M0 50H30M70 50H100" stroke="#8a7a3c" stroke-width="12" stroke-linecap="round"/><path d="M30 50L66 26" stroke="#8a7a3c" stroke-width="8" stroke-linecap="round"/>'); }
      var fixed = t.type === "bat" || t.type === "bulb";
      return '<button class="' + cls + '" data-i="' + i + '"' + (fixed ? ' tabindex="-1"' : "") + ' aria-label="' + label + '">' + inner + "</button>";
    }).join("");
    var msg;
    if (r.shortC) msg = "⚠️ 합선! 전구를 거치지 않고 전지의 +극과 −극이 바로 이어졌어요. 위험해요!";
    else if (r.win) msg = r.total > 1 ? "🎉 전구 " + r.total + "개가 모두 켜졌어요!" : "🎉 전구가 켜졌어요!";
    else msg = "전선 칸을 눌러 돌려 보세요. 켜진 전구 " + r.lit + " / " + r.total;
    $("cir-f").textContent = msg;
    $("cir-board").classList.toggle("short", r.shortC);
    if (r.win && !solved) {
      solved = true;
      var mx = Math.max(store.get("circuitMax", 0), Math.min(lvI + 1, LEVELS.length - 1));
      store.set("circuitMax", mx);
      $("cir-next").disabled = lvI === LEVELS.length - 1;
      toast(lvI === LEVELS.length - 1 ? "🏆 모든 단계 성공! 전기 박사 병아리!" : "🎉 성공! 다음 단계로 가 볼까요?");
    }
  }
  $("cir-board").addEventListener("click", function (e) {
    var c = e.target.closest(".cell"); if (!c) return;
    var t = grid[+c.dataset.i];
    if (t.type === "w") t.m = rot(t.m);
    else if (t.type === "sw") t.on = !t.on;
    else return;
    render();
    var again = $("cir-board").querySelector('[data-i="' + c.dataset.i + '"]'); if (again) again.focus();
  });
  $("cir-prev").addEventListener("click", function () { if (lvI > 0) { lvI--; store.set("circuitLevel", lvI); buildLevel(); } });
  $("cir-next").addEventListener("click", function () { if (lvI < LEVELS.length - 1) { lvI++; store.set("circuitLevel", lvI); buildLevel(); } });
  $("cir-again").addEventListener("click", buildLevel);
  if (lvI >= LEVELS.length) lvI = 0;
  buildLevel();

  /* ───────── ⏱️ 스피드 퀴즈 ───────── */
  var QS = [
    ["물이 얼음으로 바뀌는 변화는?", ["응고", "융해", "기화", "응결"]],
    ["식물이 빛을 받아 양분을 만드는 것은?", ["광합성", "호흡", "증산 작용", "소화"]],
    ["곤충의 다리는 몇 개?", ["6개", "4개", "8개", "10개"]],
    ["지구가 스스로 한 바퀴 도는 것은?", ["자전", "공전", "회전", "월식"]],
    ["달이 지구 둘레를 도는 데 걸리는 시간은 약?", ["한 달", "하루", "일주일", "1년"]],
    ["전기가 잘 통하는 물질은?", ["구리", "고무", "나무", "유리"]],
    ["자석에 붙는 물체는?", ["철 클립", "알루미늄 캔", "플라스틱 자", "종이컵"]],
    ["산성 용액에서 푸른 리트머스 종이는 무슨 색?", ["붉은색", "푸른색", "노란색", "변하지 않음"]],
    ["태양계에서 가장 큰 행성은?", ["목성", "토성", "지구", "화성"]],
    ["태양에서 가장 가까운 행성은?", ["수성", "금성", "지구", "화성"]],
    ["소리가 전달되지 않는 곳은?", ["진공", "물속", "공기 중", "철 막대"]],
    ["사람 몸에서 혈액을 온몸으로 보내는 기관은?", ["심장", "폐", "위", "콩팥"]],
    ["숨을 쉴 때 산소를 받아들이는 기관은?", ["폐", "심장", "간", "작은창자"]],
    ["빛이 물과 공기의 경계에서 꺾이는 현상은?", ["굴절", "반사", "직진", "분산"]],
    ["거울에 빛이 부딪혀 되돌아 나오는 현상은?", ["반사", "굴절", "흡수", "산란"]],
    ["물체의 움직임을 방해하는 힘은?", ["마찰력", "중력", "자기력", "부력"]],
    ["지구가 물체를 끌어당기는 힘은?", ["중력", "마찰력", "탄성력", "전기력"]],
    ["옛날 생물의 몸이나 흔적이 돌에 남은 것은?", ["화석", "지층", "광물", "퇴적물"]],
    ["화산이 폭발할 때 흘러나오는 뜨거운 액체는?", ["용암", "화산재", "마그마 가스", "지하수"]],
    ["바닷물이 증발하면 남는 것은?", ["소금", "설탕", "모래", "얼음"]],
    ["씨가 싹 트는 데 꼭 필요한 것은?", ["물과 알맞은 온도", "흙과 비료", "햇빛과 바람", "어둠"]],
    ["번개가 친 뒤 천둥이 늦게 들리는 까닭은?", ["빛이 소리보다 빨라서", "소리가 빛보다 빨라서", "천둥이 멀어서 작아서", "구름이 소리를 막아서"]],
    ["물의 끓는점은? (1기압)", ["100℃", "0℃", "50℃", "212℃"]],
    ["얼음이 녹는 온도는?", ["0℃", "100℃", "10℃", "-10℃"]],
    ["공기 중 가장 많은 기체는?", ["질소", "산소", "이산화 탄소", "수소"]],
    ["물체를 태울 때 꼭 필요한 기체는?", ["산소", "질소", "헬륨", "이산화 탄소"]],
    ["불을 끄는 방법이 아닌 것은?", ["산소를 더 넣는다", "탈 물질을 없앤다", "온도를 낮춘다", "공기를 막는다"]],
    ["달이 스스로 빛나지 않는데 밝게 보이는 까닭은?", ["햇빛을 반사해서", "불타고 있어서", "별빛을 모아서", "전기가 있어서"]],
    ["나비의 한살이 순서는?", ["알→애벌레→번데기→어른벌레", "알→번데기→애벌레→어른벌레", "애벌레→알→번데기→어른벌레", "알→어른벌레→번데기→애벌레"]],
    ["용액의 진하기를 알아볼 때 쓸 수 있는 것은?", ["메추리알이 뜨는 정도", "용액의 냄새", "컵의 크기", "용액의 온도만"]],
    ["생물의 몸을 이루는 가장 작은 기본 단위는?", ["세포", "기관", "조직", "뼈"]],
    ["낮과 밤이 생기는 까닭은?", ["지구의 자전", "지구의 공전", "달의 공전", "태양의 자전"]],
    ["계절이 바뀌는 까닭과 관계 깊은 것은?", ["지구 자전축의 기울기와 공전", "달의 모양 변화", "구름의 양", "바닷물의 높이"]],
    ["열이 금속 막대를 따라 이동하는 방법은?", ["전도", "대류", "복사", "증발"]]
  ];
  var spQ, spI, spS, spTime, spTimer, spLock, spBest = store.get("speedBest", 0);
  function spStop() { clearInterval(spTimer); spTimer = null; }
  function spStart() {
    spStop(); spQ = shuffle(QS); spI = 0; spS = 0; spTime = 60; spLock = false;
    $("sp-s").textContent = 0; $("sp-t").textContent = 60; $("sp-best").textContent = spBest;
    $("sp-start").hidden = true; $("sp-play").hidden = false; $("sp-f").textContent = "";
    $("sp-bar").style.width = "100%";
    spShow();
    spTimer = setInterval(function () {
      spTime--; $("sp-t").textContent = spTime; $("sp-bar").style.width = (spTime / 60 * 100) + "%";
      if (spTime <= 0) spEnd();
    }, 1000);
  }
  function spShow() {
    if (spI >= spQ.length) { spQ = shuffle(QS); spI = 0; }
    var q = spQ[spI]; spLock = false;
    $("sp-q").textContent = q[0];
    $("sp-choices").innerHTML = shuffle(q[1]).map(function (c) { return '<button class="choice" data-c="' + esc(c) + '">' + esc(c) + "</button>"; }).join("");
  }
  $("sp-choices").addEventListener("click", function (e) {
    var b = e.target.closest(".choice"); if (!b || spLock || !spTimer) return; spLock = true;
    var ans = spQ[spI][1][0], ok = b.dataset.c === ans;
    if (ok) { spS++; $("sp-s").textContent = spS; }
    this.querySelectorAll(".choice").forEach(function (x) { if (x.dataset.c === ans) x.classList.add("right"); else if (x === b) x.classList.add("wrong"); });
    $("sp-f").textContent = ok ? "🎉 정답!" : "😅 정답: " + ans;
    setTimeout(function () { if (!spTimer) return; spI++; $("sp-f").textContent = ""; spShow(); }, ok ? 450 : 1100);
  });
  function spEnd() {
    spStop();
    var newBest = spS > spBest; if (newBest) { spBest = spS; store.set("speedBest", spBest); }
    $("sp-best").textContent = spBest; $("sp-play").hidden = true; $("sp-start").hidden = false;
    $("sp-result").textContent = "⏰ 끝! 60초 동안 " + spS + "문제 맞혔어요" + (newBest ? " · 🏆 최고 기록!" : " 🐥");
    $("sp-go").textContent = "다시 도전 🔁";
  }
  $("sp-go").addEventListener("click", spStart);
  // 다른 탭으로 가면 타이머를 멈춰요
  document.querySelectorAll(".tab").forEach(function (t) {
    t.addEventListener("click", function () { if (t.dataset.tab !== "speed" && spTimer) { spEnd(); $("sp-result").textContent = "다른 게임으로 가서 멈췄어요. 다시 도전해 봐요!"; } });
  });
})();
