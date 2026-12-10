// Auto-checagem sem runner de testes no frontend: node --experimental-strip-types scripts/money.check.ts
import assert from 'node:assert/strict';
import { parseBRLToCents } from '../src/agenda/utils/money.ts';

assert.equal(parseBRLToCents('1.234,56'), 123456);
assert.equal(parseBRLToCents('1.500'), 150000);
assert.equal(parseBRLToCents('12.500.000'), 1250000000);
assert.equal(parseBRLToCents('450'), 45000);
assert.equal(parseBRLToCents('450,5'), 45050);
assert.equal(parseBRLToCents('99.90'), 9990);
assert.equal(parseBRLToCents('R$ 99,90'), 9990);
assert.equal(parseBRLToCents(''), null);
console.log('money ok');
