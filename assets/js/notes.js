/*
 * Notes (小记).
 *  - notes.html            -> list with category tabs, type chips and search
 *  - notes.html?p=<slug>   -> one note, rendered from notes/posts/<slug>.md
 * The list comes from notes/index.json, which `python3 notes/note.py build` regenerates.
 */
(function () {
  "use strict";

  var CATS = [
    { id: "robotics", label: "Robotics" },
    { id: "agent", label: "Agent" },
    { id: "vlm", label: "VLM" }
  ];
  var TYPES = [
    { id: "paper", label: "Paper" },
    { id: "roadmap", label: "Roadmap" },
    { id: "log", label: "Log" }
  ];
  var CAT = {}, TYPE = {};
  CATS.forEach(function (c) { CAT[c.id] = c; });
  TYPES.forEach(function (t) { TYPE[t.id] = t; });
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July",
    "August", "September", "October", "November", "December"];

  var app = document.getElementById("notes-app");
  if (!app) return;
  var BASE = app.getAttribute("data-base") || "notes/";
  var PAGE = "notes.html";

  /* ---------- helpers ---------- */

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function ymd(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || "");
    return m ? { y: +m[1], m: +m[2], d: +m[3] } : null;
  }
  function fmtShort(s) { var d = ymd(s); return d ? MONTHS[d.m - 1].slice(0, 3) + " " + d.d : ""; }
  function fmtLong(s) { var d = ymd(s); return d ? MONTHS[d.m - 1] + " " + d.d + ", " + d.y : ""; }
  function fmtMonth(s) { var d = ymd(s); return d ? MONTHS[d.m - 1] + " " + d.y : "Undated"; }
  function noteUrl(n) { return PAGE + "?p=" + encodeURIComponent(n.slug); }

  function catHTML(id) {
    var c = CAT[id];
    if (!c) return "";
    return '<span class="nt-cat"><span class="nt-dot nt-c-' + c.id + '"></span>' + c.label + "</span>";
  }
  function typeHTML(id) { return TYPE[id] ? '<span class="nt-type">' + TYPE[id].label + "</span>" : ""; }
  function tagsHTML(tags) {
    return (tags || []).map(function (t) { return '<span class="nt-tag">#' + esc(t) + "</span>"; }).join("");
  }
  function metaHTML(n) { return '<div class="nt-meta">' + catHTML(n.category) + typeHTML(n.type) + tagsHTML(n.tags) + "</div>"; }

  function itemHTML(n) {
    return '<li class="nt-item">' +
      '<div class="nt-date">' + esc(fmtShort(n.date)) + "</div>" +
      '<div class="nt-main">' +
      '<a class="nt-title" href="' + noteUrl(n) + '">' + esc(n.title) + "</a>" +
      metaHTML(n) +
      (n.summary ? '<p class="nt-summary">' + esc(n.summary) + "</p>" : "") +
      "</div></li>";
  }

  function loadIndex() {
    return fetch(BASE + "index.json", { cache: "no-cache" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (d) { return Array.isArray(d) ? d : (d.notes || []); });
  }

  /* ---------- notes page ---------- */

  var params = new URLSearchParams(location.search);
  var slug = params.get("p");

  loadIndex().then(function (notes) {
    if (slug) renderNote(notes, slug); else renderList(notes);
  }).catch(function () {
    app.innerHTML = '<p class="nt-empty">Notes could not be loaded. Please try again later.</p>';
  });

  function renderList(notes) {
    var state = {
      cat: CAT[params.get("cat")] ? params.get("cat") : "all",
      type: TYPE[params.get("type")] ? params.get("type") : "all",
      q: params.get("q") || ""
    };

    var counts = { all: notes.length };
    CATS.forEach(function (c) { counts[c.id] = 0; });
    notes.forEach(function (n) { if (n.category in counts) counts[n.category]++; });

    var tabs = [{ id: "all", label: "All" }].concat(CATS).map(function (c) {
      return '<button type="button" class="nt-tab" data-cat="' + c.id + '">' +
        (c.id === "all" ? "" : '<span class="nt-dot nt-c-' + c.id + '"></span>') +
        c.label + '<span class="nt-count">' + counts[c.id] + "</span></button>";
    }).join("");
    var chips = [{ id: "all", label: "All types" }].concat(TYPES).map(function (t) {
      return '<button type="button" class="nt-chip" data-type="' + t.id + '">' + t.label + "</button>";
    }).join("");

    app.innerHTML =
      '<nav class="nt-tabs" aria-label="Categories">' + tabs + "</nav>" +
      '<div class="nt-toolbar"><div class="nt-chips">' + chips + "</div>" +
      '<input class="nt-search" type="search" placeholder="Search notes" aria-label="Search notes"></div>' +
      '<div class="nt-results"></div>' +
      (notes.length ? '<p class="nt-foot">' + notes.length + (notes.length === 1 ? " note" : " notes") +
        " · last updated " + esc(fmtLong(notes[0].date)) + "</p>" : "");

    var results = app.querySelector(".nt-results");
    var search = app.querySelector(".nt-search");
    search.value = state.q;

    app.querySelector(".nt-tabs").addEventListener("click", function (e) {
      var b = e.target.closest(".nt-tab"); if (!b) return;
      state.cat = b.getAttribute("data-cat"); update();
    });
    app.querySelector(".nt-chips").addEventListener("click", function (e) {
      var b = e.target.closest(".nt-chip"); if (!b) return;
      state.type = b.getAttribute("data-type"); update();
    });
    search.addEventListener("input", function () { state.q = search.value; update(); });

    function matches(n) {
      if (state.cat !== "all" && n.category !== state.cat) return false;
      if (state.type !== "all" && n.type !== state.type) return false;
      var q = state.q.trim().toLowerCase();
      if (!q) return true;
      return [n.title, n.summary, (n.tags || []).join(" ")].join(" ").toLowerCase().indexOf(q) !== -1;
    }

    function update() {
      app.querySelectorAll(".nt-tab").forEach(function (b) {
        b.classList.toggle("is-active", b.getAttribute("data-cat") === state.cat);
      });
      app.querySelectorAll(".nt-chip").forEach(function (b) {
        b.classList.toggle("is-active", b.getAttribute("data-type") === state.type);
      });

      var shown = notes.filter(matches);
      var pinned = state.q.trim() ? [] : shown.filter(function (n) { return n.pinned; });
      var rest = shown.filter(function (n) { return pinned.indexOf(n) === -1; });

      var html = "";
      if (pinned.length) {
        html += '<div class="nt-pinned">' + pinned.map(function (n) {
          return '<a class="nt-pin" href="' + noteUrl(n) + '">' +
            '<span class="nt-pin-label">Pinned · ' + (CAT[n.category] ? CAT[n.category].label : "") + " " +
            (TYPE[n.type] ? TYPE[n.type].label : "") + "</span>" +
            '<span class="nt-pin-title">' + esc(n.title) + "</span>" +
            (n.summary ? '<p class="nt-summary">' + esc(n.summary) + "</p>" : "") + "</a>";
        }).join("") + "</div>";
      }

      var month = null, open = false;
      rest.forEach(function (n) {
        var m = fmtMonth(n.date);
        if (m !== month) {
          if (open) html += "</ul>";
          html += '<h3 class="nt-month">' + esc(m) + '</h3><ul class="nt-list">';
          month = m; open = true;
        }
        html += itemHTML(n);
      });
      if (open) html += "</ul>";

      if (!shown.length) {
        html = notes.length
          ? '<p class="nt-empty">No notes match this filter.</p>'
          : '<p class="nt-empty">The first note is on its way.</p>';
      }
      results.innerHTML = html;

      var qs = new URLSearchParams();
      if (state.cat !== "all") qs.set("cat", state.cat);
      if (state.type !== "all") qs.set("type", state.type);
      if (state.q.trim()) qs.set("q", state.q.trim());
      var s = qs.toString();
      history.replaceState(null, "", location.pathname + (s ? "?" + s : ""));
    }

    update();
  }

  function renderNote(notes, slug) {
    var i = -1;
    notes.forEach(function (n, k) { if (n.slug === slug) i = k; });
    var n = notes[i];
    if (!n) {
      app.innerHTML = '<a class="nt-back" href="' + PAGE + '">&larr; All notes</a>' +
        '<p class="nt-empty">This note does not exist (yet).</p>';
      return;
    }
    document.title = n.title + " | Notes | Shengyun Zhong";
    var intro = document.querySelector(".nt-intro");
    if (intro) intro.hidden = true;

    // Neighbours within the same category (list is newest first).
    var newer = null, older = null, k;
    for (k = i - 1; k >= 0; k--) if (notes[k].category === n.category) { newer = notes[k]; break; }
    for (k = i + 1; k < notes.length; k++) if (notes[k].category === n.category) { older = notes[k]; break; }

    var metaBits = [esc(fmtLong(n.date)), catHTML(n.category), typeHTML(n.type)];
    if (n.paper) metaBits.push('<a href="' + esc(n.paper) + '" target="_blank" rel="noopener">Paper &#8599;</a>');

    app.innerHTML =
      '<a class="nt-back" href="' + PAGE + "?cat=" + encodeURIComponent(n.category) + '">&larr; ' +
      (CAT[n.category] ? CAT[n.category].label + " notes" : "All notes") + "</a>" +
      '<h1 class="nt-h1">' + esc(n.title) + "</h1>" +
      '<div class="nt-meta nt-note-meta">' + metaBits.join("") + tagsHTML(n.tags) + "</div>" +
      '<hr class="nt-rule">' +
      '<article class="nt-body"><p class="nt-empty">Loading…</p></article>' +
      ((newer || older) ? '<nav class="nt-pager">' +
        (older ? '<a href="' + noteUrl(older) + '"><small>&larr; Older</small>' + esc(older.title) + "</a>" : "") +
        (newer ? '<a class="nt-pager-next" href="' + noteUrl(newer) + '"><small>Newer &rarr;</small>' + esc(newer.title) + "</a>" : "") +
        "</nav>" : "");

    var article = app.querySelector(".nt-body");
    fetch(BASE + "posts/" + encodeURIComponent(n.slug) + ".md", { cache: "no-cache" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); })
      .then(function (text) { return renderMarkdown(stripFrontMatter(text)); })
      .then(function (html) { article.innerHTML = html; fixLinks(article); })
      .catch(function () { article.innerHTML = '<p class="nt-empty">This note could not be loaded.</p>'; });
  }

  /* ---------- markdown + math ---------- */

  function stripFrontMatter(text) {
    return text.replace(/^\uFEFF?---\s*\n[\s\S]*?\n---\s*(\n|$)/, "");
  }

  // Pull $...$ / $$...$$ out before markdown runs (so _ and \\ survive), skipping code.
  function protectMath(src) {
    var math = [];
    function keep(tex, display) { math.push({ tex: tex, display: display }); return "%%MATH" + (math.length - 1) + "%%"; }
    var text = src.split(/(```[\s\S]*?```|~~~[\s\S]*?~~~)/).map(function (block, bi) {
      if (bi % 2) return block;
      return block.split(/(`+[^`\n]*`+)/).map(function (seg, si) {
        if (si % 2) return seg;
        return seg
          .replace(/\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]/g, function (m, a, b) { return keep(a || b, true); })
          .replace(/(^|[^\\$])\$(?!\s)([^\n$]+?)(?<!\s)\$(?!\d)/g, function (m, pre, tex) { return pre + keep(tex, false); })
          .replace(/\\\((.+?)\\\)/g, function (m, tex) { return keep(tex, false); });
      }).join("");
    }).join("");
    return { text: text, math: math };
  }

  var katexReady = null;
  function loadKatex() {
    if (katexReady) return katexReady;
    katexReady = new Promise(function (resolve, reject) {
      var css = document.createElement("link");
      css.rel = "stylesheet";
      css.href = "https://cdn.jsdelivr.net/npm/katex@0.16.22/dist/katex.min.css";
      css.integrity = "sha384-5TcZemv2l/9On385z///+d7MSYlvIEw9FuZTIdZ14vJLqWphw7e7ZPuOiCHJcFCP";
      css.crossOrigin = "anonymous";
      document.head.appendChild(css);
      var js = document.createElement("script");
      js.src = "https://cdn.jsdelivr.net/npm/katex@0.16.22/dist/katex.min.js";
      js.integrity = "sha384-cMkvdD8LoxVzGF/RPUKAcvmm49FQ0oxwDF3BGKtDXcEc+T1b2N+teh/OJfpU0jr6";
      js.crossOrigin = "anonymous";
      js.onload = resolve;
      js.onerror = reject;
      document.head.appendChild(js);
    });
    return katexReady;
  }

  function renderMarkdown(src) {
    var p = protectMath(src);
    var html = window.marked ? window.marked.parse(p.text, { gfm: true }) : "<pre>" + esc(p.text) + "</pre>";
    function fill(render) {
      return html.replace(/%%MATH(\d+)%%/g, function (m, idx) { return render(p.math[+idx]); });
    }
    if (!p.math.length) return Promise.resolve(html);
    return loadKatex().then(function () {
      return fill(function (m) {
        try { return window.katex.renderToString(m.tex, { displayMode: m.display, throwOnError: false }); }
        catch (e) { return esc(m.tex); }
      });
    }, function () {
      return fill(function (m) { return "<code>" + esc(m.tex) + "</code>"; });
    });
  }

  // Relative image/link paths in a note resolve against notes/posts/; external links open in a new tab.
  function fixLinks(root) {
    var abs = /^([a-z][a-z0-9+.-]*:|\/|#|\?)/i;
    root.querySelectorAll("img[src]").forEach(function (img) {
      var v = img.getAttribute("src");
      if (!abs.test(v)) img.setAttribute("src", BASE + "posts/" + v);
      img.setAttribute("loading", "lazy");
    });
    root.querySelectorAll("a[href]").forEach(function (a) {
      var v = a.getAttribute("href");
      var md = /^(?:\.\/)?([^\/?#]+)\.md(#.*)?$/.exec(v);
      if (md) a.setAttribute("href", PAGE + "?p=" + encodeURIComponent(md[1]) + (md[2] || ""));   // [x](2026-12-17-foo.md)
      else if (!abs.test(v) && v.indexOf(PAGE) !== 0) a.setAttribute("href", BASE + "posts/" + v);
      if (/^https?:/i.test(a.getAttribute("href"))) { a.target = "_blank"; a.rel = "noopener"; }
    });
  }
})();
