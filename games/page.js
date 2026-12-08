(function () {
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  // 탭
  document.querySelectorAll(".tab").forEach(function (t) {
    t.addEventListener("click", function () {
      document.querySelectorAll(".tab").forEach(function (x) {
        x.setAttribute("aria-selected", x === t);
        document.getElementById("tab-" + x.dataset.tab).hidden = x !== t;
      });
    });
  });

  // OX 퀴즈
  var OX = [
    ["물은 100℃에서 끓는다. (1기압일 때)", 1, "맞아요! 1기압에서 물은 100℃에서 끓어요."],
    ["소리는 진공(공기가 없는 곳)에서도 전달된다.", 0, "소리는 물질이 있어야 전달돼서 진공에서는 들리지 않아요."],
    ["식물은 광합성으로 산소를 만든다.", 1, "맞아요! 빛을 받아 양분과 산소를 만들어요."],
    ["자석의 같은 극끼리는 서로 끌어당긴다.", 0, "같은 극끼리는 밀어내고, 다른 극끼리 끌어당겨요."],
    ["달은 스스로 빛을 낸다.", 0, "달은 햇빛을 반사해서 밝게 보여요."],
    ["얼음이 녹아 물이 되는 것은 상태 변화이다.", 1, "맞아요! 고체가 액체로 바뀌는 '융해'예요."],
    ["지구는 태양 주위를 1년에 한 바퀴 돈다.", 1, "맞아요! 이것을 공전이라고 해요."],
    ["빛은 소리보다 느리다.", 0, "빛이 훨씬 빨라요. 그래서 번개가 먼저 보이고 천둥이 나중에 들려요."],
    ["사람의 심장은 혈액을 온몸으로 보낸다.", 1, "맞아요! 심장은 펌프 역할을 해요."],
    ["금속은 대부분 전기가 잘 통한다.", 1, "맞아요! 그래서 전선 속에 구리를 써요."],
    ["무거운 물체가 가벼운 물체보다 항상 더 빨리 떨어진다.", 0, "공기 저항이 없다면 무게와 상관없이 똑같이 떨어져요."],
    ["물은 얼면 부피가 커진다.", 1, "맞아요! 그래서 물병을 얼리면 빵빵해져요."],
    ["곤충의 다리는 8개이다.", 0, "곤충의 다리는 6개예요. 다리가 8개인 건 거미예요."],
    ["산성 용액에 푸른 리트머스 종이를 넣으면 붉게 변한다.", 1, "맞아요! 산성은 푸른 리트머스를 붉게 바꿔요."],
    ["그림자는 빛이 물체를 통과해서 생긴다.", 0, "빛이 물체에 막혀서 생겨요."],
    ["공기는 무게가 없다.", 0, "공기도 무게가 있어요! 공기를 넣은 공은 더 무거워요."]
  ];
  var oxQs, oxI, oxS, oxLock, oxBest = store.get("oxBest", 0);
  var $ = function (id) { return document.getElementById(id); };
  function oxStart() { oxQs = shuffle(OX).slice(0, 10); oxI = 0; oxS = 0; $("ox-again").hidden = true; document.querySelector(".ox").hidden = false; oxShow(); }
  function oxShow() { oxLock = false; $("ox-n").textContent = oxI + 1; $("ox-s").textContent = oxS; $("ox-best").textContent = oxBest; $("ox-q").textContent = oxQs[oxI][0]; $("ox-f").textContent = ""; }
  document.querySelectorAll(".ox button").forEach(function (b) {
    b.addEventListener("click", function () {
      if (oxLock) return; oxLock = true;
      var q = oxQs[oxI], right = +b.dataset.a === q[1];
      if (right) oxS++;
      $("ox-s").textContent = oxS;
      $("ox-f").textContent = (right ? "🎉 정답! " : "😅 아쉬워요. ") + q[2];
      setTimeout(function () {
        oxI++;
        if (oxI < oxQs.length) return oxShow();
        if (oxS > oxBest) { oxBest = oxS; store.set("oxBest", oxBest); }
        $("ox-q").textContent = oxS === 10 ? "🏆 만점! 과학 천재 병아리!" : "끝! 10문제 중 " + oxS + "개 맞혔어요 🐥";
        $("ox-best").textContent = oxBest;
        document.querySelector(".ox").hidden = true; $("ox-again").hidden = false;
      }, 1700);
    });
  });
  $("ox-again").addEventListener("click", oxStart);
  oxStart();

  // 짝 맞추기
  var PAIRS = [
    ["광합성", "빛으로 양분 만들기"], ["증발", "액체가 기체로"], ["응결", "기체가 액체로"], ["중력", "지구가 당기는 힘"],
    ["마찰력", "움직임을 방해하는 힘"], ["화석", "옛 생물의 흔적"], ["공전", "다른 천체 둘레를 돎"], ["자전", "스스로 팽이처럼 돎"],
    ["세포", "생물의 기본 단위"], ["용해", "물질이 녹아 섞임"], ["전도", "열이 고체를 타고 이동"], ["굴절", "빛이 꺾임"]
  ];
  var memOpen, memLock, memT, memP, memBest = store.get("memBest", null);
  function memStart() {
    var picks = shuffle(PAIRS).slice(0, 8), cards = [];
    picks.forEach(function (p, i) { cards.push({ k: i, t: p[0] }, { k: i, t: p[1] }); });
    cards = shuffle(cards);
    memOpen = []; memLock = false; memT = 0; memP = 0;
    $("mem-t").textContent = 0; $("mem-p").textContent = 0; $("mem-best").textContent = memBest || "-";
    $("mem-board").innerHTML = cards.map(function (c) { return '<button class="card back" data-k="' + c.k + '" aria-label="카드"><span>' + esc(c.t) + "</span></button>"; }).join("");
  }
  $("mem-board").addEventListener("click", function (e) {
    var c = e.target.closest(".card");
    if (!c || memLock || !c.classList.contains("back")) return;
    c.classList.remove("back"); c.classList.add("open"); c.setAttribute("aria-label", c.textContent);
    memOpen.push(c);
    if (memOpen.length < 2) return;
    memT++; $("mem-t").textContent = memT;
    var a = memOpen[0], b = memOpen[1]; memOpen = [];
    if (a.dataset.k === b.dataset.k) {
      a.classList.add("done"); b.classList.add("done"); memP++; $("mem-p").textContent = memP;
      if (memP === 8) {
        if (!memBest || memT < memBest) { memBest = memT; store.set("memBest", memBest); $("mem-best").textContent = memBest; }
        toast("🎉 " + memT + "번 만에 다 찾았어요!");
      }
    } else {
      memLock = true;
      setTimeout(function () { [a, b].forEach(function (x) { x.classList.remove("open"); x.classList.add("back"); x.setAttribute("aria-label", "카드"); }); memLock = false; }, 1000);
    }
  });
  $("mem-again").addEventListener("click", memStart);
  memStart();

  // 분류 게임
  var SETS = [
    { bins: ["고체 🧊", "액체 💧", "기체 💨"], items: [["돌", 0], ["얼음", 0], ["연필", 0], ["물", 1], ["우유", 1], ["식용유", 1], ["수증기", 2], ["산소", 2], ["이산화 탄소", 2]] },
    { bins: ["동물 🐾", "식물 🌱"], items: [["개구리", 0], ["고래", 0], ["나비", 0], ["참새", 0], ["민들레", 1], ["소나무", 1], ["선인장", 1], ["벼", 1]] },
    { bins: ["전기가 통해요 ⚡", "전기가 안 통해요 🚫"], items: [["철 못", 0], ["알루미늄 포일", 0], ["구리선", 0], ["클립", 0], ["고무줄", 1], ["나무젓가락", 1], ["유리컵", 1], ["플라스틱 자", 1]] },
    { bins: ["산성 🍋", "염기성 🧼"], items: [["식초", 0], ["레몬즙", 0], ["탄산수", 0], ["비눗물", 1], ["베이킹소다 물", 1], ["석회수", 1]] }
  ];
  var setI = -1, picked = null, sortS, sortLeft;
  function sortStart() {
    setI = (setI + 1) % SETS.length;
    var s = SETS[setI]; picked = null; sortS = 0; sortLeft = s.items.length;
    $("sort-s").textContent = 0; $("sort-total").textContent = s.items.length;
    $("sort-guide").textContent = "낱말을 하나 누르고, 알맞은 바구니를 누르세요!";
    $("sort-items").innerHTML = shuffle(s.items).map(function (it) { return '<button class="sort-item" data-b="' + it[1] + '">' + esc(it[0]) + "</button>"; }).join("");
    $("sort-bins").innerHTML = s.bins.map(function (b, i) { return '<div class="bin" role="button" tabindex="0" data-i="' + i + '"><h3>' + b + "</h3></div>"; }).join("");
  }
  $("sort-items").addEventListener("click", function (e) {
    var it = e.target.closest(".sort-item"); if (!it) return;
    document.querySelectorAll(".sort-item").forEach(function (x) { x.classList.toggle("picked", x === it); });
    picked = it;
  });
  function drop(bin) {
    if (!picked) { toast("먼저 낱말을 골라 주세요 🐥"); return; }
    var ok = picked.dataset.b === bin.dataset.i;
    if (ok) sortS++;
    var g = document.createElement("span"); g.className = "got " + (ok ? "ok" : "no"); g.textContent = (ok ? "✔ " : "✖ ") + picked.textContent;
    bin.appendChild(g); picked.remove(); picked = null; sortLeft--;
    $("sort-s").textContent = sortS;
    if (!sortLeft) $("sort-guide").textContent = sortS === SETS[setI].items.length ? "🏆 모두 맞혔어요! 다른 문제도 도전해 봐요." : "끝! 빨간 낱말은 어디로 가야 했을지 다시 생각해 봐요.";
  }
  $("sort-bins").addEventListener("click", function (e) { var b = e.target.closest(".bin"); if (b) drop(b); });
  $("sort-bins").addEventListener("keydown", function (e) { var b = e.target.closest(".bin"); if (b && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); drop(b); } });
  $("sort-again").addEventListener("click", sortStart);
  sortStart();
})();
