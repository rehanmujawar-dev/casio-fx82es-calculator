const assert = require('assert');
const E = require('../engine.js');

const ev = (toks, ctx) => E.evaluate(toks, ctx || {});
const num = s => s.split('');
let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok   - ' + name); }
  catch (e) { console.error('FAIL - ' + name + '\n       ' + e.message); process.exitCode = 1; }
}
function throwsKind(fn, kind) {
  try { fn(); } catch (e) { assert.strictEqual(e.kind, kind); return; }
  assert.fail('expected ' + kind + ' error');
}

test('precedence 1+2×3', () => assert.strictEqual(ev(['1', '+', '2', '×', '3']), 7));
test('brackets (1+2)×3', () => assert.strictEqual(ev(['(', '1', '+', '2', ')', '×', '3']), 9));
test('sin(30) deg = 0.5', () => assert.strictEqual(ev(['sin(', '3', '0', ')'], { angle: 'deg' }), 0.5));
test('cos(90) deg = 0', () => assert.strictEqual(ev(['cos(', '9', '0', ')'], { angle: 'deg' }), 0));
test('sin(pi) rad = 0', () => assert.strictEqual(ev(['sin(', 'π', ')'], { angle: 'rad' }), 0));
test('asin(0.5) deg = 30', () => assert.strictEqual(ev(['asin(', '0', '.', '5', ')'], { angle: 'deg' }), 30));
test('tan(90) deg is Math ERROR', () => throwsKind(() => ev(['tan(', '9', '0', ')']), 'math'));
test('sqrt(16) = 4', () => assert.strictEqual(ev(['sqrt(', '1', '6', ')']), 4));
test('cbrt(27) = 3', () => assert.strictEqual(ev(['cbrt(', '2', '7', ')']), 3));
test('2^10 = 1024', () => assert.strictEqual(ev(['2', '^', '1', '0']), 1024));
test('2^3^2 = 512', () => assert.strictEqual(ev(['2', '^', '3', '^', '2']), 512));
test('-2^2 = -4', () => assert.strictEqual(ev(['neg', '2', '^', '2']), -4));
test('3 x-root 27 = 3', () => assert.strictEqual(ev(['3', 'ˣ√', '2', '7']), 3));
test('5! = 120', () => assert.strictEqual(ev(['5', '!']), 120));
test('10 nCr 3 = 120', () => assert.strictEqual(ev(['1', '0', 'nCr', '3']), 120));
test('10 nPr 3 = 720', () => assert.strictEqual(ev(['1', '0', 'nPr', '3']), 720));
test('log(1000) = 3', () => assert.strictEqual(ev(['log(', '1', '0', '0', '0']), 3));
test('ln(e) = 1', () => assert.strictEqual(ev(['ln(', 'e', ')']), 1));
test('10^(2) via tenpow', () => assert.strictEqual(ev(['tenpow(', '2', ')']), 100));
test('x10^3', () => assert.strictEqual(ev(['1', 'ᴇ', '3']), 1000));
test('1.5 x10^-2', () => assert.strictEqual(ev(['1', '.', '5', 'ᴇ', 'neg', '2']), 0.015));
test('mixed number 1 1/2', () => assert.strictEqual(ev(['1', '⌟', '1', '⁄', '2']), 1.5));
test('1/3 fraction detection', () => assert.deepStrictEqual(E.toFrac(ev(['1', '÷', '3'])), { n: 1, d: 3 }));
test('pi is not shown as a fraction', () => assert.strictEqual(E.toFrac(Math.PI), null));
test('Ans', () => assert.strictEqual(ev(['Ans', '×', '2'], { ans: 3 }), 6));
test('variable A', () => assert.strictEqual(ev(['A', '+', '1'], { vars: { A: 4 } }), 5));
test('implicit multiplication 2π', () => assert.strictEqual(ev(['2', 'π']), 6.28318530718));
test('1÷2π = 1÷(2π)', () => assert.ok(Math.abs(ev(['1', '÷', '2', 'π']) - 0.159154943092) < 1e-11));
test('percent 50%', () => assert.strictEqual(ev(['5', '0', '%']), 0.5));
test('degree symbol 1°30′ = 1.5', () => assert.strictEqual(ev(['1', '°', '3', '0', '′']), 1.5));
test('divide by zero', () => throwsKind(() => ev(['1', '÷', '0']), 'math'));
test('0^0', () => throwsKind(() => ev(['0', '^', '0']), 'math'));
test('asin(2)', () => throwsKind(() => ev(['asin(', '2', ')']), 'math'));
test('sqrt(-1)', () => throwsKind(() => ev(['sqrt(', 'neg', '1', ')']), 'math'));
test('trailing operator', () => throwsKind(() => ev(['2', '+']), 'syntax'));
test('empty brackets', () => throwsKind(() => ev(['(', ')']), 'syntax'));
test('formatNumber plain', () => assert.strictEqual(E.formatNumber(0.1 + 0.2), '0.3'));
test('formatNumber scientific', () => assert.strictEqual(E.formatNumber(1.5e12), '1.5×10<sup>12</sup>'));
test('formatNumber engineering', () => assert.strictEqual(E.formatNumber(12345, { eng: true }), '12.345×10<sup>3</sup>'));
test('formatDMS', () => assert.strictEqual(E.formatDMS(1.5, 'deg'), '1°30′0″'));

console.log('\n' + passed + ' tests passed');
