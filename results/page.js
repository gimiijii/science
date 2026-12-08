(function () {
  var rows = store.get("rows", [["", "", "", ""], ["", "", "", ""], ["", "", "", ""]]);
  var body = document.getElementById("r-body");
  var svg = document.getElementById("r-chart");
  var colors = ["#ffd43b", "#ffa94d", "#ff8787", "#74c0fc", "#8ce99a", "#b197fc", "#f783ac"];
  function avg(r) {
    var n = r.slice(1).map(parseFloat).filter(function (v) { return !isNaN(v); });
    return n.length ? Math.round(n.reduce(function (a, b) { return a + b; }, 0) / n.length * 100) / 100 : null;
  }
  function drawTable() {
    body.innerHTML = rows.map(function (r, i) {
      return "<tr>" + r.map(function (v, j) {
        return '<td><input type="' + (j ? "text\" inputmode=\"decimal" : "text") + '" data-r="' + i + '" data-c="' + j + '" value="' + esc(v) + '" aria-label="' + (j ? j + "회" : "조건") + '" placeholder="' + (j ? "" : "예) 면") + '"></td>';
      }).join("") + '<td class="avg" style="text-align:center;font-weight:700">' + (avg(r) == null ? "-" : avg(r)) + '</td><td class="no-print"><button class="btn ghost small" data-del="' + i + '" aria-label="줄 지우기">✖</button></td></tr>';
    }).join("");
  }
  function drawChart() {
    var form = document.getElementById("results");
    var data = rows.map(function (r) { return { name: r[0] || "?", v: avg(r) }; }).filter(function (d) { return d.v != null; });
    var W = 640, H = 320, L = 56, B = 50, T = 20, R = 16;
    if (!data.length) { svg.innerHTML = '<text x="320" y="165" text-anchor="middle" fill="#7a6a2c" font-size="18">표에 숫자를 넣으면 그래프가 나타나요 🐥</text>'; return; }
    var max = Math.max.apply(null, data.map(function (d) { return d.v; }).concat([0]));
    var min = Math.min.apply(null, data.map(function (d) { return d.v; }).concat([0]));
    if (max === min) max = min + 1;
    var y = function (v) { return T + (H - T - B) * (max - v) / (max - min); };
    var bw = (W - L - R) / data.length;
    var s = "";
    for (var k = 0; k <= 4; k++) {
      var val = min + (max - min) * k / 4, yy = y(val);
      s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + yy + '" y2="' + yy + '" stroke="#f5e08a" stroke-dasharray="4 4"/>';
      s += '<text x="' + (L - 6) + '" y="' + (yy + 4) + '" text-anchor="end" font-size="12" fill="#7a6a2c">' + Math.round(val * 100) / 100 + "</text>";
    }
    data.forEach(function (d, i) {
      var x = L + i * bw + bw * 0.18, w = bw * 0.64, top = y(Math.max(d.v, 0)), bot = y(Math.min(d.v, 0));
      s += '<rect x="' + x + '" y="' + top + '" width="' + w + '" height="' + Math.max(bot - top, 1) + '" rx="10" fill="' + colors[i % colors.length] + '"/>';
      s += '<text x="' + (x + w / 2) + '" y="' + (top - 6) + '" text-anchor="middle" font-size="14" font-weight="700" fill="#3a2e05">' + d.v + "</text>";
      s += '<text x="' + (x + w / 2) + '" y="' + (H - B + 20) + '" text-anchor="middle" font-size="14" fill="#3a2e05">' + esc(d.name) + "</text>";
    });
    s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(0) + '" y2="' + y(0) + '" stroke="#a86f00" stroke-width="2"/>';
    s += '<text x="' + (W / 2) + '" y="' + (H - 6) + '" text-anchor="middle" font-size="13" fill="#7a6a2c">' + esc(form.xname.value || "조건") + "</text>";
    s += '<text x="14" y="' + (T + (H - T - B) / 2) + '" text-anchor="middle" font-size="13" fill="#7a6a2c" transform="rotate(-90 14 ' + (T + (H - T - B) / 2) + ')">' + esc(form.yname.value || "평균") + "</text>";
    svg.innerHTML = s;
  }
  body.addEventListener("input", function (e) {
    var t = e.target; if (!t.dataset.r) return;
    rows[t.dataset.r][t.dataset.c] = t.value;
    store.set("rows", rows);
    t.closest("tr").querySelector(".avg").textContent = avg(rows[t.dataset.r]) == null ? "-" : avg(rows[t.dataset.r]);
    drawChart();
  });
  body.addEventListener("click", function (e) {
    var b = e.target.closest("[data-del]"); if (!b) return;
    rows.splice(+b.dataset.del, 1); if (!rows.length) rows.push(["", "", "", ""]);
    store.set("rows", rows); drawTable(); drawChart();
  });
  document.getElementById("r-add").addEventListener("click", function () {
    rows.push(["", "", "", ""]); store.set("rows", rows); drawTable();
  });
  document.getElementById("results").addEventListener("input", drawChart);
  document.getElementById("r-clear").addEventListener("click", function () {
    if (!confirm("표와 글을 모두 지울까요?")) return;
    rows = [["", "", "", ""], ["", "", "", ""], ["", "", "", ""]];
    store.set("rows", rows); store.set("form:results", {}); store.set("form:results-text", {});
    document.querySelectorAll("form").forEach(function (f) { f.reset(); });
    drawTable(); drawChart(); toast("깨끗하게 지웠어요");
  });
  // 라디오 버튼도 저장
  var tf = document.querySelector('[data-autosave="results-text"]');
  var m = store.get("match", "");
  tf.querySelectorAll('input[name=match]').forEach(function (r) {
    r.checked = r.value === m;
    r.addEventListener("change", function () { store.set("match", r.value); });
  });
  drawTable(); drawChart();
})();
