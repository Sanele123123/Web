"use strict";

// Business numbers: a monthly sales and costs form, a chart and a table.
// Wrapped in a function so nothing here clashes with the rest of the dashboard.
// As elsewhere, this page only decides what to SHOW. The database rules decide who may
// see or change which business's numbers.
(function () {
  var NS = "http://www.w3.org/2000/svg";
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var CHART_HEIGHT = 300;
  var state = { businessId: null, isOwner: false, rows: [], loadVersion: 0, selectionVersion: 0 }; // rows: newest first

  function $(id) { return document.getElementById(id); }

  /* ---------- Formatting ---------- */

  function parts(period) {
    var p = period.split("-");
    return { y: Number(p[0]), m: Number(p[1]) };
  }
  function longMonth(period) { var p = parts(period); return MONTHS[p.m - 1] + " " + p.y; }
  function shortMonth(period) { var p = parts(period); return MONTHS[p.m - 1].slice(0, 3) + " " + String(p.y).slice(2); }

  function rand(n) {
    n = Number(n) || 0;
    var s = Math.abs(n).toLocaleString("en-ZA", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return (n < 0 ? "-" : "") + "R" + s;
  }
  function trimNumber(x) { return String(Math.round(x * 10) / 10).replace(/\.0$/, ""); }
  function axisLabel(n, compact) {
    if (!compact) return n.toLocaleString("en-ZA");
    if (n >= 1e6) return trimNumber(n / 1e6) + "M";
    if (n >= 1e3) return trimNumber(n / 1e3) + "K";
    return String(n);
  }

  // Round the top of the axis up to a clean number, with about four steps.
  function niceScale(max) {
    if (max <= 0) return { top: 1000, step: 250 };
    var rough = max / 4;
    var pow = Math.pow(10, Math.floor(Math.log10(rough)));
    var multiples = [1, 2, 2.5, 5, 10];
    var step = pow * 10;
    for (var i = 0; i < multiples.length; i++) {
      if (multiples[i] * pow >= rough) { step = multiples[i] * pow; break; }
    }
    return { top: step * Math.ceil(max / step), step: step };
  }

  function el(name, attrs, text) {
    var node = document.createElementNS(NS, name);
    Object.keys(attrs || {}).forEach(function (k) { node.setAttribute(k, attrs[k]); });
    if (text !== undefined) node.textContent = text;
    return node;
  }

  /* ---------- Chart ---------- */

  function columnPath(x, w, top, base) {
    var h = base - top;
    var r = Math.min(4, h, w / 2); // rounded at the data end, square at the baseline
    return "M" + x + "," + base + " V" + (top + r) + " Q" + x + "," + top + " " + (x + r) + "," + top +
      " H" + (x + w - r) + " Q" + (x + w) + "," + top + " " + (x + w) + "," + (top + r) + " V" + base + " Z";
  }

  function hideTip() { $("vizTip").hidden = true; }

  function showTip(row, centerX, width) {
    var tip = $("vizTip");
    tip.replaceChildren();
    var title = document.createElement("div");
    title.className = "viz-tip-title";
    title.textContent = longMonth(row.period);
    tip.appendChild(title);

    [["Sales", row.revenue, "s1"], ["Costs", row.costs, "s2"], ["Profit", row.revenue - row.costs, "profit"]].forEach(function (item) {
      var line = document.createElement("div");
      line.className = "viz-tip-row";
      var key = document.createElement("i");
      key.className = "viz-tip-key " + item[2];
      var value = document.createElement("strong");
      value.textContent = rand(item[1]);
      var label = document.createElement("span");
      label.textContent = item[0];
      line.appendChild(key);
      line.appendChild(value);
      line.appendChild(label);
      tip.appendChild(line);
    });

    tip.hidden = false;
    var w = tip.offsetWidth;
    tip.style.left = Math.max(0, Math.min(centerX - w / 2, width - w)) + "px";
  }

  function drawChart() {
    var rows = state.rows.slice(0, 12).reverse(); // oldest to newest, last 12 months
    var wrap = $("vizWrap");
    var svg = $("vizSvg");
    svg.replaceChildren();
    hideTip();
    if (!rows.length) return;

    var W = Math.max(300, Math.floor(wrap.clientWidth) || 720);
    var H = CHART_HEIGHT;
    var m = { l: 56, r: 8, t: 12, b: 34 };
    var plotW = W - m.l - m.r;
    var plotH = H - m.t - m.b;
    var base = m.t + plotH;
    var maxValue = Math.max.apply(null, rows.map(function (r) { return Math.max(Number(r.revenue), Number(r.costs)); }));
    var scale = niceScale(maxValue);
    var compact = scale.top >= 10000;
    var groupW = plotW / rows.length;
    var barW = Math.min(24, groupW * 0.32);

    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    svg.setAttribute("aria-label",
      "Column chart of sales and costs for the last " + rows.length + " months. The figures are in the table below.");

    // Gridlines and y-axis labels
    for (var v = 0; v <= scale.top + 1e-9; v += scale.step) {
      var y = base - (v / scale.top) * plotH;
      svg.appendChild(el("line", { x1: m.l, x2: W - m.r, y1: y, y2: y, class: v === 0 ? "viz-axis" : "viz-grid" }));
      svg.appendChild(el("text", { x: m.l - 8, y: y + 4, "text-anchor": "end" }, axisLabel(v, compact)));
    }

    // Skip some month labels when the columns are narrow
    var labelEvery = Math.ceil(46 / groupW);

    rows.forEach(function (row, i) {
      var gx = m.l + i * groupW;
      var cx = gx + groupW / 2;
      var sales = Number(row.revenue);
      var costs = Number(row.costs);

      [[sales, cx - 1 - barW, "viz-bar-s1"], [costs, cx + 1, "viz-bar-s2"]].forEach(function (bar) {
        var h = (bar[0] / scale.top) * plotH;
        if (h > 0) svg.appendChild(el("path", { d: columnPath(bar[1], barW, base - h, base), class: bar[2] }));
      });

      if ((rows.length - 1 - i) % labelEvery === 0) {
        svg.appendChild(el("text", { x: cx, y: H - 12, "text-anchor": "middle" }, shortMonth(row.period)));
      }

      // Hover and keyboard target: the whole month, much bigger than the columns
      var hit = el("rect", {
        x: gx, y: m.t, width: groupW, height: plotH, class: "viz-hit", tabindex: "0", role: "img",
        "aria-label": longMonth(row.period) + ": sales " + rand(sales) + ", costs " + rand(costs) + ", profit " + rand(sales - costs)
      });
      hit.addEventListener("pointerenter", function () { showTip(row, cx, W); });
      hit.addEventListener("pointermove", function () { showTip(row, cx, W); });
      hit.addEventListener("focus", function () { showTip(row, cx, W); });
      hit.addEventListener("pointerleave", hideTip);
      hit.addEventListener("blur", hideTip);
      svg.appendChild(hit);
    });
  }

  /* ---------- Table ---------- */

  function cell(text, className) {
    var td = document.createElement("td");
    td.textContent = text == null ? "" : text;
    if (className) td.className = className;
    return td;
  }

  function startEdit(row) {
    $("nMonth").value = row.period.slice(0, 7);
    $("nSales").value = row.revenue;
    $("nCosts").value = row.costs;
    $("nNotes").value = row.notes || "";
    $("numbersMsg").textContent = "";
    $("numbersForm").scrollIntoView({ block: "center" });
    $("nSales").focus();
  }

  function renderTable() {
    var body = $("numbersRows");
    body.replaceChildren();
    $("numbersEmpty").hidden = state.rows.length > 0;
    $("numbersTable").parentNode.hidden = state.rows.length === 0;
    $("vizRoot").hidden = state.rows.length === 0;

    state.rows.forEach(function (row) {
      var tr = document.createElement("tr");
      tr.appendChild(cell(longMonth(row.period)));
      tr.appendChild(cell(rand(row.revenue)));
      tr.appendChild(cell(rand(row.costs)));
      tr.appendChild(cell(rand(row.revenue - row.costs)));
      tr.appendChild(cell(row.notes, "msg"));
      var action = document.createElement("td");
      var edit = document.createElement("button");
      edit.type = "button";
      edit.className = "link-btn";
      edit.textContent = "Edit";
      edit.setAttribute("aria-label", "Edit " + longMonth(row.period));
      edit.addEventListener("click", function () { startEdit(row); });
      action.appendChild(edit);
      var del = document.createElement("button");
      del.type = "button";
      del.className = "link-btn";
      del.textContent = "Delete";
      del.setAttribute("aria-label", "Delete " + longMonth(row.period));
      del.addEventListener("click", function () { deleteMonth(row, del); });
      action.appendChild(del);
      tr.appendChild(action);
      body.appendChild(tr);
    });
  }

  /* ---------- Loading and saving ---------- */

  function load() {
    // Ignore responses that belong to an earlier request or business selection.
    var version = ++state.loadVersion;
    var businessId = state.businessId;
    var wrap = $("vizWrap");
    if (!businessId) {
      wrap.classList.remove("is-loading");
      return Promise.resolve();
    }
    wrap.classList.add("is-loading"); // keep the old picture, dimmed, while refreshing
    return db
      .from("business_metrics")
      .select("id, period, revenue, costs, notes")
      .eq("business_id", businessId)
      .order("period", { ascending: false })
      .then(function (res) {
        if (version !== state.loadVersion || businessId !== state.businessId) return;
        wrap.classList.remove("is-loading");
        if (res.error) {
          showMessage("Could not load the numbers. Please refresh the page.", false);
          return;
        }
        state.rows = res.data.map(function (r) {
          return { id: r.id, period: r.period, revenue: Number(r.revenue) || 0, costs: Number(r.costs) || 0, notes: r.notes };
        });
        renderTable();
        drawChart();
      }, function () {
        if (version !== state.loadVersion || businessId !== state.businessId) return;
        wrap.classList.remove("is-loading");
        showMessage("Could not load the numbers. Please refresh the page.", false);
      });
  }

  function showMessage(text, ok) {
    var box = $("numbersMsg");
    box.textContent = text;
    box.className = "auth-message" + (ok ? " is-ok" : "");
  }

  function deleteMonth(row, button) {
    if (!window.confirm("Delete the numbers for " + longMonth(row.period) + "? This cannot be undone.")) return;
    showMessage("", false);
    button.disabled = true;
    var selection = state.selectionVersion;
    // .select() returns the rows really deleted, so a refusal by the database is not shown as success.
    db.from("business_metrics")
      .delete()
      .eq("id", row.id)
      .eq("business_id", state.businessId)
      .select("id")
      .then(function (res) {
        button.disabled = false;
        if (selection !== state.selectionVersion) return;
        if (res.error || !res.data || res.data.length === 0) {
          showMessage("Could not delete that month. Please try again.", false);
          return;
        }
        showMessage("Deleted " + longMonth(row.period) + ".", true);
        load();
      }, function () {
        button.disabled = false;
        if (selection !== state.selectionVersion) return;
        showMessage("Could not delete that month. Please try again.", false);
      });
  }

  function readAmount(id) {
    var text = $(id).value;
    if (text === "") return null;
    var n = Number(text);
    return isNaN(n) || n < 0 ? NaN : n;
  }

  function onSubmit(event) {
    event.preventDefault();
    showMessage("", false);

    var month = $("nMonth").value; // looks like 2026-11
    var sales = readAmount("nSales");
    var costs = readAmount("nCosts");
    var notes = $("nNotes").value.trim();

    if (!/^\d{4}-\d{2}$/.test(month)) return showMessage("Choose the month.", false);
    if (sales === null || isNaN(sales)) return showMessage("Enter the sales for the month, or 0 if there were none.", false);
    if (costs === null || isNaN(costs)) return showMessage("Enter the costs for the month, or 0 if there were none.", false);

    var businessId = state.businessId;
    if (!businessId) return showMessage("Choose a business.", false);
    var selection = state.selectionVersion;
    var period = month + "-01";
    var button = $("numbersBtn");
    button.disabled = true;
    db.from("business_metrics")
      .upsert(
        { business_id: businessId, period: period, revenue: sales, costs: costs, notes: notes || null },
        { onConflict: "business_id,period" }
      )
      .then(function (res) {
        button.disabled = false;
        if (selection !== state.selectionVersion) return;
        if (res.error) {
          showMessage("Could not save the numbers. Please try again.", false);
          return;
        }
        $("numbersForm").reset();
        showMessage("Saved " + longMonth(period) + ".", true);
        load();
      }, function () {
        button.disabled = false;
        if (selection !== state.selectionVersion) return;
        showMessage("Could not save the numbers. Please try again.", false);
      });
  }

  /* ---------- Start ---------- */

  function currentMonth() {
    var now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 7);
  }

  function start() {
    if (!state.businessId) {
      showMessage("Your account is not linked to a business yet. Ask Sanele to link it.", false);
      return;
    }
    $("nMonth").max = currentMonth();
    $("numbersForm").hidden = false;
    $("numbersHint").hidden = false;
    $("numbersForm").addEventListener("submit", onSubmit);

    var resizeQueued = false;
    var redraw = function () {
      if (resizeQueued) return;
      resizeQueued = true;
      requestAnimationFrame(function () { resizeQueued = false; drawChart(); });
    };
    if (window.ResizeObserver) new ResizeObserver(redraw).observe($("vizWrap"));
    else window.addEventListener("resize", redraw);

    load();
  }

  window.initNumbers = function (options) {
    state.isOwner = !!options.isOwner;
    state.businessId = options.businessId || null;

    if (!state.isOwner) return start();

    // The owner can look at any business, and chooses which one here.
    var select = $("nBusiness");

    function fetchBusinesses() {
      return db.from("businesses").select("id, name").order("name").then(function (res) { return res.data || []; });
    }
    function fillBusinesses(list) {
      select.replaceChildren();
      list.forEach(function (b) {
        var option = document.createElement("option");
        option.value = b.id;
        option.textContent = b.name;
        if (b.id === state.businessId) option.selected = true;
        select.appendChild(option);
      });
      $("nBusinessRow").hidden = list.length < 2;
    }

    function switchBusiness(id) {
      if (id === state.businessId) return;
      state.businessId = id || null;
      state.selectionVersion++;
      state.rows = [];
      showMessage("", false);
      $("numbersForm").reset();
      $("numbersForm").hidden = !state.businessId;
      $("numbersHint").hidden = !state.businessId;
      renderTable();
      drawChart();
      load();
    }

    fetchBusinesses().then(function (list) {
      if (!list.some(function (b) { return b.id === state.businessId; })) {
        state.businessId = list.length ? list[0].id : null;
      }
      fillBusinesses(list);
      select.addEventListener("change", function () {
        switchBusiness(select.value);
      });
      // A new client was created: add their business to the picker, keeping the current choice.
      document.addEventListener("businesses-changed", function () {
        fetchBusinesses().then(function (fresh) {
          fillBusinesses(fresh);
          // If the business being viewed was deleted, move to whichever one the picker now shows.
          switchBusiness(select.value);
        });
      });
      start();
    });
  };
})();
