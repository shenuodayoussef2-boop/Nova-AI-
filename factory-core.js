/* ============================================================================
   factory-core.js — عقل «إدارة المصنع» في يوفيا
   دوال حسابية خالصة (من غير DOM): بتاخد صفوف البيانات وترجّع أرقام وقرارات.
   كل حاجة بتتحسب من بيانات المستخدم نفسه؛ مفيش رقم بيتخترع.
   ========================================================================== */
(function (root) {
  'use strict';

  /* ---------- 1) قراءة CSV ---------- */
  function parseCSV(text) {
    var s = String(text == null ? '' : text).replace(/^\uFEFF/, '');
    var delim = guessDelim(s);
    var rows = [], row = [], cell = '', q = false, i = 0;
    while (i < s.length) {
      var c = s[i];
      if (q) {
        if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i += 2; continue; } q = false; i++; continue; }
        cell += c; i++; continue;
      }
      if (c === '"') { q = true; i++; continue; }
      if (c === delim) { row.push(cell); cell = ''; i++; continue; }
      if (c === '\n' || c === '\r') {
        if (c === '\r' && s[i + 1] === '\n') i++;
        row.push(cell); cell = '';
        if (row.some(function (x) { return String(x).trim() !== ''; })) rows.push(row);
        row = []; i++; continue;
      }
      cell += c; i++;
    }
    row.push(cell);
    if (row.some(function (x) { return String(x).trim() !== ''; })) rows.push(row);
    if (!rows.length) return { headers: [], rows: [] };
    var headers = rows[0].map(function (h) { return String(h).trim(); });
    var out = [];
    for (var r = 1; r < rows.length; r++) {
      var o = {};
      for (var k = 0; k < headers.length; k++) o[headers[k]] = rows[r][k] == null ? '' : String(rows[r][k]).trim();
      out.push(o);
    }
    return { headers: headers, rows: out };
  }
  function guessDelim(s) {
    var head = s.split(/\r?\n/).slice(0, 3).join('\n');
    var counts = { ',': 0, ';': 0, '\t': 0 };
    for (var i = 0; i < head.length; i++) if (counts[head[i]] !== undefined) counts[head[i]]++;
    return Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; })[0];
  }

  /* ---------- 2) أدوات أرقام ---------- */
  function num(v) {
    if (v == null || v === '') return null;
    var s = String(v).trim()
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); })
      .replace(/[٬,\s]/g, '')
      .replace(/[^\d.\-]/g, '');
    if (s === '' || s === '-' || s === '.') return null;
    var x = Number(s);
    return isFinite(x) ? x : null;
  }
  function dateOf(v) {
    if (!v) return null;
    var s = String(v).trim();
    var m = /^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/.exec(s); // d/m/y
    if (m) {
      var y = Number(m[3]); if (y < 100) y += 2000;
      var d = new Date(y, Number(m[2]) - 1, Number(m[1]));
      if (!isNaN(d)) return d;
    }
    var t = Date.parse(s.replace(' ', 'T'));
    return isNaN(t) ? null : new Date(t);
  }
  function dayKey(d) { return d ? d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate() : ''; }
  function round(n, p) { var f = Math.pow(10, p == null ? 2 : p); return Math.round(Number(n || 0) * f) / f; }
  function norm(s) { return String(s == null ? '' : s).toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[^\p{L}\p{N}]+/gu, ''); }

  /* ---------- 3) معرفة نوع البيانات من الأعمدة ---------- */
  var SYN = {
    date: ['تاريخ', 'يوم', 'date', 'day', 'وقت', 'time'],
    product: ['منتج', 'الصنف', 'صنف', 'product', 'item', 'sku', 'كود'],
    qty: ['كمية', 'الكمية', 'عدد', 'qty', 'quantity', 'units'],
    cost: ['تكلفة', 'cost', 'سعرالتكلفة'],
    price: ['سعر', 'price', 'سعرالبيع', 'بيع'],
    waste: ['هدر', 'تالف', 'waste', 'scrap', 'مرتجع'],
    downtime: ['توقف', 'عطل', 'downtime', 'توقفح', 'stoppage'],
    machine: ['ماكينة', 'خط', 'machine', 'line', 'معدة'],
    hours: ['ساعة', 'ساعات', 'hours', 'مدة', 'duration'],
    energy: ['كهربا', 'كهرباء', 'طاقة', 'energy', 'kwh'],
    stock: ['مخزون', 'رصيد', 'stock', 'المتاح', 'onhand'],
    reorder: ['حدالطلب', 'reorder', 'حدادني'],
    order: ['طلبية', 'اوردر', 'order', 'طلب'],
    late: ['غرامة', 'تأجيل', 'late', 'penalty', 'تاخير'],
    maintenance: ['صيانة', 'maintenance', 'اصلاح'],
    sensor: ['حساس', 'حرارة', 'اهتزاز', 'sensor', 'temp', 'vibration', 'pressure']
  };
  function has(hay, list) { var h = norm(hay); return list.some(function (w) { return h.indexOf(norm(w)) !== -1; }); }
  function detectType(headers) {
    var H = headers.map(norm).join('|');
    var score = { production: 0, orders: 0, inventory: 0, cost: 0, maintenance: 0, sensors: 0 };
    if (has(H, SYN.qty) && (has(H, SYN.date) || has(H, SYN.product))) score.production += 2;
    if (has(H, SYN.waste)) score.production += 2;
    if (has(H, SYN.order)) score.orders += 3;
    if (has(H, SYN.price) && has(H, SYN.qty)) score.orders += 1;
    if (has(H, SYN.late)) score.orders += 2;
    if (has(H, SYN.stock)) score.inventory += 3;
    if (has(H, SYN.reorder)) score.inventory += 2;
    if (has(H, SYN.cost) && has(H, SYN.product)) score.cost += 2;
    if (has(H, SYN.machine) && (has(H, SYN.maintenance) || has(H, SYN.downtime))) score.maintenance += 3;
    if (has(H, SYN.sensor)) score.sensors += 3;
    var best = null, bv = 0;
    Object.keys(score).forEach(function (k) { if (score[k] > bv) { bv = score[k]; best = k; } });
    return bv >= 2 ? best : null;
  }

  /* ---------- 4) تجميع الإنتاج ---------- */
  function byProduct(rows, qtyKeys) {
    var out = {};
    rows.forEach(function (r) {
      var name = firstOf(r, SYN.product) || '—';
      var q = 0, found = false;
      (qtyKeys || SYN.qty).forEach(function (k) { var v = pick(r, k); if (v != null) { q += v; found = true; } });
      if (!found) return;
      out[name] = (out[name] || 0) + q;
    });
    return out;
  }
  function pick(row, synList) {
    var keys = Object.keys(row);
    for (var i = 0; i < keys.length; i++) {
      var nk = norm(keys[i]);
      for (var j = 0; j < synList.length; j++) {
        if (nk === norm(synList[j])) { var v = num(row[keys[i]]); if (v != null) return v; }
      }
    }
    for (var i2 = 0; i2 < keys.length; i2++) {
      var nk2 = norm(keys[i2]);
      for (var j2 = 0; j2 < synList.length; j2++) {
        if (nk2.indexOf(norm(synList[j2])) !== -1) { var v2 = num(row[keys[i2]]); if (v2 != null) return v2; }
      }
    }
    return null;
  }
  function firstOf(row, synList) {
    var keys = Object.keys(row);
    for (var i = 0; i < keys.length; i++) {
      var nk = norm(keys[i]);
      for (var j = 0; j < synList.length; j++) {
        if (nk.indexOf(norm(synList[j])) !== -1) { var v = String(row[keys[i]] || '').trim(); if (v) return v; }
      }
    }
    return '';
  }

  function production(rows) {
    var days = {}, total = 0, wasteTotal = 0, wasteValue = 0, hoursTotal = 0, energyTotal = 0;
    rows.forEach(function (r) {
      var d = dateOf(firstOf(r, SYN.date));
      var k = d ? dayKey(d) : '—';
      var q = pick(r, SYN.qty) || 0;
      var w = pick(r, SYN.waste) || 0;
      var h = pick(r, SYN.hours);
      var e = pick(r, SYN.energy);
      days[k] = days[k] || { qty: 0, waste: 0, hours: 0, energy: 0 };
      days[k].qty += q; days[k].waste += w;
      if (h != null) days[k].hours += h;
      if (e != null) days[k].energy += e;
      total += q; wasteTotal += w;
      if (h != null) hoursTotal += h;
      if (e != null) energyTotal += e;
    });
    var dayKeys = Object.keys(days).filter(function (k) { return k !== '—'; }).sort();
    var perDay = dayKeys.map(function (k) { return days[k].qty; });
    var avg = perDay.length ? perDay.reduce(function (a, b) { return a + b; }, 0) / perDay.length : 0;
    return {
      rows: rows.length, totalQty: round(total), wasteQty: round(wasteTotal),
      wastePct: total ? round(wasteTotal / total * 100, 1) : null,
      days: dayKeys.length, avgPerDay: round(avg, 1),
      hours: hoursTotal ? round(hoursTotal, 1) : null,
      energy: energyTotal ? round(energyTotal, 1) : null,
      byProduct: byProduct(rows),
      daily: dayKeys.map(function (k) { return { day: k, qty: round(days[k].qty), waste: round(days[k].waste) }; })
    };
  }

  /* ---------- 5) الطلبيات: الربح وربح الساعة ---------- */
  function orders(rows) {
    var list = rows.map(function (r, i) {
      var id = firstOf(r, SYN.order) || ('#' + (i + 1));
      var qty = pick(r, SYN.qty) || 0;
      var price = pick(r, SYN.price);
      var cost = pick(r, SYN.cost);
      var hours = pick(r, SYN.hours);
      var late = pick(r, SYN.late) || 0;
      var profit = (price != null && cost != null) ? (price - cost) * (price > cost && qty > 1 && price < cost * 5 ? 1 : 1) : null;
      if (price != null && cost != null) profit = (price - cost) * (qty || 1);
      var perHour = (profit != null && hours && hours > 0) ? profit / hours : null;
      return {
        id: id, qty: round(qty), price: price, cost: cost, hours: hours,
        latePenalty: late, profit: profit == null ? null : round(profit),
        profitPerHour: perHour == null ? null : round(perHour),
        netAfterPenalty: profit == null ? null : round(profit - late)
      };
    });
    var withProfit = list.filter(function (o) { return o.netAfterPenalty != null; });
    var byProfit = withProfit.slice().sort(function (a, b) { return b.netAfterPenalty - a.netAfterPenalty; });
    var byHour = withProfit.filter(function (o) { return o.profitPerHour != null; }).sort(function (a, b) { return b.profitPerHour - a.profitPerHour; });
    return {
      rows: list.length, list: list,
      best: byProfit[0] || null, worst: byProfit[byProfit.length - 1] || null,
      bestPerHour: byHour[0] || null, worstPerHour: byHour[byHour.length - 1] || null,
      totalProfit: withProfit.length ? round(withProfit.reduce(function (a, o) { return a + o.netAfterPenalty; }, 0)) : null,
      lossMaking: withProfit.filter(function (o) { return o.netAfterPenalty < 0; }).length,
      withProfit: withProfit.length
    };
  }

  /* ---------- 6) المخزون ---------- */
  function inventory(rows, dailyUse) {
    var list = rows.map(function (r) {
      var name = firstOf(r, SYN.product) || '—';
      var qty = pick(r, SYN.stock);
      var reorder = pick(r, SYN.reorder);
      var cost = pick(r, SYN.cost);
      var use = dailyUse && dailyUse[name] ? dailyUse[name] : null;
      var daysLeft = (use && qty != null && use > 0) ? qty / use : null;
      return {
        name: name, qty: qty, reorder: reorder,
        value: (qty != null && cost != null) ? round(qty * cost) : null,
        daysLeft: daysLeft == null ? null : round(daysLeft, 1),
        suggested: (reorder != null && qty != null && qty <= reorder) ? round(Math.max(reorder * 2 - qty, reorder)) : null
      };
    });
    var valued = list.filter(function (x) { return x.value != null; });
    return {
      rows: list.length, list: list,
      totalValue: valued.length ? round(valued.reduce(function (a, x) { return a + x.value; }, 0)) : null,
      low: list.filter(function (x) { return x.suggested != null; }),
      nearOut: list.filter(function (x) { return x.daysLeft != null && x.daysLeft <= 7; }),
      stagnant: list.filter(function (x) { return x.daysLeft == null && x.qty > 0 && x.reorder != null && x.qty > x.reorder * 3; })
    };
  }

  /* ---------- 7) التكلفة الحقيقية والهامش ---------- */
  function trueCost(rows, soldPrice) {
    var list = rows.map(function (r) {
      var name = firstOf(r, SYN.product) || '—';
      var cost = pick(r, SYN.cost);
      var price = pick(r, SYN.price) || (soldPrice && soldPrice[name]) || null;
      var margin = (price != null && cost != null && price > 0) ? (price - cost) / price * 100 : null;
      return { name: name, cost: cost, price: price, margin: margin == null ? null : round(margin, 1) };
    });
    var withM = list.filter(function (x) { return x.margin != null; });
    return {
      rows: list.length, list: list, withMargin: withM.length,
      lossMaking: withM.filter(function (x) { return x.margin < 0; }),
      thin: withM.filter(function (x) { return x.margin >= 0 && x.margin < 10; }),
      best: withM.slice().sort(function (a, b) { return b.margin - a.margin; })[0] || null
    };
  }

  /* ---------- 8) توقف الخطوط: مخاطرة 7 أيام ---------- */
  function maintenance(rows, horizonDays) {
    var H = horizonDays || 7;
    var byMachine = {};
    rows.forEach(function (r) {
      var m = firstOf(r, SYN.machine) || '—';
      var d = dateOf(firstOf(r, SYN.date));
      var down = pick(r, SYN.downtime) || 0;
      var hrs = pick(r, SYN.hours) || 0;
      byMachine[m] = byMachine[m] || { stops: 0, downtime: 0, last: null, hours: 0 };
      byMachine[m].stops++;
      byMachine[m].downtime += down || hrs;
      byMachine[m].hours += hrs;
      if (d && (!byMachine[m].last || d > byMachine[m].last)) byMachine[m].last = d;
    });
    var now = new Date();
    var list = Object.keys(byMachine).map(function (m) {
      var o = byMachine[m];
      var sinceLast = o.last ? Math.round((now - o.last) / 86400000) : null;
      var perStop = o.stops ? o.downtime / o.stops : 0;
      var risk = (o.stops >= 2 && (sinceLast == null || sinceLast <= H * 2)) ? 'عالية' : (o.stops === 1 ? 'متوسطة' : 'منخفضة');
      return { machine: m, stops: o.stops, downtime: round(o.downtime, 1), avgPerStop: round(perStop, 1), daysSinceLast: sinceLast, risk: risk };
    }).sort(function (a, b) { return b.downtime - a.downtime; });
    return { rows: rows.length, list: list, high: list.filter(function (x) { return x.risk === 'عالية'; }), horizon: H };
  }

  /* ---------- 9) قرار اليوم ---------- */
  function todayDecision(prod, ords, inv) {
    var producePerDay = prod && prod.avgPerDay ? prod.avgPerDay : 0;
    // «بتبيع كام في اليوم» من الطلبيات نفسها مقسومة على عدد أيام سجل الإنتاج.
    // لو مفيش طلبيات بكميات، بنقولها صريحة إن الرقم مش معروف بدل ما نخترعه.
    var ordQty = 0, ordQtyKnown = false;
    if (ords && ords.list) ords.list.forEach(function (o) { if (o.qty) { ordQty += o.qty; ordQtyKnown = true; } });
    var days = (prod && prod.days) ? prod.days : 0;
    var sellPerDay = (ordQtyKnown && days > 0) ? ordQty / days : null;
    var daysLeft = null;
    if (inv && inv.list && inv.list.length && sellPerDay && sellPerDay > 0) {
      var qty = inv.list.reduce(function (a, x) { return a + (x.qty || 0); }, 0);
      if (qty > 0) daysLeft = round(qty / sellPerDay, 1);
    }
    var queue = (ords && ords.list ? ords.list : []).slice().sort(function (a, b) {
      var x = a.profitPerHour == null ? -1e9 : a.profitPerHour;
      var y = b.profitPerHour == null ? -1e9 : b.profitPerHour;
      return y - x;
    }).map(function (o) {
      var verdict = 'تتنفذ';
      if (o.netAfterPenalty != null && o.netAfterPenalty < 0) verdict = 'تتأجل';
      return { id: o.id, profit: o.profit, perHour: o.profitPerHour, penalty: o.latePenalty, net: o.netAfterPenalty, verdict: verdict };
    });
    var doNow = queue.filter(function (o) { return o.verdict === 'تتنفذ'; }).length;
    var postpone = queue.filter(function (o) { return o.verdict === 'تتأجل'; }).length;
    return {
      sellPerDay: sellPerDay == null ? null : round(sellPerDay, 1),
      producePerDay: round(producePerDay, 1),
      daysLeft: daysLeft, queue: queue.slice(0, 12), doNow: doNow, postpone: postpone,
      gap: sellPerDay == null ? null : round(producePerDay - sellPerDay, 1),
      sellKnown: sellPerDay != null
    };
  }

  var api = {
    parseCSV: parseCSV, detectType: detectType, num: num, dateOf: dateOf,
    production: production, orders: orders, inventory: inventory,
    trueCost: trueCost, maintenance: maintenance, todayDecision: todayDecision,
    norm: norm, round: round
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.YvFactory = api;
})(typeof window !== 'undefined' ? window : this);
