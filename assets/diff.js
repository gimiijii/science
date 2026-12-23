// 최종안에서 초안과 달라진 낱말 보여 주기. 탐구 설계(design/)와 결과 정리(results/)가 같이 써요. (각 page.js보다 먼저 불러요)
// scienceDiff.html(초안 글, 최종안 글) = 바뀐 낱말을 표시한 글, scienceDiff.box(칸, 보일까요?, 글) = 칸 아래 "바뀜 · 초안과 비교"
window.scienceDiff = (function () {
  function words(t) { return String(t || "").trim().split(/(\s+)/).filter(function (w) { return w !== ""; }); }
  function wordDiff(a, b) { // a = 초안, b = 최종안 → [종류, 낱말]
    var A = words(a), B = words(b), n = A.length, m = B.length, i, j;
    var L = []; for (i = 0; i <= n; i++) { L.push(new Array(m + 1).fill(0)); }
    for (i = n - 1; i >= 0; i--) for (j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    var out = []; i = 0; j = 0;
    while (i < n && j < m) {
      if (A[i] === B[j]) { out.push(["=", A[i]]); i++; j++; }
      else if (L[i + 1][j] >= L[i][j + 1]) out.push(["-", A[i++]]);
      else out.push(["+", B[j++]]);
    }
    while (i < n) out.push(["-", A[i++]]);
    while (j < m) out.push(["+", B[j++]]);
    return out;
  }
  function diffHtml(a, b) {
    return wordDiff(a, b).map(function (d) {
      if (/^\s+$/.test(d[1])) return d[0] === "-" ? "" : " ";
      var w = esc(d[1]);
      return d[0] === "=" ? w : d[0] === "-" ? "<del>" + w + "</del> " : "<ins>" + w + "</ins> ";
    }).join("").replace(/\n/g, "<br>");
  }
  function wasBox(el, show, html) {
    var host = el.parentNode.classList.contains("n") || el.parentNode.tagName === "LI" ? el.parentNode : null;
    var box = host ? host.querySelector(":scope > .was") : (el.nextElementSibling && el.nextElementSibling.classList.contains("was") ? el.nextElementSibling : null);
    if (!show) { if (box) box.remove(); return; }
    if (!box) {
      box = document.createElement("details"); box.className = "was";
      box.innerHTML = '<summary>바뀜 · 초안과 비교</summary><div></div>';
      if (host) host.appendChild(box); else el.insertAdjacentElement("afterend", box);
    }
    box.querySelector("div").innerHTML = html;
  }
  return { html: diffHtml, box: wasBox };
})();
