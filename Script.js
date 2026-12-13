/*
 * Casio fx-82ES web calculator: keypad, display and UI logic.
 * The maths lives in engine.js (window.CalcEngine).
 */
(function () {
  'use strict';

  const E = window.CalcEngine;
  const EXP = 'ᴇ', FRAC = '⁄', MIX = '⌟';

  /* ---------- how tokens are shown on the display ---------- */
  const DISP = {
    neg: '-',
    'asin(': 'sin⁻¹(', 'acos(': 'cos⁻¹(', 'atan(': 'tan⁻¹(',
    'asinh(': 'sinh⁻¹(', 'acosh(': 'cosh⁻¹(', 'atanh(': 'tanh⁻¹(',
    'tenpow(': '10^(', 'exppow(': 'e^(',
    'sqrt(': '√(', 'cbrt(': '∛(', 'abs(': 'Abs(',
    nCr: 'C', nPr: 'P'
  };
  // tokens that continue the previous answer ("Ans") when typed right after "="
  const BIN = new Set(['+', '−', '×', '÷', '^', 'ˣ√', 'nCr', 'nPr', '²', '³', '⁻¹', '!', '%']);
  // keys that carry a red ALPHA letter
  const LETTER = { neg: 'A', dms: 'B', hyp: 'C', sin: 'D', cos: 'E', tan: 'F', lp: 'X', rp: 'Y', mplus: 'M' };
  const MAX_LEN = 99;

  /* ---------- state ---------- */
  const state = {
    on: true, shift: false, alpha: false, hyp: false,
    angle: 'deg',
    expr: [], cur: 0, overwrite: false,
    justEq: false, showResult: false, result: null, fracView: false,
    ans: 0, dms: false, eng: false,
    fracStyle: 'improper',           // 'improper' (d/c) or 'mixed' (a b/c)
    vars: { A: 0, B: 0, C: 0, D: 0, E: 0, F: 0, X: 0, Y: 0, M: 0 },
    pending: null,                   // 'STO' | 'RCL'
    menu: null,                      // 'angle' | 'setup'
    calc: null,                      // CALC prompt state
    err: null,
    history: [], hIdx: -1
  };

  try {
    const saved = JSON.parse(localStorage.getItem('fx82es') || 'null');
    if (saved) {
      if (['deg', 'rad', 'gra'].includes(saved.angle)) state.angle = saved.angle;
      if (saved.vars) Object.keys(state.vars).forEach(k => { if (typeof saved.vars[k] === 'number') state.vars[k] = saved.vars[k]; });
      if (typeof saved.ans === 'number') state.ans = saved.ans;
      if (saved.fracStyle === 'mixed') state.fracStyle = 'mixed';
    }
  } catch (e) { /* ignore */ }

  function save() {
    try {
      localStorage.setItem('fx82es', JSON.stringify({
        angle: state.angle, vars: state.vars, ans: state.ans, fracStyle: state.fracStyle
      }));
    } catch (e) { /* ignore */ }
  }

  /* ---------- keypad layout ---------- */
  const K = (id, label, shift, alpha, cls, aria) =>
    ({ id, label, shift: shift || '', alpha: alpha || '', cls: cls || '', aria: aria || '' });
  const FR = '<span class="mfr"><i></i><i></i></span>';

  const ROWS = [
    { cls: 'top', keys: [
      K('shift', 'SHIFT', '', '', 'shiftkey'), K('alpha', 'ALPHA', '', '', 'alphakey'),
      { pad: true },
      K('mode', 'MODE', 'SETUP', '', 'dark'), K('on', 'ON', '', '', 'dark')
    ] },
    { cls: 'six', keys: [
      K('calc', 'CALC'), K('abs', 'Abs'), K('xinv', 'x⁻¹', 'x!'),
      K('pi', 'π'), K('econst', 'e'), K('ran', 'Ran#')
    ] },
    { cls: 'six', keys: [
      K('frac', FR, 'a b⁄c', '', '', 'fraction'), K('sqrt', '√▯', '∛▯'), K('sq', 'x²', 'x³'),
      K('pow', 'x^▯', 'ˣ√▯'), K('log', 'log', '10ˣ'), K('ln', 'ln', 'eˣ')
    ] },
    { cls: 'six', keys: [
      K('neg', '(−)', '', 'A'), K('dms', '° ′ ″', '', 'B'), K('hyp', 'hyp', '', 'C'),
      K('sin', 'sin', 'sin⁻¹', 'D'), K('cos', 'cos', 'cos⁻¹', 'E'), K('tan', 'tan', 'tan⁻¹', 'F')
    ] },
    { cls: 'six', keys: [
      K('rcl', 'RCL', 'STO'), K('eng', 'ENG'), K('lp', '(', '%', 'X'),
      K('rp', ')', '', 'Y'), K('sd', 'S⇔D'), K('mplus', 'M+', 'M−', 'M')
    ] },
    { cls: 'five', keys: [
      K('7', '7', '', '', 'num'), K('8', '8', '', '', 'num'), K('9', '9', '', '', 'num'),
      K('del', 'DEL', 'INS', '', 'del small'), K('ac', 'AC', 'OFF', '', 'acb small')
    ] },
    { cls: 'five', keys: [
      K('4', '4', '', '', 'num'), K('5', '5', '', '', 'num'), K('6', '6', '', '', 'num'),
      K('mul', '×', 'nPr', '', 'op'), K('div', '÷', 'nCr', '', 'op')
    ] },
    { cls: 'five', keys: [
      K('1', '1', '', '', 'num'), K('2', '2', '', '', 'num'), K('3', '3', '', '', 'num'),
      K('add', '+', '', '', 'op'), K('sub', '−', '', '', 'op')
    ] },
    { cls: 'five', keys: [
      K('0', '0', '', '', 'num'), K('dot', '.', '', '', 'num'),
      K('exp', '×10<sup>x</sup>', 'π', '', 'light small'),
      K('ans', 'Ans', '', '', 'light small'), K('eq', '=', '', '', 'eq')
    ] }
  ];

  function keyHTML(k) {
    return '<div class="key" data-id="' + k.id + '">' +
      (k.shift ? '<span class="lab s">' + k.shift + '</span>' : '') +
      (k.alpha ? '<span class="lab a">' + k.alpha + '</span>' : '') +
      '<button type="button" class="btn ' + k.cls + '" aria-label="' + (k.aria || k.id) + '">' + k.label + '</button></div>';
  }
  function padHTML() {
    return '<div class="padwrap"><div class="pad">' +
      '<button type="button" class="u" data-id="up" aria-label="Up">▲</button>' +
      '<button type="button" class="d" data-id="down" aria-label="Down">▼</button>' +
      '<button type="button" class="l" data-id="left" aria-label="Left">◀</button>' +
      '<button type="button" class="r" data-id="right" aria-label="Right">▶</button>' +
      '<span class="c">REPLAY</span></div></div>';
  }

  const keysEl = document.getElementById('keys');
  keysEl.innerHTML = ROWS.map(r =>
    '<div class="krow ' + r.cls + '">' + r.keys.map(k => (k.pad ? padHTML() : keyHTML(k))).join('') + '</div>'
  ).join('');

  const lcd = document.getElementById('lcd');
  const line1 = document.getElementById('line1');
  const line2 = document.getElementById('line2');
  const indEls = {};
  document.querySelectorAll('#ind [data-ind]').forEach(el => { indEls[el.dataset.ind] = el; });

  keysEl.addEventListener('click', ev => {
    const host = ev.target.closest('[data-id]');
    if (host && keysEl.contains(host)) press(host.dataset.id);
  });

  /* ---------- editing helpers ---------- */
  function resetEntry() {
    state.justEq = false; state.showResult = false; state.result = null;
    state.dms = false; state.hIdx = -1;
  }

  function ins(tok) {
    if (state.justEq) {
      if (BIN.has(tok)) { state.expr = ['Ans']; state.cur = 1; }
      else { state.expr = []; state.cur = 0; }
    }
    resetEntry();
    if (state.expr.length >= MAX_LEN && !(state.overwrite && state.cur < state.expr.length)) return;
    if (state.overwrite && state.cur < state.expr.length) state.expr[state.cur] = tok;
    else state.expr.splice(state.cur, 0, tok);
    state.cur++;
  }

  function del() {
    if (state.justEq) { state.cur = state.expr.length; }
    resetEntry();
    if (state.cur > 0) { state.expr.splice(state.cur - 1, 1); state.cur--; }
  }

  function clearAll() {
    state.expr = []; state.cur = 0;
    resetEntry();
    state.pending = null; state.hyp = false; state.err = null;
  }

  function powerOff() { state.on = false; state.shift = state.alpha = false; }
  function powerOn() { state.on = true; clearAll(); state.menu = null; state.calc = null; }

  /* ---------- calculation ---------- */
  function ctx() { return { angle: state.angle, ans: state.ans, vars: state.vars }; }

  function showError(err) {
    if (err instanceof E.CalcError) state.err = { msg: err.message, pos: Math.min(err.pos, state.expr.length) };
    else throw err;
  }

  function equals() {
    if (!state.expr.length || state.justEq) return;
    try {
      const v = E.evaluate(state.expr, ctx());
      const flags = E.analyze(state.expr);
      state.ans = v;
      state.history.push(state.expr.slice());
      if (state.history.length > 30) state.history.shift();
      state.result = { v: v, mixed: flags.hasMixed };
      state.fracView = flags.wantsFrac && !!E.toFrac(v);
      state.showResult = true; state.justEq = true; state.dms = false; state.hIdx = -1;
      state.cur = state.expr.length;
    } catch (err) { showError(err); }
  }

  function startCalc() {
    const used = Array.from(new Set(state.expr.filter(t => /^[A-FXYM]$/.test(t))));
    if (!used.length) { equals(); return; }
    state.calc = { vars: used, i: 0, buf: '' };
  }

  function calcKey(id) {
    const c = state.calc;
    if (/^[0-9]$/.test(id)) { if (c.buf.length < 12) c.buf += id; }
    else if (id === 'dot') { if (!c.buf.includes('.')) c.buf += '.'; }
    else if (id === 'neg' || id === 'sub') { c.buf = c.buf.startsWith('-') ? c.buf.slice(1) : '-' + c.buf; }
    else if (id === 'del') c.buf = c.buf.slice(0, -1);
    else if (id === 'ac') { state.calc = null; }
    else if (id === 'eq' || id === 'down') {
      let val = c.buf === '' ? state.vars[c.vars[c.i]] : parseFloat(c.buf);
      if (isNaN(val)) return;
      state.vars[c.vars[c.i]] = val;
      c.i++; c.buf = '';
      if (c.i >= c.vars.length) { state.calc = null; equals(); }
    }
  }

  function memAdd(sign) {
    if (!state.expr.length && !state.justEq) return;
    if (!state.justEq) { equals(); if (state.err) return; }
    state.vars.M = E.round12(state.vars.M + sign * state.ans);
  }

  function sdToggle() {
    if (!state.showResult || !state.result) return;
    if (E.toFrac(state.result.v)) { state.fracView = !state.fracView; state.dms = false; }
  }

  function dmsKey() {
    if (state.showResult && state.result) { state.dms = !state.dms; return; }
    // while typing: cycle ° → ′ → ″
    let last = null, i = state.cur - 1;
    // find the last DMS symbol typed in the current number chain
    while (i >= 0 && /^(?:[0-9.]|°|′|″)$/.test(state.expr[i])) {
      if (/^(?:°|′|″)$/.test(state.expr[i])) { last = state.expr[i]; break; }
      i--;
    }
    if (last === '°') ins('′');
    else if (last === '′') ins('″');
    else ins('°');
  }

  /* ---------- menus ---------- */
  function menuKey(id) {
    if (id === 'ac' || id === 'mode' || id === 'on') { state.menu = null; return; }
    const angles = state.menu === 'angle' ? { 1: 'deg', 2: 'rad', 3: 'gra' } : { 3: 'deg', 4: 'rad', 5: 'gra' };
    if (/^[0-9]$/.test(id) && angles[id]) { state.angle = angles[id]; state.menu = null; }
    else if (state.menu === 'setup' && id === '1') { state.fracStyle = 'mixed'; state.menu = null; }
    else if (state.menu === 'setup' && id === '2') { state.fracStyle = 'improper'; state.menu = null; }
  }

  function errKey(id) {
    if (id === 'ac' || id === 'on') { clearAll(); return; }
    if (id === 'left' || id === 'right') {
      state.cur = state.err.pos; state.err = null; resetEntry();
    }
  }

  /* ---------- actions per key: n = normal, s = SHIFT, a = ALPHA ---------- */
  const T = tok => () => ins(tok);
  const ACT = {
    on: { n: () => clearAll() },
    mode: { n: () => { state.menu = 'angle'; }, s: () => { state.menu = 'setup'; } },
    calc: { n: startCalc },
    abs: { n: T('abs(') },
    xinv: { n: T('⁻¹'), s: T('!') },
    pi: { n: T('π') },
    econst: { n: T('e') },
    ran: { n: T('Ran#') },
    frac: { n: T(FRAC), s: T(MIX) },
    sqrt: { n: T('sqrt('), s: T('cbrt(') },
    sq: { n: T('²'), s: T('³') },
    pow: { n: T('^'), s: T('ˣ√') },
    log: { n: T('log('), s: T('tenpow(') },
    ln: { n: T('ln('), s: T('exppow(') },
    neg: { n: T('neg'), a: T('A') },
    dms: { n: dmsKey, a: T('B') },
    hyp: { n: () => { state.hyp = !state.hyp; }, a: T('C') },
    sin: { n: () => ins(state.hyp ? 'sinh(' : 'sin('), s: () => ins(state.hyp ? 'asinh(' : 'asin('), a: T('D') },
    cos: { n: () => ins(state.hyp ? 'cosh(' : 'cos('), s: () => ins(state.hyp ? 'acosh(' : 'acos('), a: T('E') },
    tan: { n: () => ins(state.hyp ? 'tanh(' : 'tan('), s: () => ins(state.hyp ? 'atanh(' : 'atan('), a: T('F') },
    rcl: { n: () => { state.pending = 'RCL'; }, s: () => { state.pending = 'STO'; } },
    eng: { n: () => { if (state.showResult) state.eng = !state.eng; } },
    lp: { n: T('('), s: T('%'), a: T('X') },
    rp: { n: T(')'), a: T('Y') },
    sd: { n: sdToggle },
    mplus: { n: () => memAdd(1), s: () => memAdd(-1), a: T('M') },
    del: { n: del, s: () => { state.overwrite = !state.overwrite; } },
    ac: { n: clearAll, s: powerOff },
    mul: { n: T('×'), s: T('nPr') },
    div: { n: T('÷'), s: T('nCr') },
    add: { n: T('+') },
    sub: { n: T('−') },
    dot: { n: T('.') },
    exp: { n: T(EXP), s: T('π') },
    ans: { n: T('Ans') },
    eq: { n: equals },
    left: { n: () => {
      if (state.justEq) { state.justEq = false; state.showResult = false; state.cur = state.expr.length; }
      else state.cur = Math.max(0, state.cur - 1);
    } },
    right: { n: () => {
      if (state.justEq) { state.justEq = false; state.showResult = false; state.cur = 0; }
      else state.cur = Math.min(state.expr.length, state.cur + 1);
    } },
    up: { n: () => {
      if (!state.history.length) return;
      state.hIdx = state.hIdx === -1 ? state.history.length - 1 : Math.max(0, state.hIdx - 1);
      loadHistory();
    } },
    down: { n: () => {
      if (state.hIdx === -1) return;
      if (state.hIdx < state.history.length - 1) { state.hIdx++; loadHistory(); }
    } }
  };
  for (let d = 0; d <= 9; d++) ACT[String(d)] = { n: T(String(d)) };

  function loadHistory() {
    state.expr = state.history[state.hIdx].slice();
    state.cur = state.expr.length;
    state.justEq = false; state.showResult = false; state.result = null; state.dms = false;
  }

  /* ---------- main key handler ---------- */
  function press(id) {
    if (!state.on) { if (id === 'on') { powerOn(); render(); } return; }
    if (state.err) { errKey(id); state.shift = state.alpha = false; render(); return; }
    if (state.menu) { menuKey(id); state.shift = state.alpha = false; render(); return; }
    if (state.calc) { calcKey(id); state.shift = state.alpha = false; render(); return; }

    if (id === 'shift') { state.shift = !state.shift; state.alpha = false; render(); return; }
    if (id === 'alpha') { state.alpha = !state.alpha; state.shift = false; render(); return; }

    const sh = state.shift, al = state.alpha;
    state.shift = false; state.alpha = false;

    if (state.pending) {
      const letter = LETTER[id];
      if (letter) {
        if (state.pending === 'STO') state.vars[letter] = state.ans;
        else ins(letter);
      }
      state.pending = null;
      render();
      return;
    }

    const def = ACT[id];
    const fn = def && (sh ? def.s : al ? def.a : def.n);
    if (fn) fn();
    if (id !== 'hyp' && id !== 'sin' && id !== 'cos' && id !== 'tan') state.hyp = false;
    if (id === 'sin' || id === 'cos' || id === 'tan') state.hyp = false;
    render();
  }

  /* ---------- rendering ---------- */
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  function renderExpr() {
    const toks = state.expr;
    let h = '', inExp = false, first = true;
    for (let i = 0; i <= toks.length; i++) {
      if (i === state.cur && !state.justEq) h += '<span class="caret' + (state.overwrite ? ' ow' : '') + '"></span>';
      if (i === toks.length) break;
      const tk = toks[i];
      let cls = '';
      if (tk === EXP) { inExp = true; first = true; h += '<span class="x10">×10</span>'; continue; }
      if (inExp) {
        if (/^[0-9]$/.test(tk) || (first && (tk === 'neg' || tk === '−'))) cls = 'sup';
        else inExp = false;
        first = false;
      }
      h += '<span class="t ' + cls + '">' + esc(DISP[tk] || tk) + '</span>';
    }
    line1.innerHTML = h;
    const c = line1.querySelector('.caret');
    if (c) {
      const l = c.offsetLeft, w = line1.clientWidth;
      if (l < line1.scrollLeft + 8) line1.scrollLeft = Math.max(0, l - 8);
      else if (l > line1.scrollLeft + w - 14) line1.scrollLeft = l - w + 14;
    } else line1.scrollLeft = 0;
  }

  function resultHTML() {
    const v = state.result.v;
    if (state.dms) return E.formatDMS(v, state.angle);
    if (state.fracView) {
      const fr = E.toFrac(v);
      if (fr) return E.formatFraction(fr, state.result.mixed || state.fracStyle === 'mixed');
    }
    return E.formatNumber(v, { eng: state.eng });
  }

  function render() {
    lcd.classList.toggle('off', !state.on);
    const set = (k, on) => { if (indEls[k]) indEls[k].classList.toggle('on', !!on); };
    set('S', state.shift); set('A', state.alpha); set('hyp', state.hyp);
    set('M', state.vars.M !== 0);
    set('STO', state.pending === 'STO'); set('RCL', state.pending === 'RCL');
    set('D', state.angle === 'deg'); set('R', state.angle === 'rad'); set('G', state.angle === 'gra');
    set('ENG', state.eng && state.showResult);
    set('up', state.history.length && state.hIdx !== 0);
    set('down', state.hIdx !== -1 && state.hIdx < state.history.length - 1);

    if (!state.on) { line1.innerHTML = ''; line2.innerHTML = ''; return; }

    if (state.err) {
      line1.innerHTML = '<span class="err" style="font-size:19px">' + state.err.msg + '</span>';
      line2.innerHTML = '<span class="small" style="text-align:left">[AC] : Cancel<br>[◀][▶] : Goto</span>';
      save();
      return;
    }
    if (state.menu) {
      line1.innerHTML = state.menu === 'angle'
        ? '<span class="small">Angle unit:</span>'
        : '<span class="small">SETUP  1:a b/c  2:d/c</span>';
      line2.innerHTML = state.menu === 'angle'
        ? '<span class="menu">1:Deg 2:Rad 3:Gra</span>'
        : '<span class="menu">3:Deg 4:Rad 5:Gra</span>';
      return;
    }

    renderExpr();

    if (state.calc) {
      const c = state.calc, name = c.vars[c.i];
      line2.innerHTML = '<span class="menu" style="font-size:20px">' + name + '? ' +
        esc(c.buf === '' ? E.formatNumber(state.vars[name]).replace(/<[^>]+>/g, '') : c.buf) + '</span>';
    } else if (state.showResult && state.result) {
      line2.innerHTML = resultHTML();
    } else if (!state.expr.length) {
      line2.innerHTML = '0';
    } else {
      line2.innerHTML = '';
    }
    save();
  }

  /* ---------- keyboard support ---------- */
  const KEYMAP = {
    '.': 'dot', '+': 'add', '-': 'sub', '*': 'mul', '/': 'div',
    Enter: 'eq', '=': 'eq', Backspace: 'del', Delete: 'ac', Escape: 'ac',
    ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
    '(': 'lp', ')': 'rp', '^': 'pow',
    s: 'sin', c: 'cos', t: 'tan', r: 'sqrt', l: 'log', n: 'ln', p: 'pi', e: 'econst',
    a: 'ans', x: 'sq', h: 'hyp', q: 'shift', w: 'alpha'
  };

  function flash(id) {
    const btn = document.querySelector('.key[data-id="' + id + '"] .btn, button[data-id="' + id + '"]');
    if (!btn) return;
    btn.classList.add('press');
    setTimeout(() => btn.classList.remove('press'), 120);
  }

  function typeToken(tok) {
    if (!state.on || state.err || state.menu || state.calc) return;
    state.shift = state.alpha = false;
    ins(tok);
    render();
  }

  document.addEventListener('keydown', ev => {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const k = ev.key;
    if (k === '!' || k === '%') { ev.preventDefault(); typeToken(k); return; }
    let id = null;
    if (/^[0-9]$/.test(k)) id = k;
    else if (KEYMAP[k]) id = KEYMAP[k];
    else if (KEYMAP[k.toLowerCase()] && k.length === 1) id = KEYMAP[k.toLowerCase()];
    if (!id) return;
    ev.preventDefault();
    flash(id);
    press(id);
  });

  render();
})();
