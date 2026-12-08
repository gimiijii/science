(function () {
  var list = store.get("discomforts", []);
  var form = document.getElementById("dform");
  var box = document.getElementById("d-list");
  var filter = document.getElementById("d-filter");
  var faces = { 1: "😐", 2: "😣", 3: "😫" };
  function draw() {
    var f = filter.value;
    var items = list.filter(function (d) { return !f || d.place === f; });
    document.getElementById("d-count").textContent = "(" + items.length + "개)";
    if (!items.length) { box.innerHTML = '<p class="empty"><span class="e">🐣</span>아직 기록이 없어요. 첫 불편함을 적어 보세요!</p>'; return; }
    box.innerHTML = items.map(function (d) {
      return '<article class="note"><button class="del" data-id="' + d.id + '" aria-label="지우기">✖</button>' +
        "<h3>" + faces[d.level] + " " + esc(d.title) + "</h3>" +
        '<p class="meta"><span class="tag">' + esc(d.place) + "</span>" + esc(d.date) + "</p>" +
        (d.why ? "<p><b>왜?</b> " + esc(d.why) + "</p>" : "") +
        (d.idea ? "<p><b>아이디어</b> " + esc(d.idea) + "</p>" : "") +
        '<p class="no-print"><a href="../design/index.html?q=' + encodeURIComponent(d.title) + '">→ 이걸로 탐구 설계하기</a></p></article>';
    }).join("");
  }
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var fd = new FormData(form);
    list.unshift({ id: Date.now(), title: fd.get("title").trim(), place: fd.get("place"), why: fd.get("why").trim(), idea: fd.get("idea").trim(), level: fd.get("level"), date: new Date().toLocaleDateString("ko-KR") });
    store.set("discomforts", list);
    form.reset(); draw(); toast("기록했어요! 🐥");
  });
  box.addEventListener("click", function (e) {
    var b = e.target.closest(".del"); if (!b) return;
    if (!confirm("이 기록을 지울까요?")) return;
    list = list.filter(function (d) { return String(d.id) !== b.dataset.id; });
    store.set("discomforts", list); draw();
  });
  filter.addEventListener("change", draw);
  draw();
})();
