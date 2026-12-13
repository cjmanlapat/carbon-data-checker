/* =====================================================================
   Carbon Data Checker
   Everything runs in the browser. No data is sent anywhere.
   ===================================================================== */
(function () {
  "use strict";

  var LIB = window.FACTOR_LIBRARY, UNITS = window.UNIT_LIBRARY;
  var ACTS = LIB.activities;
  var ACT_BY_ID = {}; ACTS.forEach(function (a) { ACT_BY_ID[a.id] = a; });
  var STORE_KEY = "cdc-session-v1";
  var REQUIRED = ["site", "period", "activity", "amount", "unit"];
  var FIELDS = ["site", "period", "activity", "amount", "unit", "evidence", "notes"];
  var HEADER_ALIASES = {
    site: ["site", "location", "facility", "building", "office"],
    period: ["period", "month", "date", "reporting period", "reporting_month"],
    activity: ["activity", "activity type", "activity_type", "category", "source"],
    amount: ["amount", "quantity", "qty", "value", "consumption", "usage"],
    unit: ["unit", "units", "uom", "unit of measure"],
    evidence: ["evidence", "evidence ref", "evidence_ref", "reference", "ref", "document", "invoice"],
    notes: ["notes", "note", "comment", "comments", "remarks"]
  };

  /* ---------------- helpers ---------------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(v) { return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function icon(n, cls) { return '<svg class="ic ' + (cls || "") + '" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; }
  var nf0 = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
  var nf2 = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  var nfQ = new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 });
  function fmtQty(n) { return nfQ.format(n); }
  function fmtKg(n) { return nf2.format(n); }
  function fmtT(kg) { return nf2.format(kg / 1000); }
  function nowIso() { return new Date().toISOString(); }
  function fmtTime(iso) { var d = new Date(iso); return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) + ", " + d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }); }
  function normUnitKey(u) { return String(u || "").toLowerCase().replace(/[\s._\-()]/g, "").replace("³", "3"); }
  // Reads an amount. Commas (or spaces) are only accepted as thousands separators in groups of three: 12,400 or 1,250,000.
  function readAmount(v) {
    var t = String(v == null ? "" : v).trim();
    if (!t) return { ok: false };
    var sign = /^[-+]/.test(t) ? t[0] : ""; var body = sign ? t.slice(1).trim() : t;
    if (/[,\s]/.test(body)) {
      if (!/^\d{1,3}([,\s]\d{3})+(\.\d+)?$/.test(body) || (/,/.test(body) && /\s/.test(body))) return { ok: false, badGroup: true };
      body = body.replace(/[,\s]/g, "");
    }
    if (!/^(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(body)) return { ok: false };
    return { ok: true, value: parseFloat(sign + body), dotThousands: /^[1-9]\d{0,2}\.\d{3}$/.test(body) };
  }
  function siteKey(v) { return String(v || "").trim().replace(/\s+/g, " ").toLowerCase(); }
  function monthName(p) { var m = /^(\d{4})-(\d{2})$/.exec(p); if (!m || +m[2] < 1 || +m[2] > 12) return p; return new Date(+m[1], +m[2] - 1, 1).toLocaleDateString("en-GB", { month: "short", year: "numeric" }); }
  function store(v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(STORE_KEY) || "null"); if (v === null) localStorage.removeItem(STORE_KEY); else localStorage.setItem(STORE_KEY, JSON.stringify(v)); } catch (e) { return null; } }

  var UNIT_ALIAS = {};
  Object.keys(UNITS).forEach(function (k) { UNIT_ALIAS[normUnitKey(k)] = k; UNITS[k].aliases.forEach(function (a) { UNIT_ALIAS[normUnitKey(a)] = k; }); });
  function findUnit(u) { return UNIT_ALIAS[normUnitKey(u)] || null; }

  function levenshtein(a, b) {
    var m = a.length, n = b.length, d = [], i, j;
    for (i = 0; i <= m; i++) d[i] = [i];
    for (j = 0; j <= n; j++) d[0][j] = j;
    for (i = 1; i <= m; i++) for (j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[m][n];
  }
  function findActivity(v) {
    var s = String(v || "").trim().toLowerCase(); if (!s) return null;
    for (var i = 0; i < ACTS.length; i++) if (ACTS[i].id === s || ACTS[i].label.toLowerCase() === s) return ACTS[i];
    return null;
  }
  function suggestActivity(v) {
    var s = String(v || "").trim().toLowerCase().replace(/\s+/g, "_"); if (!s) return null;
    var best = null, bd = 1e9;
    ACTS.forEach(function (a) {
      var d = Math.min(levenshtein(s, a.id), levenshtein(s.replace(/_/g, " "), a.label.toLowerCase()));
      if (a.id.indexOf(s) === 0 || a.label.toLowerCase().indexOf(s.replace(/_/g, " ")) === 0) d = Math.min(d, 1);
      if (d < bd) { bd = d; best = a; }
    });
    return bd <= Math.max(3, Math.round(s.length * 0.35)) ? best : null;
  }

  /* ---------------- CSV ---------------- */
  function parseCSV(text) {
    text = text.replace(/^﻿/, "");
    var firstLine = text.split(/\r?\n/)[0] || "";
    var delim = (firstLine.split(";").length > firstLine.split(",").length) ? ";" : (firstLine.split("\t").length > firstLine.split(",").length ? "\t" : ",");
    var rows = [], row = [], field = "", q = false, i, c;
    for (i = 0; i < text.length; i++) {
      c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
        else field += c;
      } else if (c === '"') q = true;
      else if (c === delim) { row.push(field); field = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(field); rows.push(row); row = []; field = ""; }
      else field += c;
    }
    if (field !== "" || row.length) { row.push(field); rows.push(row); }
    return rows;
  }
  function csvCell(v) { v = v == null ? "" : String(v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function toCSV(header, rows) { return [header].concat(rows).map(function (r) { return r.map(csvCell).join(","); }).join("\r\n") + "\r\n"; }
  function download(name, text, type) {
    var blob = new Blob(["﻿" + text], { type: type || "text/csv;charset=utf-8" });
    var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  async function sha256(text) {
    try {
      var buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
      return Array.prototype.map.call(new Uint8Array(buf), function (b) { return b.toString(16).padStart(2, "0"); }).join("");
    } catch (e) { return "unavailable"; }
  }

  /* ---------------- state ---------------- */
  var S = null; // session
  var R = null; // last run (issues + results)
  var ui = { tab: "issues", filter: "open", search: "", dataFilter: "all" };

  function newSession(name, text, hash, rows, columnsMap) {
    return {
      file: { name: name, size: text.length, hash: hash, loadedAt: nowIso(), rows: rows.length, columns: columnsMap },
      rows: rows, changes: [], reviews: {}, overrides: {}, log: [{ at: nowIso(), event: "File loaded", detail: name + " · " + rows.length + " rows · SHA-256 " + hash.slice(0, 16) + "…" }]
    };
  }
  function save() { if (S) store(S); }
  function addLog(event, detail) { S.log.push({ at: nowIso(), event: event, detail: detail }); }

  async function loadText(name, text) {
    var grid = parseCSV(text).filter(function (r) { return r.some(function (c) { return String(c).trim() !== ""; }); });
    if (grid.length < 2) { toast("That file has no data rows. Check that it is a CSV with a header row."); return; }
    var header = grid[0].map(function (h) { return String(h).trim().toLowerCase(); });
    var map = {}, missingCols = [];
    FIELDS.forEach(function (f) {
      var idx = -1;
      HEADER_ALIASES[f].some(function (a) { idx = header.indexOf(a); return idx >= 0; });
      map[f] = idx;
      if (idx < 0 && REQUIRED.indexOf(f) >= 0) missingCols.push(f);
    });
    if (missingCols.length) { toast("Missing column" + (missingCols.length > 1 ? "s" : "") + ": " + missingCols.join(", ") + ". Use the template to see the format.", 6000); return; }
    var rows = grid.slice(1).map(function (r, i) {
      var o = { n: i + 2, excluded: false, excludeReason: "" };
      FIELDS.forEach(function (f) { o[f] = map[f] >= 0 ? String(r[map[f]] == null ? "" : r[map[f]]).trim() : ""; });
      return o;
    });
    var hash = await sha256(text);
    S = newSession(name, text, hash, rows, map);
    ui = { tab: "issues", filter: "open", search: "", dataFilter: "all" };
    run(true);
    showWorkspace();
    toast("Checked " + rows.length + " rows.");
  }

  /* ---------------- checks + calculation ---------------- */
  function factorFor(act) { var o = S.overrides[act.id]; return o ? o.factor : act.factor; }

  function run(logIt) {
    var issues = [], out = [];
    var thisMonth = new Date(); var nowP = thisMonth.getFullYear() + "-" + String(thisMonth.getMonth() + 1).padStart(2, "0");
    function issue(sev, code, row, field, title, detail, fix, extra) {
      var key = code + ":" + (row ? row.n : (extra && extra.key) || "") + ":" + (field || "");
      var o = { sev: sev, code: code, row: row ? row.n : null, field: field, title: title, detail: detail || "", fix: fix || "", key: key };
      if (extra) for (var k in extra) o[k] = extra[k];
      issues.push(o); return o;
    }

    S.rows.forEach(function (row) {
      var r = { row: row, act: null, unit: null, qty: null, period: null, kg: 0, errors: 0, status: "counted", conv: "" };
      out.push(r);
      if (row.excluded) { r.status = "excluded"; return; }

      var missing = REQUIRED.filter(function (f) { return !row[f]; });
      if (missing.length) issue("error", "E01", row, missing[0], "Missing " + missing.join(", "), "Row " + row.n + " has no value for " + missing.join(", ") + ".", "Fill in the missing value, or exclude the row if it doesn't belong.");

      if (row.period) {
        var m = /^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?$/.exec(row.period);
        var mo = m ? +m[2] : 0;
        if (!m || mo < 1 || mo > 12) issue("error", "E06", row, "period", "Impossible period", "“" + row.period + "” is not a real month. Use YYYY-MM, for example 2026-03.", "Correct the month.");
        else {
          var dim = new Date(+m[1], mo, 0).getDate(), dd = m[3] ? +m[3] : 0;
          if (m[3] && (dd < 1 || dd > dim)) { issue("error", "E06", row, "period", "Impossible date", "“" + row.period + "” doesn't exist. " + monthName(m[1] + "-" + String(mo).padStart(2, "0")) + " has " + dim + " days.", "Correct the date on the source document."); }
          else {
          r.period = m[1] + "-" + String(mo).padStart(2, "0");
          if (m[3]) issue("info", "I03", row, "period", "Day ignored", "Read “" + row.period + "” as the month " + monthName(r.period) + ".");
          if (r.period > nowP) issue("warning", "W05", row, "period", "Period is in the future", monthName(r.period) + " hasn't happened yet.", "Check the date on the source document.");
          }
        }
      }

      if (row.activity) {
        r.act = findActivity(row.activity);
        if (!r.act) {
          var sug = suggestActivity(row.activity);
          issue("error", "E04", row, "activity", "Unknown activity", "“" + row.activity + "” is not in the factor library." + (sug ? " Did you mean “" + sug.id + "” (" + sug.label + ")?" : ""), sug ? "Change it to " + sug.id + "." : "Pick an activity from the Factors tab.", { suggest: sug ? sug.id : null });
        }
      }

      var amt = null;
      if (row.amount) {
        var ra = readAmount(row.amount);
        amt = ra.ok ? ra.value : NaN;
        if (ra.badGroup) issue("error", "E02", row, "amount", "Commas in the wrong place", "“" + row.amount + "” can't be read safely. Commas are only allowed between groups of three digits, like 12,400.", "Check the source document and type the number again, for example 12400 or 12,400.");
        else if (isNaN(amt)) issue("error", "E02", row, "amount", "Amount is not a number", "“" + row.amount + "” can't be read as a number.", "Enter digits only, for example 12500 or 12,500.");
        else if (amt < 0) issue("error", "E03", row, "amount", "Negative amount", "Row " + row.n + " has " + row.amount + ". Usage can't be below zero.", "If this is a correction or refund, net it into the original month instead.");
        else if (amt === 0) issue("warning", "W01", row, "amount", "Amount is zero", "A zero can be real, or it can mean the data is missing.", "Confirm with the data owner, then mark as reviewed.");
        if (ra.ok && ra.dotThousands) issue("warning", "W06", row, "amount", "Check the decimal point", "“" + row.amount + "” was read as " + fmtQty(amt) + ". In some countries a dot separates thousands, so it might mean " + fmtQty(amt * 1000) + ".", "If it means " + fmtQty(amt * 1000) + ", edit the row. If " + fmtQty(amt) + " is right, mark this as reviewed.");
      }

      if (row.unit) {
        var uk = findUnit(row.unit);
        if (!uk) issue("error", "E05", row, "unit", "Unknown unit", "“" + row.unit + "” is not a unit the checker knows.", r.act ? "Use " + r.act.unit + "." : "Use a unit from the Factors tab.");
        else if (r.act) {
          var u = UNITS[uk], base = UNITS[r.act.unit];
          var ok = u.dim === r.act.dim || (r.act.dim === "pdistance" && u.dim === "distance");
          if (!ok) issue("error", "E05", row, "unit", "Wrong unit for this activity", r.act.label + " is measured in " + r.act.unit + ", but this row uses " + uk + ". These can't be converted.", "Check the source document and use " + r.act.unit + ".");
          else {
            r.unit = uk;
            if (amt != null && !isNaN(amt)) {
              r.qty = amt * u.k / base.k;
              if (uk !== r.act.unit) {
                var pdist = r.act.dim === "pdistance" && u.dim === "distance";
                r.conv = fmtQty(amt) + " " + uk + " → " + fmtQty(r.qty) + " " + r.act.unit;
                issue("info", "I01", row, "unit", pdist ? "Read distance as passenger distance" : "Unit converted", pdist ? "Treated " + uk + " as " + (uk === "miles" ? "passenger.miles" : "passenger.km") + " (one traveller): " + r.conv + "." : "Converted " + r.conv + ".");
              }
            }
          }
        }
      }

      if (!row.evidence) issue("warning", "W02", row, "evidence", "No evidence reference", "Without a reference to a bill, invoice or receipt, a reviewer can't trace this number.", "Add the document name or number.");
    });

    // duplicates
    var seen = {};
    out.forEach(function (r) {
      if (r.status === "excluded" || !r.act || !r.period || !r.row.site) return;
      var k = siteKey(r.row.site) + "|" + r.period + "|" + r.act.id;
      if (seen[k]) issue("error", "E07", r.row, "site", "Duplicate row", "Same site, month and activity as row " + seen[k].row.n + " (" + r.row.site + ", " + monthName(r.period) + ", " + r.act.label + "). Counting both would double the emissions.", "Exclude this row, or fix the month or activity if it's a different entry.", { dupOf: seen[k].row.n });
      else seen[k] = r;
    });

    // per-row error count
    var errRows = {};
    issues.forEach(function (i) { if (i.sev === "error" && i.row) errRows[i.row] = (errRows[i.row] || 0) + 1; });
    out.forEach(function (r) {
      if (r.status === "excluded") return;
      r.errors = errRows[r.row.n] || 0;
      if (r.errors || r.qty == null || !r.act) { r.status = "blocked"; return; }
      r.factor = factorFor(r.act);
      r.kg = r.qty * r.factor;
    });

    // outliers within each site + activity
    var groups = {};
    out.forEach(function (r) { if (r.status === "counted") { var k = siteKey(r.row.site) + "|" + r.act.id; (groups[k] = groups[k] || []).push(r); } });
    Object.keys(groups).forEach(function (k) {
      var g = groups[k]; if (g.length < 4) return;
      var vals = g.map(function (r) { return r.qty; }).sort(function (a, b) { return a - b; });
      var mid = Math.floor(vals.length / 2), med = vals.length % 2 ? vals[mid] : (vals[mid - 1] + vals[mid]) / 2;
      if (!(med > 0)) return;
      g.forEach(function (r) {
        if (r.qty <= 0) return;
        var ratio = r.qty / med;
        if (ratio >= 3) issue("warning", "W03", r.row, "amount", "Much higher than usual", fmtQty(r.qty) + " " + r.act.unit + " is about " + nf2.format(ratio).replace(/\.?0+$/, "") + "× the usual value for " + r.row.site + " (median " + fmtQty(med) + ").", "Check for a typo, an extra zero, or a bill that covers more than one month.");
        else if (ratio <= 1 / 3) issue("warning", "W03", r.row, "amount", "Much lower than usual", fmtQty(r.qty) + " " + r.act.unit + " is about " + Math.round(100 * ratio) + "% of the usual value for " + r.row.site + " (median " + fmtQty(med) + ").", "Check for a missing digit or a partial bill.");
      });
    });

    // gaps between months (only for monthly series)
    var series = {};
    out.forEach(function (r) { if (r.status !== "excluded" && r.act && r.period && r.row.site) { var k = siteKey(r.row.site) + "|" + r.act.id; (series[k] = series[k] || { site: r.row.site, act: r.act, ps: {} }).ps[r.period] = 1; } });
    Object.keys(series).forEach(function (k) {
      var s = series[k], ps = Object.keys(s.ps).sort(); if (ps.length < 3) return;
      var a = ps[0].split("-").map(Number), b = ps[ps.length - 1].split("-").map(Number);
      var y = a[0], m = a[1];
      while (y < b[0] || (y === b[0] && m <= b[1])) {
        var p = y + "-" + String(m).padStart(2, "0");
        if (!s.ps[p]) issue("warning", "W04", null, null, "Missing month", s.site + " has “" + s.act.label + "” data before and after " + monthName(p) + ", but nothing for " + monthName(p) + ".", "Ask the data owner for this month, or note why there's no data.", { key: siteKey(s.site) + "|" + s.act.id + "|" + p, site: s.site, period: p, activity: s.act.id });
        m++; if (m > 12) { m = 1; y++; }
      }
    });

    // factor overrides in use
    Object.keys(S.overrides).forEach(function (id) {
      var a = ACT_BY_ID[id], o = S.overrides[id];
      if (a && out.some(function (r) { return r.act && r.act.id === id && r.status === "counted"; }))
        issue("info", "I02", null, null, "Custom factor in use", a.label + " uses " + o.factor + " kg CO2e per " + a.unit + " instead of the library value " + a.factor + ". Reason: " + o.note, "", { key: "override|" + id });
    });

    issues.forEach(function (i) { i.reviewed = !!S.reviews[i.key]; i.review = S.reviews[i.key] || null; });
    var sevRank = { error: 0, warning: 1, info: 2 };
    issues.sort(function (a, b) { return (sevRank[a.sev] - sevRank[b.sev]) || ((a.row || 1e9) - (b.row || 1e9)); });

    R = { issues: issues, out: out };
    R.counts = {
      errors: issues.filter(function (i) { return i.sev === "error"; }).length,
      warnings: issues.filter(function (i) { return i.sev === "warning" && !i.reviewed; }).length,
      reviewed: issues.filter(function (i) { return i.sev === "warning" && i.reviewed; }).length,
      info: issues.filter(function (i) { return i.sev === "info"; }).length,
      counted: out.filter(function (r) { return r.status === "counted"; }).length,
      blocked: out.filter(function (r) { return r.status === "blocked"; }).length,
      excluded: out.filter(function (r) { return r.status === "excluded"; }).length
    };
    R.totalKg = out.reduce(function (s, r) { return s + (r.status === "counted" ? r.kg : 0); }, 0);
    if (logIt) addLog("Checks run", R.counts.errors + " errors, " + (R.counts.warnings + R.counts.reviewed) + " warnings, " + R.counts.info + " notes · " + R.counts.counted + " rows counted");
    save();
  }

  /* ---------------- rendering ---------------- */
  function showWorkspace() {
    $("#start").hidden = true; $("#factors-only").hidden = true; $("#workspace").hidden = false;
    renderAll(); window.scrollTo({ top: 0 });
  }
  function showStart() {
    $("#workspace").hidden = true; $("#factors-only").hidden = true; $("#start").hidden = false;
    $("#resume-btn").hidden = !store();
  }
  function renderAll() {
    renderFilebar(); renderStatus(); renderTabs();
    renderIssues(); renderData(); renderResults(); renderFactors($("#panel-factors"), true); renderAudit(); renderExport();
  }
  function renderFilebar() {
    $("#fb-name").textContent = S.file.name;
    $("#fb-meta").textContent = S.rows.length + " rows · loaded " + fmtTime(S.file.loadedAt) + " · SHA-256 " + S.file.hash.slice(0, 12) + "…";
    $("#fb-meta").title = "SHA-256 fingerprint of the original file: " + S.file.hash;
  }
  function renderStatus() {
    var c = R.counts, ready = c.errors === 0;
    var head = ready
      ? (c.warnings ? "No errors. " + c.warnings + " warning" + (c.warnings > 1 ? "s" : "") + " to review." : "Ready to report.")
      : c.errors + " error" + (c.errors > 1 ? "s" : "") + " to fix before this data is ready.";
    var sub = ready
      ? (c.warnings ? "Warnings don't stop the calculation, but each one should be checked and noted." : "Every row passed or was reviewed. Download the report from the Export tab.")
      : "Rows with errors are not counted in the totals until they are fixed or excluded.";
    $("#status").className = "status card " + (ready ? (c.warnings ? "warn" : "ok") : "bad");
    $("#status").innerHTML =
      '<div class="st-main">' + icon(ready ? (c.warnings ? "alert" : "check") : "error", "st-ic") + '<div><p class="st-head">' + head + '</p><p class="st-sub">' + sub + "</p></div></div>" +
      '<dl class="st-stats">' +
      '<div><dt>Total</dt><dd class="mono">' + fmtT(R.totalKg) + ' <span>t CO2e</span></dd></div>' +
      '<div><dt>Rows counted</dt><dd class="mono">' + c.counted + '<span>/' + S.rows.length + "</span></dd></div>" +
      '<div class="e"><dt>Errors</dt><dd class="mono">' + c.errors + "</dd></div>" +
      '<div class="w"><dt>Warnings</dt><dd class="mono">' + c.warnings + (c.reviewed ? ' <span>+' + c.reviewed + " reviewed</span>" : "") + "</dd></div></dl>";
  }
  function renderTabs() {
    $("#tc-issues").textContent = R.counts.errors + R.counts.warnings || "";
    $("#tc-issues").className = "count" + (R.counts.errors ? " e" : R.counts.warnings ? " w" : "");
    $("#tc-data").textContent = S.rows.length;
    $("#tc-audit").textContent = S.changes.length || "";
    $$(".tab").forEach(function (t) { var on = t.getAttribute("data-tab") === ui.tab; t.setAttribute("aria-selected", on ? "true" : "false"); t.classList.toggle("on", on); });
    $$(".panel").forEach(function (p) { p.hidden = p.id !== "panel-" + ui.tab; });
  }
  function rowLabel(n) {
    var r = S.rows.filter(function (x) { return x.n === n; })[0]; if (!r) return "";
    var a = findActivity(r.activity);
    return [r.site || "—", r.period ? monthName(r.period) : "—", a ? a.label : (r.activity || "—")].join(" · ");
  }

  function renderIssues() {
    var all = R.issues, f = ui.filter;
    var list = all.filter(function (i) {
      if (f === "open") return i.sev === "error" || (i.sev === "warning" && !i.reviewed);
      if (f === "error") return i.sev === "error";
      if (f === "warning") return i.sev === "warning";
      if (f === "info") return i.sev === "info";
      if (f === "reviewed") return i.reviewed;
      return true;
    });
    var cnt = function (k) { return all.filter(function (i) { return k === "open" ? (i.sev === "error" || (i.sev === "warning" && !i.reviewed)) : k === "reviewed" ? i.reviewed : k === "all" ? true : i.sev === k; }).length; };
    var chips = [["open", "To do"], ["error", "Errors"], ["warning", "Warnings"], ["info", "Notes"], ["reviewed", "Reviewed"], ["all", "All"]].map(function (c) {
      return '<button type="button" class="chip' + (f === c[0] ? " on" : "") + '" data-filter="' + c[0] + '">' + c[1] + ' <span>' + cnt(c[0]) + "</span></button>";
    }).join("");
    var body = list.length ? list.map(function (i) {
      var sevIcon = i.sev === "error" ? "error" : i.sev === "warning" ? "alert" : "info";
      var where = i.row ? '<span class="iss-where mono">Row ' + i.row + "</span> " + esc(rowLabel(i.row)) : '<span class="iss-where mono">' + (i.code === "W04" ? "Gap" : "Setting") + "</span> " + esc(i.site ? i.site + " · " + monthName(i.period) : "");
      var actions = "";
      if (i.row) actions += '<button type="button" class="btn btn-ghost btn-sm" data-edit="' + i.row + '">' + icon("edit") + "Edit row</button>";
      if (i.code === "E07") actions += '<button type="button" class="btn btn-ghost btn-sm" data-exclude="' + i.row + '">' + icon("eye-off") + "Exclude duplicate</button>";
      if (i.code === "E04" && i.suggest) actions += '<button type="button" class="btn btn-ghost btn-sm" data-fixact="' + i.row + '" data-to="' + i.suggest + '">' + icon("check") + "Use " + esc(i.suggest) + "</button>";
      if (i.sev === "warning") actions += i.reviewed ? '<button type="button" class="btn btn-ghost btn-sm" data-unreview="' + esc(i.key) + '">Reopen</button>' : '<button type="button" class="btn btn-ghost btn-sm" data-review="' + esc(i.key) + '">' + icon("check") + "Mark as reviewed</button>";
      return '<article class="iss card ' + i.sev + (i.reviewed ? " reviewed" : "") + '">' +
        '<div class="iss-ic">' + icon(sevIcon) + "</div>" +
        '<div class="iss-body"><p class="iss-top"><span class="sev ' + i.sev + '">' + (i.reviewed ? "Reviewed" : i.sev === "info" ? "Note" : i.sev) + '</span><span class="code mono">' + i.code + "</span>" + where + "</p>" +
        "<h3>" + esc(i.title) + "</h3><p>" + esc(i.detail) + "</p>" +
        (i.fix && !i.reviewed ? '<p class="iss-fix">' + icon("arrow") + esc(i.fix) + "</p>" : "") +
        (i.review ? '<p class="iss-review">' + icon("check") + "Reviewed " + fmtTime(i.review.at) + ": " + esc(i.review.note) + "</p>" : "") +
        (actions ? '<div class="iss-actions">' + actions + "</div>" : "") + "</div></article>";
    }).join("") : '<div class="empty card">' + icon("check") + "<p>" + (f === "open" ? "Nothing left to do. Every error is fixed and every warning is reviewed." : "No issues in this view.") + "</p></div>";
    $("#panel-issues").innerHTML = '<div class="chips" role="group" aria-label="Filter issues">' + chips + '</div><div class="iss-list">' + body + "</div>";
  }

  function renderData() {
    var q = ui.search.toLowerCase(), df = ui.dataFilter;
    var rows = R.out.filter(function (r) {
      if (df !== "all" && r.status !== df) return false;
      if (!q) return true;
      return FIELDS.some(function (f) { return String(r.row[f]).toLowerCase().indexOf(q) >= 0; }) || String(r.row.n) === q;
    });
    var issuesByRow = {};
    R.issues.forEach(function (i) { if (i.row) (issuesByRow[i.row] = issuesByRow[i.row] || []).push(i); });
    var counts = { all: R.out.length, counted: R.counts.counted, blocked: R.counts.blocked, excluded: R.counts.excluded };
    var chips = [["all", "All rows"], ["counted", "Counted"], ["blocked", "Not counted (errors)"], ["excluded", "Excluded"]].map(function (c) {
      return '<button type="button" class="chip' + (df === c[0] ? " on" : "") + '" data-dfilter="' + c[0] + '">' + c[1] + " <span>" + counts[c[0]] + "</span></button>";
    }).join("");
    var trs = rows.map(function (r) {
      var iss = issuesByRow[r.row.n] || [];
      var badField = {}; iss.forEach(function (i) { if (i.field && i.sev !== "info") badField[i.field] = i.sev; });
      var cell = function (f, v, cls) { return '<td class="' + (cls || "") + (badField[f] ? " bad-" + badField[f] : "") + '">' + (v === "" ? '<span class="nil">—</span>' : esc(v)) + "</td>"; };
      var st = r.status === "counted" ? '<span class="pill ok">Counted</span>' : r.status === "excluded" ? '<span class="pill mute">Excluded</span>' : '<span class="pill bad">' + r.errors + " error" + (r.errors > 1 ? "s" : "") + "</span>";
      return '<tr data-row="' + r.row.n + '" tabindex="0" class="' + r.status + '"><td class="mono n">' + r.row.n + "</td>" +
        cell("site", r.row.site) + cell("period", r.row.period, "mono") + cell("activity", r.row.activity, "act") + cell("amount", r.row.amount, "mono num") + cell("unit", r.row.unit) + cell("evidence", r.row.evidence, "ev") +
        "<td>" + st + '</td><td class="mono num">' + (r.status === "counted" ? fmtKg(r.kg) : '<span class="nil">—</span>') + "</td></tr>";
    }).join("");
    $("#panel-data").innerHTML =
      '<div class="data-bar"><div class="chips">' + chips + '</div><label class="search">' + icon("search") + '<input type="search" id="data-search" placeholder="Search rows" value="' + esc(ui.search) + '" aria-label="Search rows"></label></div>' +
      '<p class="muted small">Tap a row to fix it. Every change asks for a reason and is saved in the audit trail.</p>' +
      '<div class="table-wrap card"><table class="grid"><thead><tr><th>Row</th><th>Site</th><th>Period</th><th>Activity</th><th class="num">Amount</th><th>Unit</th><th>Evidence</th><th>Status</th><th class="num">kg CO2e</th></tr></thead><tbody>' +
      (trs || '<tr><td colspan="9" class="empty-row">No rows match.</td></tr>') + "</tbody></table></div>";
  }

  function sumBy(keyFn) {
    var m = {};
    R.out.forEach(function (r) { if (r.status !== "counted") return; var k = keyFn(r); if (!m[k]) m[k] = { s1: 0, s2: 0, s3: 0, t: 0, n: 0 }; m[k]["s" + r.act.scope] += r.kg; m[k].t += r.kg; m[k].n++; });
    return m;
  }
  function renderResults() {
    var c = R.counts, tot = R.totalKg;
    var sc = { 1: 0, 2: 0, 3: 0 }; R.out.forEach(function (r) { if (r.status === "counted") sc[r.act.scope] += r.kg; });
    var scopeInfo = { 1: "Direct: fuels burned on site and in company vehicles, refrigerant leaks.", 2: "Indirect: purchased electricity.", 3: "Value chain: water, waste, travel, hotel stays, homeworking." };
    var cards = [1, 2, 3].map(function (s) {
      var pct = tot ? sc[s] / tot * 100 : 0;
      return '<div class="scope card s' + s + '"><p class="sc-k">Scope ' + s + '</p><p class="sc-v mono">' + fmtT(sc[s]) + ' <span>t CO2e</span></p><div class="bar"><i style="width:' + pct.toFixed(1) + '%"></i></div><p class="sc-p mono">' + nf2.format(pct) + "% of total</p><p class=\"sc-d\">" + scopeInfo[s] + "</p></div>";
    }).join("");
    function table(title, map, labelFn, sortByTotal) {
      var keys = Object.keys(map); if (!keys.length) return "";
      keys.sort(sortByTotal ? function (a, b) { return map[b].t - map[a].t; } : undefined);
      var max = Math.max.apply(null, keys.map(function (k) { return map[k].t; })) || 1;
      var rows = keys.map(function (k) { var v = map[k]; return "<tr><td>" + esc(labelFn(k)) + '</td><td class="mono num">' + fmtT(v.s1) + '</td><td class="mono num">' + fmtT(v.s2) + '</td><td class="mono num">' + fmtT(v.s3) + '</td><td class="mono num strong">' + fmtT(v.t) + '</td><td class="barcell"><div class="bar thin"><i style="width:' + (v.t / max * 100).toFixed(1) + '%"></i></div></td></tr>'; }).join("");
      return '<section class="res-block"><h3>' + title + '</h3><div class="table-wrap card"><table class="grid res"><thead><tr><th></th><th class="num">Scope 1</th><th class="num">Scope 2</th><th class="num">Scope 3</th><th class="num">Total</th><th class="barcell" aria-hidden="true"></th></tr></thead><tbody>' + rows + '</tbody><tfoot><tr><td>Total (t CO2e)</td><td class="mono num">' + fmtT(sc[1]) + '</td><td class="mono num">' + fmtT(sc[2]) + '</td><td class="mono num">' + fmtT(sc[3]) + '</td><td class="mono num strong">' + fmtT(tot) + "</td><td></td></tr></tfoot></table></div></section>";
    }
    var bySite = sumBy(function (r) { return r.row.site; });
    var byAct = sumBy(function (r) { return r.act.id; });
    var byMonth = sumBy(function (r) { return r.period; });
    var note = c.blocked || c.excluded ? '<p class="res-note">' + icon("info") + "Totals use " + c.counted + " of " + S.rows.length + " rows. " + (c.blocked ? c.blocked + " row" + (c.blocked > 1 ? "s have" : " has") + " errors and " + (c.blocked > 1 ? "are" : "is") + " not counted yet. " : "") + (c.excluded ? c.excluded + " row" + (c.excluded > 1 ? "s were" : " was") + " excluded." : "") + "</p>" : "";
    $("#panel-results").innerHTML =
      '<div class="res-total card"><div><p class="rt-k">Total emissions</p><p class="rt-v mono">' + fmtT(tot) + ' <span>t CO2e</span></p><p class="muted small">= ' + fmtKg(tot) + " kg CO2e · emissions = amount × emission factor</p></div></div>" + note +
      '<div class="scopes">' + cards + "</div>" +
      table("By site", bySite, function (k) { return k; }, true) +
      table("By activity", byAct, function (k) { return ACT_BY_ID[k].label; }, true) +
      table("By month", byMonth, function (k) { return monthName(k); }, false);
  }

  function renderFactors(target, inWorkspace) {
    var used = {};
    if (inWorkspace && R) R.out.forEach(function (r) { if (r.act && r.status !== "excluded") used[r.act.id] = (used[r.act.id] || 0) + 1; });
    var groups = [1, 2, 3].map(function (s) {
      var rows = ACTS.filter(function (a) { return a.scope === s; }).map(function (a) {
        var o = inWorkspace && S ? S.overrides[a.id] : null;
        var src = LIB.sources[a.source];
        return "<tr" + (o ? ' class="ovr"' : "") + '><td><p class="f-label">' + esc(a.label) + (used[a.id] ? ' <span class="pill ok">used ' + used[a.id] + "×</span>" : "") + '</p><p class="f-id mono">' + a.id + "</p>" + (a.note ? '<p class="f-note">' + esc(a.note) + "</p>" : "") + "</td>" +
          '<td class="mono">' + esc(a.unit) + '</td><td class="mono num">' + (o ? "<s>" + a.factor + "</s><br><b>" + o.factor + "</b>" : a.factor) + '</td><td class="f-src"><a href="' + src.url + '" target="_blank" rel="noopener">' + (a.source === "desnz2026" ? "DESNZ 2026" : "DOE NGEF") + '</a><p class="mono">' + esc(a.ref) + "</p></td>" +
          (inWorkspace ? '<td class="f-act">' + (o ? '<button type="button" class="btn btn-ghost btn-sm" data-unoverride="' + a.id + '">Reset</button>' : '<button type="button" class="btn btn-ghost btn-sm" data-override="' + a.id + '">' + icon("edit") + "Override</button>") + "</td>" : "") + "</tr>";
      }).join("");
      return '<section class="res-block"><h3>Scope ' + s + '</h3><div class="table-wrap card"><table class="grid factors"><thead><tr><th>Activity &amp; id</th><th>Unit</th><th class="num">kg CO2e per unit</th><th>Source &amp; factor ID</th>' + (inWorkspace ? "<th></th>" : "") + "</tr></thead><tbody>" + rows + "</tbody></table></div></section>";
    }).join("");
    var unitList = Object.keys(UNITS).map(function (k) { return '<span class="chip static">' + esc(k) + "</span>"; }).join("");
    target.innerHTML =
      '<div class="fac-intro card"><h2>Emission factor library <span class="mono muted">v' + LIB.version + '</span></h2><p>Every factor is kg CO2e per unit and is taken from an official public source. The factor ID lets anyone find the same number in the source file.</p><ul class="src-list">' +
      Object.keys(LIB.sources).map(function (k) { var s = LIB.sources[k]; return '<li><a href="' + s.url + '" target="_blank" rel="noopener">' + esc(s.name) + "</a></li>"; }).join("") +
      "</ul>" + (inWorkspace ? '<p class="muted small">Have a better factor, like a supplier-specific one? Use Override. The tool asks for a reason and records it.</p>' : "") + "</div>" + groups +
      '<section class="res-block"><h3>Units the checker understands</h3><p class="muted small">Other spellings work too, for example “kwh”, “Litres”, “m³” or “tons”. Units are converted to the factor’s unit automatically.</p><div class="chips wrap-chips">' + unitList + "</div></section>";
  }

  function renderAudit() {
    var ch = S.changes.length ? S.changes.slice().reverse().map(function (c) {
      return '<tr><td class="mono nowrap">' + fmtTime(c.at) + '</td><td class="mono">' + (c.row ? "Row " + c.row : "—") + "</td><td>" + esc(c.field) + '</td><td class="mono old">' + esc(c.from === "" ? "(empty)" : c.from) + '</td><td class="mono new">' + esc(c.to === "" ? "(empty)" : c.to) + "</td><td>" + esc(c.reason) + "</td></tr>";
    }).join("") : '<tr><td colspan="6" class="empty-row">No changes yet. Edits, exclusions and factor overrides will show here.</td></tr>';
    var lg = S.log.slice().reverse().map(function (l) { return '<li><span class="mono">' + fmtTime(l.at) + "</span><b>" + esc(l.event) + "</b><span>" + esc(l.detail) + "</span></li>"; }).join("");
    $("#panel-audit").innerHTML =
      '<section class="res-block"><h3>Change log</h3><p class="muted small">Every correction to the data, with the old value, the new value and the reason.</p><div class="table-wrap card"><table class="grid"><thead><tr><th>When</th><th>Row</th><th>Field</th><th>Before</th><th>After</th><th>Reason</th></tr></thead><tbody>' + ch + "</tbody></table></div></section>" +
      '<section class="res-block"><h3>Activity log</h3><ol class="log card">' + lg + "</ol></section>" +
      '<section class="res-block"><h3>File fingerprint</h3><div class="card fp"><p class="muted small">SHA-256 of the original file. If the file is changed by even one character, this fingerprint changes too, so it shows which version was checked.</p><p class="mono hash">' + S.file.hash + "</p></div></section>";
  }

  function renderExport() {
    var c = R.counts;
    var warn = c.errors ? '<p class="exp-warn">' + icon("alert") + "There " + (c.errors === 1 ? "is 1 error" : "are " + c.errors + " errors") + " still open. You can export now, but the report will show the data as not ready.</p>" : "";
    var items = [
      ["report", "printer", "Report (PDF)", "A clean summary with totals, open issues, reviewed warnings, the change log and the method. Opens your print window; choose “Save as PDF”."],
      ["results", "calc", "Results (CSV)", "One line per row with the converted amount, factor, source ID and kg CO2e."],
      ["issues", "alert", "Issue log (CSV)", "Every error, warning and note, with review notes."],
      ["changes", "edit", "Change log (CSV)", "Every correction with before, after and reason."],
      ["clean", "file", "Corrected data (CSV)", "Your data with all fixes applied, in the same format as the template. Load it again next time."]
    ];
    $("#panel-export").innerHTML = warn + '<div class="exp-grid">' + items.map(function (it) {
      return '<button type="button" class="exp card" data-export="' + it[0] + '">' + icon(it[1], "exp-ic") + "<h3>" + it[2] + "</h3><p>" + it[3] + '</p><span class="exp-go">' + icon(it[0] === "report" ? "printer" : "download") + (it[0] === "report" ? "Open report" : "Download") + "</span></button>";
    }).join("") + "</div>";
  }

  /* ---------------- exports ---------------- */
  function baseName() { return S.file.name.replace(/\.[^.]+$/, "").replace(/[^\w\- ]+/g, "").trim() || "carbon-data"; }
  function doExport(kind) {
    var b = baseName();
    if (kind === "results") {
      download(b + "-results.csv", toCSV(["row", "site", "period", "activity_id", "activity", "scope", "amount_as_entered", "unit_as_entered", "amount_converted", "factor_unit", "factor_kgco2e_per_unit", "factor_source", "factor_id", "kg_co2e", "status", "evidence"],
        R.out.map(function (r) {
          var a = r.act, counted = r.status === "counted";
          return [r.row.n, r.row.site, r.period || r.row.period, a ? a.id : r.row.activity, a ? a.label : "", a ? a.scope : "", r.row.amount, r.row.unit, counted ? r.qty : "", a ? a.unit : "", counted ? r.factor : "", a ? (S.overrides[a.id] ? "Custom: " + S.overrides[a.id].note : LIB.sources[a.source].name) : "", a ? a.ref : "", counted ? r.kg.toFixed(4) : "", r.status === "blocked" ? "not counted (errors)" : r.status, r.row.evidence];
        })));
    } else if (kind === "issues") {
      download(b + "-issue-log.csv", toCSV(["severity", "code", "row", "field", "title", "detail", "suggested_fix", "reviewed", "review_note", "reviewed_at"],
        R.issues.map(function (i) { return [i.sev, i.code, i.row || "", i.field || "", i.title, i.detail, i.fix, i.reviewed ? "yes" : "no", i.review ? i.review.note : "", i.review ? i.review.at : ""]; })));
    } else if (kind === "changes") {
      download(b + "-change-log.csv", toCSV(["timestamp", "row", "field", "before", "after", "reason"], S.changes.map(function (c) { return [c.at, c.row || "", c.field, c.from, c.to, c.reason]; })));
    } else if (kind === "clean") {
      download(b + "-corrected.csv", toCSV(FIELDS.concat(["excluded", "exclude_reason"]), S.rows.map(function (r) { return FIELDS.map(function (f) { return r[f]; }).concat([r.excluded ? "yes" : "", r.excludeReason]); })));
    } else if (kind === "report") { printReport(); return; }
    addLog("Exported", kind); save(); renderAudit(); toast("Downloaded.");
  }

  function printReport() {
    var c = R.counts, sc = { 1: 0, 2: 0, 3: 0 };
    R.out.forEach(function (r) { if (r.status === "counted") sc[r.act.scope] += r.kg; });
    var site = sumBy(function (r) { return r.row.site; });
    var act = sumBy(function (r) { return r.act.id; });
    function t(map, lf) { return Object.keys(map).sort(function (a, b) { return map[b].t - map[a].t; }).map(function (k) { var v = map[k]; return "<tr><td>" + esc(lf(k)) + '</td><td class="n">' + fmtT(v.s1) + '</td><td class="n">' + fmtT(v.s2) + '</td><td class="n">' + fmtT(v.s3) + '</td><td class="n"><b>' + fmtT(v.t) + "</b></td></tr>"; }).join(""); }
    var openErr = R.issues.filter(function (i) { return i.sev === "error"; });
    var reviewed = R.issues.filter(function (i) { return i.reviewed; });
    var openWarn = R.issues.filter(function (i) { return i.sev === "warning" && !i.reviewed; });
    var excl = S.rows.filter(function (r) { return r.excluded; });
    var usedActs = {}; R.out.forEach(function (r) { if (r.status === "counted") usedActs[r.act.id] = 1; });
    var li = function (arr, f) { return arr.length ? "<ul>" + arr.map(f).join("") + "</ul>" : "<p>None.</p>"; };
    var status = c.errors ? "NOT READY: " + c.errors + " open error" + (c.errors > 1 ? "s" : "") : (c.warnings ? "No errors · " + c.warnings + " warning" + (c.warnings > 1 ? "s" : "") + " not yet reviewed" : "READY: all checks passed or reviewed");
    $("#print-report").innerHTML =
      '<div class="pr"><header><p class="pr-k">Carbon Data Checker · Report</p><h1>' + esc(S.file.name) + "</h1><p>Generated " + fmtTime(nowIso()) + " · Factor library v" + LIB.version + "</p><p class=\"pr-status " + (c.errors ? "bad" : "ok") + '">' + status + "</p></header>" +
      "<h2>1. Summary</h2><table><tr><th>Total</th><td><b>" + fmtT(R.totalKg) + " t CO2e</b></td></tr><tr><th>Scope 1</th><td>" + fmtT(sc[1]) + " t CO2e</td></tr><tr><th>Scope 2 (location-based)</th><td>" + fmtT(sc[2]) + " t CO2e</td></tr><tr><th>Scope 3</th><td>" + fmtT(sc[3]) + " t CO2e</td></tr><tr><th>Rows</th><td>" + S.rows.length + " in file · " + c.counted + " counted · " + c.blocked + " not counted (errors) · " + c.excluded + " excluded</td></tr></table>" +
      "<h2>2. By site (t CO2e)</h2><table><tr><th></th><th>Scope 1</th><th>Scope 2</th><th>Scope 3</th><th>Total</th></tr>" + t(site, function (k) { return k; }) + "</table>" +
      "<h2>3. By activity (t CO2e)</h2><table><tr><th></th><th>Scope 1</th><th>Scope 2</th><th>Scope 3</th><th>Total</th></tr>" + t(act, function (k) { return ACT_BY_ID[k].label; }) + "</table>" +
      "<h2>4. Open errors</h2>" + li(openErr, function (i) { return "<li><b>" + (i.row ? "Row " + i.row + " · " : "") + esc(i.title) + ".</b> " + esc(i.detail) + "</li>"; }) +
      "<h2>5. Warnings not yet reviewed</h2>" + li(openWarn, function (i) { return "<li><b>" + (i.row ? "Row " + i.row : esc(i.site || "")) + " · " + esc(i.title) + ".</b> " + esc(i.detail) + "</li>"; }) +
      "<h2>6. Reviewed warnings</h2>" + li(reviewed, function (i) { return "<li><b>" + (i.row ? "Row " + i.row : esc(i.site || "")) + " · " + esc(i.title) + ".</b> Note: " + esc(i.review.note) + " (" + fmtTime(i.review.at) + ")</li>"; }) +
      "<h2>7. Excluded rows</h2>" + li(excl, function (r) { return "<li><b>Row " + r.n + "</b> " + esc(r.site + " · " + r.period + " · " + r.activity) + ". Reason: " + esc(r.excludeReason) + "</li>"; }) +
      "<h2>8. Change log</h2>" + (S.changes.length ? "<table><tr><th>When</th><th>Row</th><th>Field</th><th>Before</th><th>After</th><th>Reason</th></tr>" + S.changes.map(function (c) { return "<tr><td>" + fmtTime(c.at) + "</td><td>" + (c.row || "") + "</td><td>" + esc(c.field) + "</td><td>" + esc(c.from) + "</td><td>" + esc(c.to) + "</td><td>" + esc(c.reason) + "</td></tr>"; }).join("") + "</table>" : "<p>No changes.</p>") +
      "<h2>9. Factors used</h2><table><tr><th>Activity</th><th>kg CO2e per unit</th><th>Source · factor ID</th></tr>" + Object.keys(usedActs).map(function (id) { var a = ACT_BY_ID[id], o = S.overrides[id]; return "<tr><td>" + esc(a.label) + "</td><td>" + (o ? o.factor + " (custom)" : a.factor) + " per " + esc(a.unit) + "</td><td>" + (o ? "Custom: " + esc(o.note) : esc(LIB.sources[a.source].name) + " · " + esc(a.ref)) + "</td></tr>"; }).join("") + "</table>" +
      "<h2>10. Method</h2><p>Each counted row: amount, converted to the factor’s unit, × emission factor = kg CO2e. Rows with errors are left out until fixed or excluded. Scope 2 is location-based. Philippine grid factors are CO2 only (DOE NGEF 2019–2021, simple operating margin). Flight factors include radiative forcing.</p>" +
      "<h2>11. File</h2><p>" + esc(S.file.name) + " · loaded " + fmtTime(S.file.loadedAt) + "<br>SHA-256: <span class=\"mono\">" + S.file.hash + "</span></p>" +
      '<footer>Made with Carbon Data Checker (cjmanlapat.github.io/carbon-data-checker). This report is a calculation aid, not an assurance opinion.</footer></div>';
    addLog("Report opened", "Printable report generated"); save(); renderAudit();
    setTimeout(function () { window.print(); }, 60);
  }

  /* ---------------- editing ---------------- */
  var editing = null;
  function openEdit(n) {
    var row = S.rows.filter(function (r) { return r.n === n; })[0]; if (!row) return;
    editing = row;
    var f = $("#edit-form");
    $("#edit-title").textContent = "Row " + n;
    ["site", "period", "amount", "evidence", "notes"].forEach(function (k) { f.elements[k].value = row[k]; });
    var actSel = f.elements.activity, cur = findActivity(row.activity);
    actSel.innerHTML = (cur && cur.id === row.activity ? "" : '<option value="' + esc(row.activity) + '">' + (cur ? esc(row.activity) + " (= " + esc(cur.label) + ")" : row.activity ? esc(row.activity) + " (not in library)" : "Choose an activity") + "</option>") +
      [1, 2, 3].map(function (s) { return '<optgroup label="Scope ' + s + '">' + ACTS.filter(function (a) { return a.scope === s; }).map(function (a) { return '<option value="' + a.id + '">' + esc(a.label) + "</option>"; }).join("") + "</optgroup>"; }).join("");
    actSel.value = row.activity;
    fillUnits(row.unit);
    f.elements.reason.value = "";
    $("#edit-err").textContent = "";
    var iss = R.issues.filter(function (i) { return i.row === n && i.sev !== "info"; });
    $("#edit-issues").innerHTML = iss.length ? '<ul class="edit-iss">' + iss.map(function (i) { return '<li class="' + i.sev + '">' + icon(i.sev === "error" ? "error" : "alert") + "<span><b>" + esc(i.title) + ".</b> " + esc(i.detail) + "</span></li>"; }).join("") + "</ul>" : row.excluded ? '<p class="edit-ok mute">' + icon("eye-off") + "Excluded: " + esc(row.excludeReason) + "</p>" : '<p class="edit-ok">' + icon("check") + "No problems found on this row.</p>";
    $("#exclude-btn span").textContent = row.excluded ? "Include row again" : "Exclude row";
    $("#edit-dlg").showModal();
  }
  function fillUnits(current) {
    var f = $("#edit-form"), act = findActivity(f.elements.activity.value);
    var keys = Object.keys(UNITS).filter(function (k) { return !act || UNITS[k].dim === act.dim || (act.dim === "pdistance" && UNITS[k].dim === "distance"); });
    var std = findUnit(current), extra = "";
    if (current && keys.indexOf(current) < 0) extra = '<option value="' + esc(current) + '">' + esc(current) + (std && keys.indexOf(std) >= 0 ? " (= " + esc(std) + ")" : act ? " (doesn’t fit this activity)" : "") + "</option>";
    f.elements.unit.innerHTML = extra + keys.map(function (k) { return '<option value="' + esc(k) + '">' + esc(k) + "</option>"; }).join("");
    f.elements.unit.value = current || (act ? act.unit : keys[0]);
  }
  function saveEdit(e) {
    e.preventDefault();
    var f = $("#edit-form"), row = editing, reason = f.elements.reason.value.trim();
    var changed = [];
    FIELDS.forEach(function (k) {
      var nv = String(f.elements[k].value || "").trim();
      if (nv !== row[k]) changed.push([k, row[k], nv]);
    });
    if (!changed.length) { $("#edit-dlg").close(); return; }
    if (!reason) { $("#edit-err").textContent = "Please add a short reason. It goes into the change log."; f.elements.reason.focus(); return; }
    var at = nowIso();
    changed.forEach(function (c) { row[c[0]] = c[2]; S.changes.push({ at: at, row: row.n, field: c[0], from: c[1], to: c[2], reason: reason }); });
    addLog("Row edited", "Row " + row.n + ": " + changed.map(function (c) { return c[0]; }).join(", "));
    $("#edit-dlg").close();
    rerun("Saved. Checks run again.");
  }
  function setExcluded(row, on, reason) {
    row.excluded = on; row.excludeReason = on ? reason : "";
    S.changes.push({ at: nowIso(), row: row.n, field: "excluded", from: on ? "no" : "yes", to: on ? "yes" : "no", reason: reason });
    addLog(on ? "Row excluded" : "Row included", "Row " + row.n + ": " + reason);
  }
  function rerun(msg) { run(true); renderAll(); if (msg) toast(msg); }

  /* ---------------- note dialog (review / exclude / override) ---------------- */
  var noteAction = null;
  function openNote(title, sub, placeholder, extraHTML, okLabel, onSave) {
    $("#note-title").textContent = title; $("#note-sub").textContent = sub;
    $("#note-extra").innerHTML = extraHTML || "";
    $("#note-text").value = ""; $("#note-text").placeholder = placeholder || "";
    $("#note-err").textContent = ""; $("#note-ok").textContent = okLabel || "Save";
    noteAction = onSave; $("#note-dlg").showModal();
    setTimeout(function () { var x = $("#note-extra input") || $("#note-text"); x.focus(); }, 30);
  }
  function saveNote(e) {
    e.preventDefault();
    var note = $("#note-text").value.trim();
    var res = noteAction(note);
    if (res !== true) { $("#note-err").textContent = res || "Please write a short note."; return; }
    $("#note-dlg").close();
  }

  /* ---------------- help ---------------- */
  function renderHelp() {
    $("#help-body").innerHTML =
      "<h3>1. Load</h3><p>Use a CSV file with the columns <code>site, period, activity, amount, unit</code>, plus <code>evidence</code> and <code>notes</code> if you have them. Download the template to start. Excel can save any sheet as CSV (File → Save As → CSV).</p>" +
      "<h3>2. Checks</h3><ul>" +
      "<li><b>Errors</b> stop a row from being counted: missing values, a date that doesn’t exist (like 2026-02-30), an unknown activity, an amount that isn’t a number, is negative or has commas in the wrong place (like 12,40,0), a unit that doesn’t fit the activity, and duplicate rows.</li>" +
      "<li><b>Warnings</b> don’t stop the calculation but need a look: zero amounts, no evidence reference, values about 3× higher or lower than the usual value for that site, months missing in the middle of a series, dates in the future, and numbers like 12.400 that might use a dot for thousands. Site names are matched without caring about capital letters.</li>" +
      "<li><b>Notes</b> tell you what the checker did for you, like converting MWh to kWh.</li></ul>" +
      "<h3>3. Fix</h3><p>Tap a row to edit it. Every change needs a reason and goes into the change log. You can also exclude a row (for example a duplicate) or mark a warning as reviewed with a note.</p>" +
      "<h3>4. Calculate</h3><p><b>Emissions (kg CO2e) = amount in the factor’s unit × emission factor.</b> Factors come from the UK Government GHG Conversion Factors 2026 and the Philippine DOE National Grid Emission Factor. Each one shows its source and factor ID in the Factors tab.</p>" +
      "<h3>5. Export</h3><p>Download the results, issue log, change log and corrected data as CSV, or open a printable report and save it as PDF.</p>" +
      "<h3>Privacy</h3><p>Everything happens in your browser. Your file is never uploaded. Your last session is kept in this browser only, so you can continue later. “Start over” deletes it.</p>";
  }

  /* ---------------- toast ---------------- */
  var toastT = null;
  function toast(msg, ms) { var t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove("show"); }, ms || 2600); }

  /* ---------------- events ---------------- */
  function readFile(file) {
    if (!file) return;
    if (!/\.(csv|txt)$/i.test(file.name) && file.type && !/csv|text/.test(file.type)) { toast("Please choose a CSV file. In Excel: File → Save As → CSV.", 5000); return; }
    if (file.size > 15 * 1024 * 1024) { toast("That file is over 15 MB. Split it into smaller files.", 5000); return; }
    var fr = new FileReader();
    fr.onload = function () { loadText(file.name, String(fr.result)); };
    fr.onerror = function () { toast("Couldn't read that file."); };
    fr.readAsText(file);
  }

  function bind() {
    var drop = $("#drop"), input = $("#file-input");
    drop.addEventListener("click", function (e) { if (e.target.closest("a,button")) return; input.click(); });
    drop.addEventListener("keydown", function (e) { if ((e.key === "Enter" || e.key === " ") && e.target === drop) { e.preventDefault(); input.click(); } });
    input.addEventListener("change", function () { readFile(input.files[0]); input.value = ""; });
    ["dragenter", "dragover"].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add("over"); }); });
    ["dragleave", "drop"].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove("over"); }); });
    drop.addEventListener("drop", function (e) { readFile(e.dataTransfer.files[0]); });
    document.addEventListener("dragover", function (e) { e.preventDefault(); });
    document.addEventListener("drop", function (e) { e.preventDefault(); if (!$("#workspace").hidden && e.dataTransfer.files[0] && confirmReplace()) readFile(e.dataTransfer.files[0]); });

    $("#sample-btn").addEventListener("click", function () {
      fetch("data/sample-activity-data.csv").then(function (r) { if (!r.ok) throw 0; return r.text(); })
        .then(function (t) { loadText("sample-activity-data.csv", t); })
        .catch(function () { toast("Couldn't load the sample file."); });
    });
    $("#resume-btn").addEventListener("click", function () { var s = store(); if (s && s.rows) { S = s; run(false); showWorkspace(); toast("Welcome back. Your last session is restored."); } });
    $("#load-another").addEventListener("click", function () { if (confirmReplace()) input.click(); });
    $("#start-over").addEventListener("click", function () {
      if (!window.confirm("Start over? This clears the current data, changes and notes from this browser. Export anything you need first.")) return;
      S = null; R = null; store(null); showStart();
    });

    $(".tabs").addEventListener("click", function (e) { var t = e.target.closest(".tab"); if (!t) return; ui.tab = t.getAttribute("data-tab"); renderTabs(); });
    $(".tabs").addEventListener("keydown", function (e) {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      var tabs = $$(".tab"), i = tabs.indexOf(document.activeElement); if (i < 0) return;
      var n = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length]; n.focus(); n.click();
    });

    $("#panel-issues").addEventListener("click", function (e) {
      var b;
      if ((b = e.target.closest("[data-filter]"))) { ui.filter = b.getAttribute("data-filter"); renderIssues(); return; }
      if ((b = e.target.closest("[data-edit]"))) { openEdit(+b.getAttribute("data-edit")); return; }
      if ((b = e.target.closest("[data-exclude]"))) {
        var row = S.rows.filter(function (r) { return r.n === +b.getAttribute("data-exclude"); })[0];
        var iss = R.issues.filter(function (i) { return i.code === "E07" && i.row === row.n; })[0];
        openNote("Exclude row " + row.n, "The row stays in your file but is left out of the totals. The reason goes into the change log.", "e.g. Duplicate of row " + (iss ? iss.dupOf : ""), "", "Exclude row", function (note) {
          if (!note) return "Please add a reason.";
          setExcluded(row, true, note); rerun("Row " + row.n + " excluded."); return true;
        });
        $("#note-text").value = iss ? "Duplicate of row " + iss.dupOf : ""; return;
      }
      if ((b = e.target.closest("[data-fixact]"))) {
        var r2 = S.rows.filter(function (r) { return r.n === +b.getAttribute("data-fixact"); })[0], to = b.getAttribute("data-to");
        S.changes.push({ at: nowIso(), row: r2.n, field: "activity", from: r2.activity, to: to, reason: "Matched to activity in the factor library" });
        addLog("Row edited", "Row " + r2.n + ": activity"); r2.activity = to; rerun("Activity updated."); return;
      }
      if ((b = e.target.closest("[data-review]"))) {
        var key = b.getAttribute("data-review"), is = R.issues.filter(function (i) { return i.key === key; })[0];
        openNote("Mark as reviewed", is.title + (is.row ? " · Row " + is.row : "") + ". Say what you checked, so a reviewer understands why it’s OK.", "e.g. Confirmed with the site manager: the AC ran all month", "", "Mark as reviewed", function (note) {
          if (!note) return "Please write what you checked.";
          S.reviews[key] = { note: note, at: nowIso() }; addLog("Warning reviewed", is.code + (is.row ? " row " + is.row : " " + (is.site || "")) + ": " + note); rerun("Marked as reviewed."); return true;
        }); return;
      }
      if ((b = e.target.closest("[data-unreview]"))) { var k2 = b.getAttribute("data-unreview"); delete S.reviews[k2]; addLog("Review reopened", k2); rerun("Reopened."); }
    });

    $("#panel-data").addEventListener("click", function (e) {
      var b = e.target.closest("[data-dfilter]"); if (b) { ui.dataFilter = b.getAttribute("data-dfilter"); renderData(); return; }
      var tr = e.target.closest("tr[data-row]"); if (tr) openEdit(+tr.getAttribute("data-row"));
    });
    $("#panel-data").addEventListener("keydown", function (e) { var tr = e.target.closest("tr[data-row]"); if (tr && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); openEdit(+tr.getAttribute("data-row")); } });
    $("#panel-data").addEventListener("input", function (e) {
      if (e.target.id !== "data-search") return;
      ui.search = e.target.value; var pos = e.target.selectionStart; renderData();
      var s = $("#data-search"); s.focus(); try { s.setSelectionRange(pos, pos); } catch (er) {}
    });

    $("#panel-factors").addEventListener("click", function (e) {
      var b;
      if ((b = e.target.closest("[data-override]"))) {
        var a = ACT_BY_ID[b.getAttribute("data-override")];
        openNote("Override factor", a.label + ". Library value: " + a.factor + " kg CO2e per " + a.unit + ".", "e.g. Supplier-specific factor from 2026 fuel mix disclosure", '<label>New factor (kg CO2e per ' + esc(a.unit) + ')<input type="text" inputmode="decimal" id="ovr-val" autocomplete="off"></label>', "Use this factor", function (note) {
          var rv = readAmount($("#ovr-val").value), v = rv.ok ? rv.value : NaN;
          if (!(v >= 0) || !isFinite(v)) return "Enter a number of zero or more.";
          if (!note) return "Please say where this factor comes from.";
          S.overrides[a.id] = { factor: v, note: note, at: nowIso() };
          S.changes.push({ at: nowIso(), row: null, field: "factor: " + a.id, from: String(a.factor), to: String(v), reason: note });
          addLog("Factor overridden", a.id + " → " + v); rerun("Custom factor saved."); return true;
        }); return;
      }
      if ((b = e.target.closest("[data-unoverride]"))) {
        var id = b.getAttribute("data-unoverride"), o = S.overrides[id];
        S.changes.push({ at: nowIso(), row: null, field: "factor: " + id, from: String(o.factor), to: String(ACT_BY_ID[id].factor), reason: "Reset to library value" });
        delete S.overrides[id]; addLog("Factor reset", id); rerun("Factor reset to the library value.");
      }
    });
    $("#panel-export").addEventListener("click", function (e) { var b = e.target.closest("[data-export]"); if (b) doExport(b.getAttribute("data-export")); });

    $("#edit-form").addEventListener("submit", saveEdit);
    $("#edit-form").elements.activity.addEventListener("change", function () { fillUnits($("#edit-form").elements.unit.value); });
    $("#exclude-btn").addEventListener("click", function () {
      var row = editing, reason = $("#edit-form").elements.reason.value.trim();
      if (!reason) { $("#edit-err").textContent = "Add a reason first, then " + (row.excluded ? "include" : "exclude") + " the row."; $("#edit-form").elements.reason.focus(); return; }
      setExcluded(row, !row.excluded, reason); $("#edit-dlg").close(); rerun(row.excluded ? "Row " + row.n + " excluded." : "Row " + row.n + " included again.");
    });
    $("#note-form").addEventListener("submit", saveNote);
    $$("dialog").forEach(function (d) {
      d.addEventListener("click", function (e) { if (e.target === d || e.target.closest("[data-close]")) d.close(); });
    });

    $("#help-btn").addEventListener("click", function () { $("#help-dlg").showModal(); });
    $("#theme-btn").addEventListener("click", function () {
      var dark = document.documentElement.getAttribute("data-theme") !== "dark";
      document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
      try { localStorage.setItem("cdc-theme", dark ? "dark" : "light"); } catch (e) {}
      $('meta[name="theme-color"]').setAttribute("content", dark ? "#0b0e12" : "#f7f7f4");
    });
    $$("[data-open-factors]").forEach(function (b) { b.addEventListener("click", function () { $("#start").hidden = true; $("#factors-only").hidden = false; renderFactors($("#factors-only-body"), false); window.scrollTo({ top: 0 }); }); });
    $("#factors-back").addEventListener("click", showStart);
  }
  function confirmReplace() { return !S || window.confirm("Load a new file? Your current session will be replaced. Export anything you need first."); }

  /* ---------------- start ---------------- */
  renderHelp();
  bind();
  if (document.documentElement.getAttribute("data-theme") === "dark") $('meta[name="theme-color"]').setAttribute("content", "#0b0e12");
  showStart();
  window.CDC = { get state() { return S; }, get run() { return R; }, loadText: loadText };
})();
