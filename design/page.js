(function () {
  var f = document.getElementById("design");
  var q = new URLSearchParams(location.search).get("q");
  if (q && !f.question.value) {
    f.question.value = '"' + q + '" 문제를 해결하려면 무엇이 달라져야 할까?';
    f.dispatchEvent(new Event("input"));
    toast("불편함 기록을 가져왔어요 🐥");
  }
  var safe = store.get("safety", []);
  document.querySelectorAll("#safety input").forEach(function (c) {
    c.checked = safe.indexOf(c.id) >= 0;
    c.addEventListener("change", function () {
      store.set("safety", [].filter.call(document.querySelectorAll("#safety input"), function (x) { return x.checked; }).map(function (x) { return x.id; }));
    });
  });
  document.getElementById("g-clear").addEventListener("click", function () {
    if (!confirm("적은 내용을 모두 지울까요?")) return;
    f.reset(); store.set("form:design", {}); store.set("safety", []);
    document.querySelectorAll("#safety input").forEach(function (c) { c.checked = false; });
    toast("깨끗하게 지웠어요");
  });
})();
