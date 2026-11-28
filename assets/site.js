/* Charts of the page. No library: each chart is an SVG rebuilt at the width of its container.
   The numbers come from assets/data.js, written by tools/build_data.py. */
(function () {
  'use strict';
  var D = window.SITE_DATA;
  if (!D) return;
  document.documentElement.classList.add('js');

  var GH = 'https://github.com/Guillaume-Beaudouin-Git/';
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  var MINUS = '−';

  function byId(id) { return document.getElementById(id); }
  function f1(v) { return v.toFixed(1); }
  function f2(v) { return v.toFixed(2); }
  function signed(v) {
    var s = Math.abs(v).toFixed(1);
    if (s === '0.0') return '0.0';
    return (v > 0 ? '+' : MINUS) + s;
  }
  function monthLabel(m) { var a = m.split('-'); return MON[+a[1] - 1] + ' ' + a[0]; }
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function longDate(iso) { var a = iso.split('-'); return (+a[2]) + ' ' + MONTHS[+a[1] - 1] + ' ' + a[0]; }
  function lin(d0, d1, r0, r1) { return function (v) { return r0 + (v - d0) / (d1 - d0) * (r1 - r0); }; }
  function path(pts) {
    return pts.map(function (p, i) { return (i ? 'L' : 'M') + f1(p[0]) + ' ' + f1(p[1]); }).join('');
  }
  function geom(W, H, m) { return { W: W, H: H, x0: m.l, x1: W - m.r, y0: H - m.b, y1: m.t }; }
  function height(W) { return Math.round(Math.max(210, Math.min(300, W * 0.5))); }
  function open(g, label, focusable) {
    return '<svg viewBox="0 0 ' + g.W + ' ' + g.H + '" width="' + g.W + '" height="' + g.H + '" role="img" aria-label="' + label + '"' +
      (focusable ? ' tabindex="0"' : '') + '>';
  }
  function grid(g, ticks, y, fmt) {
    return ticks.map(function (t) {
      return '<line class="c-grid" x1="' + g.x0 + '" x2="' + g.x1 + '" y1="' + f1(y(t)) + '" y2="' + f1(y(t)) + '"/>' +
        '<text class="c-axis" x="' + (g.x0 - 7) + '" y="' + f1(y(t) + 4) + '" text-anchor="end">' + fmt(t) + '</text>';
    }).join('');
  }
  function xlabels(g, items) {
    return items.map(function (o) {
      return '<text class="c-axis" x="' + f1(o.x) + '" y="' + (g.H - 8) + '" text-anchor="' + (o.a || 'middle') + '">' + o.t + '</text>';
    }).join('');
  }
  function press(group, button) {
    [].forEach.call(group.children, function (b) { b.setAttribute('aria-pressed', String(b === button)); });
  }

  /* Rebuild a chart whenever its container changes width. */
  function mount(host, render) {
    var last = 0;
    function go() {
      var w = Math.round(host.clientWidth);
      if (!w || w === last) return;
      last = w;
      render(Math.max(260, Math.min(w, 760)));
    }
    if ('ResizeObserver' in window) new ResizeObserver(go).observe(host);
    else window.addEventListener('resize', go);
    go();
    return function () { last = 0; go(); };
  }

  /* Pointer and keyboard reading of a chart with one mark per position. */
  function track(svg, g, xs, state, show) {
    function set(i) { state.i = Math.max(0, Math.min(xs.length - 1, i)); show(state.i); }
    function at(e) {
      var r = svg.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * g.W, best = 0, d = Infinity;
      for (var k = 0; k < xs.length; k++) { var dd = Math.abs(xs[k] - x); if (dd < d) { d = dd; best = k; } }
      set(best);
    }
    svg.addEventListener('pointermove', at);
    svg.addEventListener('pointerdown', at);
    svg.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') { set(state.i - 1); e.preventDefault(); }
      else if (e.key === 'ArrowRight') { set(state.i + 1); e.preventDefault(); }
      else if (e.key === 'Home') { set(0); e.preventDefault(); }
      else if (e.key === 'End') { set(xs.length - 1); e.preventDefault(); }
    });
    set(state.i == null ? xs.length - 1 : state.i);
  }

  /* ---------- Electricity: the model's response to temperature ---------- */
  function tempChart() {
    var host = byId('c-temp'), out = byId('r-temp'), slider = byId('i-temp'), day = byId('i-day');
    var M = D.elec.model, T0 = +slider.min, T1 = +slider.max, parts = null;
    function gw(t, d) {
      return M.intercept + M.weekday[d] + M.heat * Math.max(0, M.heat_base - t) + M.cool * Math.max(0, t - M.cool_base);
    }
    function show() {
      if (!parts) return;
      var t = +slider.value, d = +day.value, v = gw(t, d), x = parts.x(t), y = parts.y(v);
      parts.guide.setAttribute('x1', f1(x)); parts.guide.setAttribute('x2', f1(x));
      parts.pt.setAttribute('cx', f1(x)); parts.pt.setAttribute('cy', f1(y));
      var s = 'At ' + f1(t) + ' °C on a ' + DAYS[d] + ', the model gives ' + f1(v) + ' GW of average consumption';
      if (t < M.heat_base) s += ': ' + f1(M.heat * (M.heat_base - t)) + ' GW of it for the ' + f1(M.heat_base - t) + ' degrees below ' + M.heat_base + ' °C.';
      else if (t > M.cool_base) s += ': ' + f1(M.cool * (t - M.cool_base)) + ' GW of it for the ' + f1(t - M.cool_base) + ' degrees above ' + M.cool_base + ' °C.';
      else s += '. Between ' + M.heat_base + ' and ' + M.cool_base + ' °C, temperature adds nothing.';
      out.textContent = s;
    }
    var again = mount(host, function (W) {
      var g = geom(W, height(W), { l: 40, r: 14, t: 14, b: 30 });
      var x = lin(T0, T1, g.x0, g.x1), y = lin(30, 100, g.y0, g.y1), d = +day.value;
      var knots = [T0, M.heat_base, M.cool_base, T1].map(function (t) { return [x(t), y(gw(t, d))]; });
      host.innerHTML = open(g, 'Modelled daily consumption against temperature', false) +
        grid(g, [40, 60, 80, 100], y, String) +
        xlabels(g, [0, 5, 10, 15, 20, 25].map(function (t) { return { x: x(t), t: t + '°' }; })) +
        [M.heat_base, M.cool_base].map(function (t) {
          return '<line class="c-mark" x1="' + f1(x(t)) + '" x2="' + f1(x(t)) + '" y1="' + g.y1 + '" y2="' + g.y0 + '"/>';
        }).join('') +
        '<path class="c-line c-acc" pathLength="1" d="' + path(knots) + '"/>' +
        '<line class="c-guide" y1="' + g.y1 + '" y2="' + g.y0 + '"/><circle class="c-pt" r="5.5"/></svg>';
      var svg = host.firstElementChild;
      parts = { x: x, y: y, guide: svg.querySelector('.c-guide'), pt: svg.querySelector('.c-pt') };
      function at(e) {
        var r = svg.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * g.W;
        var t = T0 + (px - g.x0) / (g.x1 - g.x0) * (T1 - T0);
        slider.value = String(Math.round(Math.max(T0, Math.min(T1, t)) * 2) / 2);
        show();
      }
      svg.addEventListener('pointermove', at);
      svg.addEventListener('pointerdown', at);
      show();
    });
    slider.addEventListener('input', show);
    day.addEventListener('change', again);
  }

  /* ---------- Electricity: walk-forward errors by year ---------- */
  function walkChart() {
    var host = byId('c-walk'), out = byId('r-walk'), seg = byId('s-walk'), cap = byId('a-walk');
    var data = D.elec.walk, st = { i: null, key: 'bias' };
    var again = mount(host, function (W) {
      var g = geom(W, height(W), { l: 40, r: 14, t: 14, b: 30 }), n = data.length, bw = (g.x1 - g.x0) / n, w = Math.min(46, bw * 0.62);
      var bias = st.key === 'bias', y = bias ? lin(-7, 1, g.y0, g.y1) : lin(0, 8, g.y0, g.y1);
      function cx(i) { return g.x0 + (i + 0.5) * bw; }
      host.innerHTML = open(g, bias ? 'Mean error of the demand model by year' : 'Mean absolute daily error of the demand model by year', true) +
        grid(g, bias ? [-6, -4, -2, 0] : [0, 2, 4, 6, 8], y, function (t) { return (t < 0 ? MINUS + Math.abs(t) : t) + '%'; }) +
        xlabels(g, data.map(function (d, i) { return { x: cx(i), t: W < 420 ? '’' + String(d.y).slice(2) : String(d.y) }; })) +
        data.map(function (d, i) {
          var v = d[st.key], top = y(Math.max(v, 0)), bottom = y(Math.min(v, 0));
          return '<rect class="c-col" x="' + f1(cx(i) - w / 2) + '" y="' + f1(top) + '" width="' + f1(w) + '" height="' + f1(Math.max(bottom - top, 1.5)) + '"/>';
        }).join('') +
        '<line class="c-zero" x1="' + g.x0 + '" x2="' + g.x1 + '" y1="' + f1(y(0)) + '" y2="' + f1(y(0)) + '"/></svg>';
      var svg = host.firstElementChild, cols = [].slice.call(svg.querySelectorAll('.c-col'));
      cap.textContent = bias ? "Mean error by year (actual minus model), % of the model's prediction" : "Mean absolute daily error by year, % of the model's prediction";
      track(svg, g, data.map(function (d, i) { return cx(i); }), st, function (i) {
        cols.forEach(function (c, k) { c.classList.toggle('on', k === i); });
        var d = data[i];
        out.textContent = d.y + ' · model fitted on ' + d.train.replace('-', '–') + ' · mean error ' + signed(d.bias) +
          '% · mean absolute daily error ' + f1(d.mae) + '%';
      });
    });
    seg.addEventListener('click', function (e) {
      var k = e.target.getAttribute('data-k');
      if (!k) return;
      press(seg, e.target); st.key = k; again();
    });
  }

  /* ---------- Electricity: share of the perfect-foresight revenue ---------- */
  function batteryChart() {
    var host = byId('c-bat'), out = byId('r-bat'), seg = byId('s-bat'), refLabel = byId('l-bat');
    var B = D.elec.battery, data = B.years, st = { i: null, key: 's7' }, parts = null;
    function paint() {
      if (!parts) return;
      parts.bars.forEach(function (b, i) { b.style.transform = 'scaleY(' + (data[i][st.key] / 100) + ')'; });
      parts.ref.style.transform = 'translateY(' + f1(parts.y(B.all[st.key])) + 'px)';
      refLabel.textContent = 'All years: ' + Math.round(B.all[st.key]) + '%';
    }
    function read(i) {
      parts.bars.forEach(function (b, k) { b.classList.toggle('on', k === i); });
      var d = data[i], partial = d.y === data[0].y || d.y === data[data.length - 1].y;
      out.textContent = d.y + (partial ? ' (partial year)' : '') + ' · ' + f1(d[st.key]) +
        '% of the perfect-foresight revenue captured · perfect foresight: ' + f1(d.rev) + ' k€ per MW';
    }
    mount(host, function (W) {
      var g = geom(W, height(W), { l: 44, r: 14, t: 14, b: 30 }), n = data.length, bw = (g.x1 - g.x0) / n, w = bw * 0.66;
      var y = lin(0, 100, g.y0, g.y1);
      function cx(i) { return g.x0 + (i + 0.5) * bw; }
      host.innerHTML = open(g, 'Share of the perfect-foresight battery revenue captured, by year', true) +
        grid(g, [0, 25, 50, 75, 100], y, function (t) { return t + '%'; }) +
        xlabels(g, data.map(function (d, i) { return { x: cx(i), t: W < 520 ? '’' + String(d.y).slice(2) : String(d.y) }; })) +
        data.map(function (d, i) {
          return '<rect class="c-bar" x="' + f1(cx(i) - w / 2) + '" y="' + g.y1 + '" width="' + f1(w) + '" height="' + (g.y0 - g.y1) + '"/>';
        }).join('') +
        '<line class="c-ref" x1="' + g.x0 + '" x2="' + g.x1 + '" y1="0" y2="0"/></svg>';
      var svg = host.firstElementChild;
      parts = { y: y, bars: [].slice.call(svg.querySelectorAll('.c-bar')), ref: svg.querySelector('.c-ref') };
      paint();
      track(svg, g, data.map(function (d, i) { return cx(i); }), st, read);
    });
    seg.addEventListener('click', function (e) {
      var k = e.target.getAttribute('data-k');
      if (!k) return;
      press(seg, e.target); st.key = k; paint(); read(st.i);
    });
  }

  /* ---------- Carbon: cover ratio by year ---------- */
  function carbonChart() {
    var host = byId('c-carb'), out = byId('r-carb'), data = D.carbon.years, st = { i: null };
    mount(host, function (W) {
      var g = geom(W, height(W), { l: 34, r: 14, t: 14, b: 30 }), n = data.length, y = lin(0, 8, g.y0, g.y1);
      function x(i) { return g.x0 + 10 + i / (n - 1) * (g.x1 - g.x0 - 20); }
      var upper = data.map(function (d, i) { return f1(x(i)) + ' ' + f1(y(d.q75)); });
      var lower = data.map(function (d, i) { return f1(x(i)) + ' ' + f1(y(d.q25)); }).reverse();
      host.innerHTML = open(g, 'Median cover ratio of EU carbon auctions by year, with the interquartile range', true) +
        grid(g, [0, 2, 4, 6, 8], y, String) +
        xlabels(g, data.map(function (d, i) {
          return (W < 520 ? d.y % 4 === 2 : d.y % 2 === 0) ? { x: x(i), t: String(d.y) } : null;
        }).filter(Boolean)) +
        '<path class="c-band" d="M' + upper.concat(lower).join('L') + 'Z"/>' +
        '<path class="c-line c-acc" pathLength="1" d="' + path(data.map(function (d, i) { return [x(i), y(d.med)]; })) + '"/>' +
        data.map(function (d, i) { return '<circle class="c-dot" cx="' + f1(x(i)) + '" cy="' + f1(y(d.med)) + '" r="3.5"/>'; }).join('') +
        '</svg>';
      var svg = host.firstElementChild, dots = [].slice.call(svg.querySelectorAll('.c-dot'));
      track(svg, g, data.map(function (d, i) { return x(i); }), st, function (i) {
        dots.forEach(function (c, k) { c.classList.toggle('on', k === i); c.setAttribute('r', k === i ? 6 : 3.5); });
        var d = data[i], end = D.carbon.test.test[1].split('-');
        out.textContent = d.y + (i === n - 1 ? ' (to ' + (+end[2]) + ' ' + MON[+end[1] - 1] + ')' : '') + ' · median cover ratio ' + f2(d.med) + ' · half of the auctions between ' + f2(d.q25) + ' and ' + f2(d.q75) +
          ' · ' + d.n + ' auctions · ' + f1(d.bidders) + ' bidders on average';
      });
    });
  }

  /* ---------- Regimes: out-of-sample states of five models ---------- */
  function regimeChart() {
    var host = byId('c-regime'), out = byId('r-regime'), body = byId('t-regime');
    var R = D.regime, n = R.days, st = { i: null, sel: 0 };
    var first = Date.parse(R.first + 'T00:00:00Z');
    function dateAt(i) { return new Date(first + (Math.floor(i / 5) * 7 + i % 5) * 86400000); }
    function indexOf(iso) {
      var days = Math.round((Date.parse(iso + 'T00:00:00Z') - first) / 86400000);
      return Math.floor(days / 7) * 5 + Math.min(days % 7, 5);
    }
    function inRuns(runs, i) {
      for (var k = 0; k < runs.length; k++) {
        if (i < runs[k][0]) return false;
        if (i < runs[k][0] + runs[k][1]) return true;
      }
      return false;
    }
    function pct(v) { return f1(v) + '%'; }

    body.innerHTML = R.models.map(function (m, k) {
      return '<tr data-m="' + k + '"><th scope="row"><button type="button" class="rowbtn" data-m="' + k + '">' + m.name + '</button></th><td>' +
        pct(m.bal) + '</td><td>' + pct(m.recall) + '</td><td>' + pct(m.spec) + '</td><td>' + pct(m.stress) + '</td><td>' + f2(m['switch']) + '</td></tr>';
    }).join('') + R.rules.map(function (m) {
      return '<tr class="rule"><th scope="row">One-line rule: ' + m.name.charAt(0).toLowerCase() + m.name.slice(1) + '</th><td>' +
        pct(m.bal) + '</td><td>' + pct(m.recall) + '</td><td>' + pct(m.spec) + '</td><td>' + pct(m.stress) + '</td><td>' + f2(m['switch']) + '</td></tr>';
    }).join('');
    function mark() {
      [].forEach.call(body.querySelectorAll('tr[data-m]'), function (tr) {
        tr.classList.toggle('sel', +tr.getAttribute('data-m') === st.sel);
      });
    }

    var again = mount(host, function (W) {
      var ROW = 38, TOP = 20, g = { W: W, H: TOP + ROW * R.models.length + 24, x0: 1, x1: W - 1 };
      var x = lin(0, n - 1, g.x0, g.x1), bottom = TOP + ROW * R.models.length - 6;
      var s = open(g, 'Calm and stress days of five regime models, 2002 to 2026, with NBER recessions shaded', true);
      R.recessions.forEach(function (r) {
        var a = x(r.run[0]), b = x(r.run[0] + r.run[1]), wide = Math.max(b - a, 3);
        s += '<rect class="c-rec" x="' + f1(a) + '" y="' + (TOP - 4) + '" width="' + f1(wide) + '" height="' + (bottom - TOP + 8) + '"/>' +
          '<text class="c-axis" x="' + f1(a + wide / 2) + '" y="11" text-anchor="middle">' + r.from.slice(0, 4) +
          (r.to.slice(0, 4) !== r.from.slice(0, 4) ? '–' + r.to.slice(2, 4) : '') + '</text>';
      });
      R.models.forEach(function (m, k) {
        var top = TOP + k * ROW, sel = k === st.sel;
        s += '<text class="c-name' + (sel ? '' : ' dim') + '" x="' + g.x0 + '" y="' + (top + 11) + '">' + m.name + '</text>' +
          '<text class="c-axis" x="' + g.x1 + '" y="' + (top + 11) + '" text-anchor="end">' + pct(m.bal) + '</text>' +
          '<rect class="r-track" x="' + g.x0 + '" y="' + (top + 16) + '" width="' + (g.x1 - g.x0) + '" height="14"/>' +
          m.runs.map(function (r) {
            return '<rect class="r-run' + (sel ? ' sel' : '') + '" x="' + f1(x(r[0])) + '" y="' + (top + 16) + '" width="' +
              f1(Math.max(x(r[0] + r[1]) - x(r[0]), 0.7)) + '" height="14"/>';
          }).join('');
      });
      [2005, 2010, 2015, 2020, 2025].forEach(function (yr) {
        s += '<text class="c-axis" x="' + f1(x(indexOf(yr + '-01-01'))) + '" y="' + (g.H - 6) + '" text-anchor="middle">' + yr + '</text>';
      });
      s += '<line class="c-guide" y1="' + (TOP - 4) + '" y2="' + (bottom + 4) + '"/></svg>';
      host.innerHTML = s;
      var svg = host.firstElementChild, guide = svg.querySelector('.c-guide');
      function show(i) {
        st.i = Math.max(0, Math.min(n - 1, i));
        guide.setAttribute('x1', f1(x(st.i))); guide.setAttribute('x2', f1(x(st.i)));
        var d = dateAt(st.i), stress = R.models.filter(function (m) { return inRuns(m.runs, st.i); }).map(function (m) { return m.name; });
        var rec = R.recessions.some(function (r) { return st.i >= r.run[0] && st.i < r.run[0] + r.run[1]; });
        out.textContent = d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear() + (rec ? ' · NBER recession' : '') + ' · ' +
          (stress.length === 0 ? 'all five models calm' : stress.length === R.models.length ? 'all five models in stress' : 'in stress: ' + stress.join(', '));
      }
      function at(e) {
        var r = svg.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * g.W;
        show(Math.round((px - g.x0) / (g.x1 - g.x0) * (n - 1)));
      }
      svg.addEventListener('pointermove', at);
      svg.addEventListener('pointerdown', at);
      svg.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowLeft') { show(st.i - 21); e.preventDefault(); }
        else if (e.key === 'ArrowRight') { show(st.i + 21); e.preventDefault(); }
      });
      show(st.i == null ? indexOf('2008-10-10') : st.i);
    });
    body.addEventListener('click', function (e) {
      var k = e.target.getAttribute('data-m');
      if (k == null) return;
      st.sel = +k; mark(); again();
    });
    mark();
  }

  /* ---------- OAT-Bund: observed change and the part specific to France ---------- */
  function oatChart() {
    var host = byId('c-oat'), out = byId('r-oat'), box = byId('i-fr'), O = D.oat, data = O.path, st = { i: null }, parts = null;
    function read(i) {
      var d = data[i];
      parts.guide.setAttribute('x1', f1(parts.x(i))); parts.guide.setAttribute('x2', f1(parts.x(i)));
      parts.ob.setAttribute('cx', f1(parts.x(i))); parts.ob.setAttribute('cy', f1(parts.y(d.o)));
      parts.fr.setAttribute('cx', f1(parts.x(i))); parts.fr.setAttribute('cy', f1(parts.y(d.p)));
      var s = monthLabel(d.m) + ' · spread ' + f1(O.base + d.o) + ' bp';
      if (i === 0) s += ', the starting point';
      else {
        s += ' (' + signed(d.o) + ' since ' + monthLabel(O.base_month) + ')';
        if (box.checked) s += ' · specific to France ' + signed(d.p) + ' bp, nominal 95% interval ' + f1(d.lo) + ' to ' + f1(d.hi);
      }
      out.textContent = s;
    }
    function toggle() {
      if (!parts) return;
      [parts.group, parts.fr].forEach(function (e) { if (box.checked) e.removeAttribute('hidden'); else e.setAttribute('hidden', ''); });
      read(st.i);
    }
    mount(host, function (W) {
      var g = geom(W, height(W), { l: 44, r: 14, t: 14, b: 30 }), n = data.length, y = lin(-10, 130, g.y0, g.y1);
      function x(i) { return g.x0 + i / (n - 1) * (g.x1 - g.x0); }
      var ticks = [[0, 'start'], [8, 'middle'], [20, 'middle'], [n - 1, 'end']];
      var upper = data.map(function (d, i) { return f1(x(i)) + ' ' + f1(y(d.hi)); });
      var lower = data.map(function (d, i) { return f1(x(i)) + ' ' + f1(y(d.lo)); }).reverse();
      host.innerHTML = open(g, 'Change in the OAT-Bund spread since May 2024: observed, and the part specific to France', true) +
        grid(g, [0, 25, 50, 75, 100, 125], y, function (t) { return (t > 0 ? '+' : '') + t; }) +
        xlabels(g, ticks.map(function (t) { return { x: x(t[0]), t: monthLabel(data[t[0]].m), a: t[1] }; })) +
        '<g class="g-fr"><path class="c-band" d="M' + upper.concat(lower).join('L') + 'Z"/>' +
        '<path class="c-line c-acc" pathLength="1" d="' + path(data.map(function (d, i) { return [x(i), y(d.p)]; })) + '"/></g>' +
        '<path class="c-line c-ink" pathLength="1" d="' + path(data.map(function (d, i) { return [x(i), y(d.o)]; })) + '"/>' +
        '<line class="c-guide" y1="' + g.y1 + '" y2="' + g.y0 + '"/><circle class="c-pt fr" r="5"/><circle class="c-pt ob" r="5"/></svg>';
      var svg = host.firstElementChild;
      parts = { x: x, y: y, guide: svg.querySelector('.c-guide'), ob: svg.querySelector('.c-pt.ob'), fr: svg.querySelector('.c-pt.fr'), group: svg.querySelector('.g-fr') };
      track(svg, g, data.map(function (d, i) { return x(i); }), st, read);
      toggle();
    });
    box.addEventListener('change', toggle);
  }

  /* ---------- Provenance and first drawing ---------- */
  [].forEach.call(document.querySelectorAll('[data-src]'), function (node) {
    var name = node.getAttribute('data-src'), s = D.sources[name];
    if (!s) return;
    node.innerHTML = '<a href="' + GH + name + '/tree/' + s.commit + '">' + name + ' at commit <code>' + s.commit + '</code></a> (' + longDate(s.date) + ')';
  });
  var built = byId('built');
  if (built) built.textContent = longDate(D.built);

  [tempChart, walkChart, batteryChart, carbonChart, regimeChart, oatChart].forEach(function (chart) {
    try { chart(); } catch (err) { if (window.console) console.error(err); }
  });

  var figs = [].slice.call(document.querySelectorAll('.fig'));
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        var f = e.target;
        io.unobserve(f);
        f.classList.add('in');
        setTimeout(function () { f.classList.remove('in'); }, 2200);
      });
    }, { threshold: 0.3 });
    figs.forEach(function (f) { io.observe(f); });
  }
})();
