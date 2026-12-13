/*
 * Casio fx-82ES style calculation engine (pure JS, no DOM).
 * Works in the browser (window.CalcEngine) and in Node (module.exports).
 *
 * The calculator keeps the expression as an array of tokens, e.g.
 *   ['sin(', '3', '0', ')', '+', '2', '²']
 * evaluate(tokens, ctx) parses and evaluates those tokens.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CalcEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const PI = Math.PI;
  const EXP = 'ᴇ';   // ×10^x key
  const FRAC = '⁄';  // a⁄b key
  const MIX = '⌟';   // mixed-number separator (whole ⌟ num ⁄ den)

  class CalcError extends Error {
    constructor(kind, pos) {
      super(kind === 'math' ? 'Math ERROR' : 'Syntax ERROR');
      this.kind = kind; // 'math' | 'syntax'
      this.pos = pos;   // token index where the cursor should go
    }
  }

  const FUNCS = new Set([
    'sin(', 'cos(', 'tan(', 'asin(', 'acos(', 'atan(',
    'sinh(', 'cosh(', 'tanh(', 'asinh(', 'acosh(', 'atanh(',
    'log(', 'ln(', 'tenpow(', 'exppow(', 'sqrt(', 'cbrt(', 'abs('
  ]);
  const POST = new Set(['!', '²', '³', '⁻¹', '%']);
  const BINOPS = new Set(['+', '−', '×', '÷', '^', 'ˣ√', 'nCr', 'nPr']);
  const CONSTS = new Set(['π', 'e', 'Ans', 'Ran#']);
  const VARS = new Set(['A', 'B', 'C', 'D', 'E', 'F', 'X', 'Y', 'M']);

  /* ---------- helpers ---------- */
  const toRad = (x, a) => (a === 'deg' ? x * PI / 180 : a === 'gra' ? x * PI / 200 : x);
  const fromRad = (x, a) => (a === 'deg' ? x * 180 / PI : a === 'gra' ? x * 200 / PI : x);
  const degToUnit = (d, a) => (a === 'deg' ? d : a === 'gra' ? d * 10 / 9 : d * PI / 180);
  const toDegrees = (x, a) => (a === 'deg' ? x : a === 'gra' ? x * 0.9 : x * 180 / PI);
  const isInt = x => Math.abs(x - Math.round(x)) < 1e-9;
  const round12 = v => (v === 0 ? 0 : Number(v.toPrecision(12)));
  const isDigit = t => typeof t === 'string' && /^[0-9]$/.test(t);

  function factorial(n) {
    if (!isInt(n) || n < 0 || n > 69) return NaN;
    n = Math.round(n);
    let r = 1;
    for (let i = 2; i <= n; i++) r *= i;
    return r;
  }
  function nCr(n, r) {
    if (!isInt(n) || !isInt(r) || n < 0 || r < 0 || r > n) return NaN;
    n = Math.round(n); r = Math.round(r);
    r = Math.min(r, n - r);
    let res = 1;
    for (let i = 1; i <= r; i++) res = res * (n - r + i) / i;
    return Math.round(res);
  }
  function nPr(n, r) {
    if (!isInt(n) || !isInt(r) || n < 0 || r < 0 || r > n) return NaN;
    n = Math.round(n); r = Math.round(r);
    let res = 1;
    for (let i = 0; i < r; i++) res *= (n - i);
    return res;
  }

  /* ---------- lexer ---------- */
  function lex(tokens) {
    const out = [];
    let i = 0;
    const isNumCh = t => t === '.' || isDigit(t);
    while (i < tokens.length) {
      const t = tokens[i];
      const start = i;
      if (isNumCh(t) || t === EXP) {
        let s = '';
        while (i < tokens.length && isNumCh(tokens[i])) s += tokens[i++];
        if (s === '' ) s = '1';                 // "×10^3" alone means 1×10^3
        if (s === '.' || s.split('.').length > 2) throw new CalcError('syntax', start);
        if (tokens[i] === EXP) {
          i++;
          let e = '';
          if (tokens[i] === 'neg' || tokens[i] === '−') { e = '-'; i++; }
          let digits = '';
          while (i < tokens.length && isDigit(tokens[i])) digits += tokens[i++];
          if (digits === '') throw new CalcError('syntax', i);
          s += 'e' + e + digits;
        }
        out.push({ k: 'num', v: parseFloat(s), i: start });
        continue;
      }
      i++;
      if (FUNCS.has(t)) out.push({ k: 'fn', v: t, i: start });
      else if (t === '(') out.push({ k: 'lp', i: start });
      else if (t === ')') out.push({ k: 'rp', i: start });
      else if (POST.has(t)) out.push({ k: 'post', v: t, i: start });
      else if (BINOPS.has(t)) out.push({ k: 'op', v: t, i: start });
      else if (t === 'neg') out.push({ k: 'neg', i: start });
      else if (t === FRAC) out.push({ k: 'frac', i: start });
      else if (t === MIX) out.push({ k: 'mix', i: start });
      else if (t === '°' || t === '′' || t === '″') out.push({ k: 'dms', v: t, i: start });
      else if (CONSTS.has(t)) out.push({ k: 'const', v: t, i: start });
      else if (VARS.has(t)) out.push({ k: 'var', v: t, i: start });
      else throw new CalcError('syntax', start);
    }
    return out;
  }

  /* ---------- evaluator (recursive descent) ---------- */
  function evaluate(tokens, ctx) {
    ctx = ctx || {};
    const angle = ctx.angle || 'deg';
    const ans = ctx.ans || 0;
    const vars = ctx.vars || {};
    const t = lex(tokens);
    const end = tokens.length;
    let p = 0;

    const peek = () => t[p];
    const next = () => t[p++];
    const synErr = () => new CalcError('syntax', p < t.length ? t[p].i : end);
    const mathErr = () => new CalcError('math', end);
    const startsOperand = k => k && (k.k === 'num' || k.k === 'lp' || k.k === 'fn' ||
      k.k === 'const' || k.k === 'var' || k.k === 'neg');

    function expr() {
      let v = term();
      for (;;) {
        const k = peek();
        if (k && k.k === 'op' && (k.v === '+' || k.v === '−')) {
          next();
          const r = term();
          v = k.v === '+' ? v + r : v - r;
        } else break;
      }
      return v;
    }

    function term() {
      let v = implicit();
      for (;;) {
        const k = peek();
        if (k && k.k === 'op' && (k.v === '×' || k.v === '÷')) {
          next();
          const r = implicit();
          if (k.v === '×') v *= r;
          else { if (r === 0) throw mathErr(); v /= r; }
        } else break;
      }
      return v;
    }

    // implicit multiplication binds tighter than × and ÷  (1÷2π = 1÷(2π))
    function implicit() {
      let v = unary();
      while (startsOperand(peek())) v *= unary();
      return v;
    }

    function unary() {
      const k = peek();
      if (k && (k.k === 'neg' || (k.k === 'op' && (k.v === '−' || k.v === '+')))) {
        next();
        const v = unary();
        return k.v === '+' ? v : -v;
      }
      return perm();
    }

    function perm() {
      let v = power();
      for (;;) {
        const k = peek();
        if (k && k.k === 'op' && (k.v === 'nCr' || k.v === 'nPr')) {
          next();
          const r = power();
          v = k.v === 'nCr' ? nCr(v, r) : nPr(v, r);
          if (!isFinite(v)) throw mathErr();
        } else break;
      }
      return v;
    }

    function power() {
      const base = postfix();
      const k = peek();
      if (k && k.k === 'op' && k.v === '^') { next(); return pow(base, powRhs()); }
      if (k && k.k === 'op' && k.v === 'ˣ√') { next(); return xroot(base, rootRhs()); }
      return base;
    }
    function powRhs() {
      const k = peek();
      if (k && (k.k === 'neg' || (k.k === 'op' && k.v === '−'))) { next(); return -powRhs(); }
      if (k && k.k === 'op' && k.v === '+') { next(); return powRhs(); }
      return power();
    }
    function rootRhs() {
      const k = peek();
      if (k && (k.k === 'neg' || (k.k === 'op' && k.v === '−'))) { next(); return -rootRhs(); }
      return postfix();
    }

    function pow(a, b) {
      if (a === 0 && b <= 0) throw mathErr();
      let r;
      if (a < 0 && !Number.isInteger(b)) {
        const inv = 1 / b;
        if (Number.isInteger(Math.round(inv)) && Math.abs(inv - Math.round(inv)) < 1e-9 && Math.round(inv) % 2 !== 0) {
          r = -Math.pow(-a, b);
        } else throw mathErr();
      } else r = Math.pow(a, b);
      if (!isFinite(r)) throw mathErr();
      return r;
    }
    function xroot(n, x) {
      if (n === 0) throw mathErr();
      let r;
      if (x < 0) {
        if (Number.isInteger(n) && Math.abs(n) % 2 === 1) r = -Math.pow(-x, 1 / n);
        else throw mathErr();
      } else r = Math.pow(x, 1 / n);
      if (!isFinite(r)) throw mathErr();
      return r;
    }

    function postfix() {
      let v = primary();
      for (;;) {
        const k = peek();
        if (!k) break;
        if (k.k === 'post') { next(); v = applyPost(k.v, v); }
        else if (k.k === 'frac') {
          next();
          const d = primary();
          if (d === 0) throw mathErr();
          v = v / d;
        } else break;
      }
      return v;
    }

    function applyPost(op, v) {
      switch (op) {
        case '!': { const r = factorial(v); if (!isFinite(r)) throw mathErr(); return r; }
        case '²': return v * v;
        case '³': return v * v * v;
        case '⁻¹': if (v === 0) throw mathErr(); return 1 / v;
        case '%': return v / 100;
      }
      throw synErr();
    }

    function closeParen() {
      const k = peek();
      if (k && k.k === 'rp') next();
      else if (k) throw synErr();           // missing ")" at the very end is allowed
    }

    function primary() {
      const k = next();
      if (!k) throw new CalcError('syntax', end);
      switch (k.k) {
        case 'num': return numTail(k.v);
        case 'lp': { const v = expr(); closeParen(); return v; }
        case 'fn': { const x = expr(); closeParen(); return applyFn(k.v, x); }
        case 'const':
          if (k.v === 'π') return PI;
          if (k.v === 'e') return Math.E;
          if (k.v === 'Ans') return ans;
          return Math.floor(Math.random() * 1000) / 1000; // Ran#
        case 'var': return vars[k.v] || 0;
        default: p--; throw synErr();
      }
    }

    // mixed numbers (1⌟2⁄3) and degree-minute-second input (1°30′)
    function numTail(n) {
      const k = peek();
      if (k && k.k === 'mix') {
        next();
        const a = next(), f = next(), b = next();
        if (!a || a.k !== 'num' || !f || f.k !== 'frac' || !b || b.k !== 'num') {
          throw new CalcError('syntax', (a && a.i) || end);
        }
        if (b.v === 0) throw mathErr();
        return n + a.v / b.v;
      }
      if (k && k.k === 'dms' && k.v === '°') {
        next();
        let tot = n;
        const a = peek(), b = t[p + 1];
        if (a && a.k === 'num' && b && b.k === 'dms' && b.v === '′') {
          p += 2; tot += a.v / 60;
          const c = peek(), d = t[p + 1];
          if (c && c.k === 'num' && d && d.k === 'dms' && d.v === '″') { p += 2; tot += c.v / 3600; }
        }
        return degToUnit(tot, angle);
      }
      return n;
    }

    function applyFn(name, x) {
      const clean = v => (Math.abs(v) < 1e-14 ? 0 : v);
      switch (name) {
        case 'sin(': return clean(Math.sin(toRad(x, angle)));
        case 'cos(': return clean(Math.cos(toRad(x, angle)));
        case 'tan(': {
          const r = toRad(x, angle);
          if (Math.abs(Math.cos(r)) < 1e-14) throw mathErr();
          return clean(Math.tan(r));
        }
        case 'asin(': if (Math.abs(x) > 1) throw mathErr(); return fromRad(Math.asin(x), angle);
        case 'acos(': if (Math.abs(x) > 1) throw mathErr(); return fromRad(Math.acos(x), angle);
        case 'atan(': return fromRad(Math.atan(x), angle);
        case 'sinh(': return Math.sinh(x);
        case 'cosh(': return Math.cosh(x);
        case 'tanh(': return Math.tanh(x);
        case 'asinh(': return Math.asinh(x);
        case 'acosh(': if (x < 1) throw mathErr(); return Math.acosh(x);
        case 'atanh(': if (Math.abs(x) >= 1) throw mathErr(); return Math.atanh(x);
        case 'log(': if (x <= 0) throw mathErr(); return Math.log10(x);
        case 'ln(': if (x <= 0) throw mathErr(); return Math.log(x);
        case 'tenpow(': return Math.pow(10, x);
        case 'exppow(': return Math.exp(x);
        case 'sqrt(': if (x < 0) throw mathErr(); return Math.sqrt(x);
        case 'cbrt(': return Math.cbrt(x);
        case 'abs(': return Math.abs(x);
      }
      throw synErr();
    }

    let v = expr();
    if (p < t.length) throw synErr();
    if (!isFinite(v) || Math.abs(v) >= 1e100) throw mathErr();
    v = round12(v);
    return v === 0 ? 0 : v;
  }

  /* ---------- analysis for display decisions ---------- */
  function analyze(tokens) {
    const has = x => tokens.indexOf(x) !== -1;
    const hasDiv = has('÷') || has(FRAC);
    const hasDecimal = has('.') || has(EXP);
    const irrational = tokens.some(t => t === 'π' || t === 'e' || t === 'Ran#' ||
      (FUNCS.has(t) && t !== 'abs(' && t !== 'sqrt(' && t !== 'cbrt('));
    return {
      hasMixed: has(MIX),
      hasFrac: has(FRAC),
      wantsFrac: hasDiv && !hasDecimal && !irrational
    };
  }

  /* ---------- number formatting ---------- */
  function toFrac(v) {
    if (!isFinite(v) || Number.isInteger(v)) return null;
    const sign = v < 0 ? -1 : 1;
    const x = Math.abs(v);
    let h0 = 0, h1 = 1, k0 = 1, k1 = 0, b = x;
    for (let i = 0; i < 64; i++) {
      const a = Math.floor(b);
      const h2 = a * h1 + h0, k2 = a * k1 + k0;
      if (k2 > 99999 || h2 > 99999999) return null;
      h0 = h1; h1 = h2; k0 = k1; k1 = k2;
      if (Math.abs(x - h1 / k1) <= 1e-11 * Math.max(1, x)) {
        if (k1 <= 1) return null;
        if (String(h1).length + String(k1).length > 9) return null;
        return { n: sign * h1, d: k1 };
      }
      const f = b - a;
      if (f < 1e-12) break;
      b = 1 / f;
    }
    return null;
  }

  const sig = (v, n) => Number(v.toPrecision(n));
  const plain = s => s.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 20 });

  function formatNumber(v, opts) {
    opts = opts || {};
    if (v === 0 || Object.is(v, -0)) return '0';
    const s = sig(v, 10);
    const a = Math.abs(s);
    if (!opts.eng && a >= 1e-9 && a < 1e10) return plain(s);
    const parts = s.toExponential(9).split('e');
    const e = parseInt(parts[1], 10);
    if (opts.eng) {
      const e3 = Math.floor(e / 3) * 3;
      const mant = sig(Number(parts[0]) * Math.pow(10, e - e3), 10);
      return plain(mant) + '×10<sup>' + String(e3).replace('-', '−') + '</sup>';
    }
    return Number(parts[0]) + '×10<sup>' + String(e).replace('-', '−') + '</sup>';
  }

  function formatDMS(value, angle) {
    let d = toDegrees(value, angle);
    const sign = d < 0 ? '-' : '';
    d = Math.abs(d);
    let secs = Math.round(d * 3600 * 100) / 100;
    let D = Math.floor(secs / 3600);
    secs -= D * 3600;
    let M = Math.floor(secs / 60);
    let S = Math.round((secs - M * 60) * 100) / 100;
    if (S >= 60) { S -= 60; M++; }
    if (M >= 60) { M -= 60; D++; }
    return sign + D + '°' + M + '′' + S + '″';
  }

  function fracHTML(n, d) {
    return '<span class="fr"><span class="n">' + n + '</span><span class="d">' + d + '</span></span>';
  }
  function formatFraction(fr, mixed) {
    const sign = fr.n < 0 ? '-' : '';
    const n = Math.abs(fr.n), d = fr.d;
    if (mixed && n > d) {
      return sign + '<span class="whole">' + Math.floor(n / d) + '</span>' + fracHTML(n % d, d);
    }
    return sign + fracHTML(n, d);
  }

  return { evaluate, analyze, toFrac, formatNumber, formatDMS, formatFraction, round12, CalcError };
});
