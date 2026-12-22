// 엑셀(.xlsx) 파일을 표로 읽어요. 엑셀 파일은 XML 여러 개를 묶은 ZIP이라 브라우저 기능만으로 읽을 수 있어요.
// window.readXlsx(ArrayBuffer) → Promise<[{ name: 시트 이름, rows: [["칸", ...], ...] }]>
(function () {
  var MAX_XML = 60 * 1024 * 1024;
  function tags(node, name) { return node.getElementsByTagNameNS("*", name); }
  function attr(node, name) { return node ? node.getAttribute(name) : null; }

  // ───── ZIP ─────
  function unzip(buf) {
    var d = new DataView(buf), u8 = new Uint8Array(buf), end = buf.byteLength - 22, files = {};
    while (end >= 0 && d.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) throw new Error("파일이 깨져 있어요");
    var at = d.getUint32(end + 16, true);
    for (var n = d.getUint16(end + 10, true); n > 0; n--) {
      var len = d.getUint16(at + 28, true);
      files[new TextDecoder().decode(u8.subarray(at + 46, at + 46 + len)).replace(/\\/g, "/").toLowerCase()] = {
        method: d.getUint16(at + 10, true), size: d.getUint32(at + 20, true), full: d.getUint32(at + 24, true), at: d.getUint32(at + 42, true)
      };
      at += 46 + len + d.getUint16(at + 30, true) + d.getUint16(at + 32, true);
    }
    return function (path) {
      var f = files[path.toLowerCase()];
      if (!f) return Promise.resolve(null);
      if (f.full > MAX_XML) return Promise.reject(new Error("엑셀 시트가 너무 커요"));
      var from = f.at + 30 + d.getUint16(f.at + 26, true) + d.getUint16(f.at + 28, true);
      var stream = new Blob([u8.subarray(from, from + f.size)]).stream();
      if (f.method === 8) {
        if (!window.DecompressionStream) return Promise.reject(new Error("이 브라우저에서는 엑셀 파일을 열 수 없어요. 브라우저를 새 버전으로 바꾸거나 CSV로 저장해서 올려 주세요"));
        stream = stream.pipeThrough(new DecompressionStream("deflate-raw"));
      }
      return new Response(stream).text().then(function (t) { return new DOMParser().parseFromString(t, "application/xml"); });
    };
  }

  // ───── 칸 모양(날짜, 시각, 퍼센트) ─────
  function kindOf(id, code) {
    if (code == null) {
      if (id === 9 || id === 10) return "percent";
      if (id === 22) return "datetime";
      if ((id >= 18 && id <= 21) || (id >= 45 && id <= 47)) return "clock";
      if ((id >= 14 && id <= 17) || (id >= 27 && id <= 31) || id === 36 || (id >= 50 && id <= 58)) return "date";
      if (id >= 32 && id <= 35) return "clock";
      return "";
    }
    var c = code.split(";")[0].replace(/"[^"]*"|\\.|_.|\*./g, "").replace(/\[(?!h+\]|m+\]|s+\])[^\]]*\]/gi, "");
    if (/%/.test(c)) return "percent";
    if (/general/i.test(c)) return "";
    var day = /[yd]/i.test(c) || (/m/i.test(c) && !/[hs]/i.test(c)), clock = /[hs]/i.test(c);
    return day && clock ? "datetime" : day ? "date" : clock ? "clock" : "";
  }
  function two(n) { return (n < 10 ? "0" : "") + n; }
  function clock(sec) { return two(Math.floor(sec / 3600)) + ":" + two(Math.floor(sec / 60) % 60) + ":" + two(sec % 60); }
  function show(v, kind, base1904) {
    if (kind === "percent") return +(v * 100).toPrecision(12) + "%";
    if (kind && v >= 0) {
      var sec = Math.round(v * 86400);
      if (kind === "clock" && v < 4) return clock(sec);
      // 엑셀은 1900년 2월 29일이 있다고 세기 때문에 기준일이 1899-12-30이에요
      var d = new Date((base1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30)) + sec * 1000);
      var day = d.getUTCFullYear() + "-" + two(d.getUTCMonth() + 1) + "-" + two(d.getUTCDate());
      return kind === "date" ? day : day + " " + clock(sec % 86400);
    }
    return String(+v.toPrecision(12)); // 0.1+0.2 = 0.30000000000000004 같은 꼬리 없애기
  }

  // 후리가나(rPh)를 뺀 글자
  function textOf(node) {
    return [].filter.call(tags(node, "t"), function (t) { return t.parentNode.localName !== "rPh"; })
      .map(function (t) { return t.textContent; }).join("");
  }
  function sheetRows(doc, shared, kinds, base1904) {
    var out = [];
    [].forEach.call(tags(doc, "row"), function (row) {
      var r = [], next = 0;
      for (var c = row.firstElementChild; c; c = c.nextElementSibling) {
        if (c.localName !== "c") continue;
        var ref = (attr(c, "r") || "").match(/^[A-Z]+/), col = next;
        if (ref) { col = 0; for (var i = 0; i < ref[0].length; i++) col = col * 26 + ref[0].charCodeAt(i) - 64; col--; }
        next = col + 1;
        var type = attr(c, "t"), v = tags(c, "v")[0], raw = v ? v.textContent : "", s = "";
        if (type === "s") s = shared[+raw] || "";
        else if (type === "inlineStr") s = textOf(c);
        else if (type === "d") s = raw.replace("T", " ");
        else if (type === "str") s = raw;
        else if (type === "b") s = raw === "1" ? "TRUE" : "FALSE";
        else if (type !== "e" && raw !== "") s = isFinite(+raw) ? show(+raw, kinds[+attr(c, "s") || 0], base1904) : raw;
        s = s.replace(/\s+/g, " ").trim();
        if (!s) continue;
        while (r.length < col) r.push("");
        r[col] = s;
      }
      if (r.length) out.push(r);
    });
    return out;
  }

  window.readXlsx = function (buf) {
    return Promise.resolve().then(function () {
      var read = unzip(buf);
      return Promise.all([read("xl/workbook.xml"), read("xl/_rels/workbook.xml.rels"), read("xl/sharedStrings.xml"), read("xl/styles.xml")]).then(function (x) {
        if (!x[0] || !x[1]) throw new Error("엑셀(.xlsx) 파일이 아니에요");
        var target = {}, codes = {}, kinds = [];
        [].forEach.call(tags(x[1], "Relationship"), function (r) {
          var t = attr(r, "Target"); target[attr(r, "Id")] = t[0] === "/" ? t.slice(1) : "xl/" + t;
        });
        var shared = x[2] ? [].map.call(tags(x[2], "si"), textOf) : [];
        if (x[3]) {
          [].forEach.call(tags(x[3], "numFmt"), function (f) { codes[attr(f, "numFmtId")] = attr(f, "formatCode"); });
          var xfs = tags(x[3], "cellXfs")[0];
          if (xfs) kinds = [].map.call(tags(xfs, "xf"), function (f) { var id = +attr(f, "numFmtId") || 0; return kindOf(id, codes[id]); });
        }
        var is1904 = /^(1|true)$/.test(attr(tags(x[0], "workbookPr")[0], "date1904") || "");
        var list = [].filter.call(tags(x[0], "sheet"), function (s) { return !/hidden/i.test(attr(s, "state") || ""); });
        return Promise.all(list.map(function (s) {
          var id = [].find.call(s.attributes, function (a) { return a.localName === "id" && a.name !== "id"; });
          return read(target[id && id.value] || "").then(function (doc) {
            return { name: attr(s, "name"), rows: doc ? sheetRows(doc, shared, kinds, is1904) : [] };
          });
        }));
      });
    });
  };
})();
