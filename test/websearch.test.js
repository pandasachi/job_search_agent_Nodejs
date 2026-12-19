import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanUrl, parseJobsJson, buildPrompt } from '../src/websearch.js';
import { getCompanies, normaliseCompany } from '../src/config.js';

test('cleanUrl strips tracking and rejects non-http', () => {
  assert.equal(cleanUrl('https://a.com/j/1?utm_source=x&id=2#top'), 'https://a.com/j/1?id=2');
  assert.equal(cleanUrl('javascript:alert(1)'), null);
});
test('parseJobsJson tolerates fences and prose', () => {
  const j = parseJobsJson('Here you go:\n```json\n{"jobs":[{"title":"Director","url":"https://a.com/1"}]}\n```');
  assert.equal(j.length, 1);
  assert.deepEqual(parseJobsJson('nothing'), []);
});
test('companies accept strings or objects and honour enabled:false', () => {
  assert.equal(normaliseCompany('Acme').name, 'Acme');
  assert.deepEqual(getCompanies({ companies: ['A', { name: 'B' }, { name: 'C', enabled: false }] }).map(c => c.name), ['A', 'B']);
});
test('prompt contains company and locations', () => {
  const p = buildPrompt({ name: 'Zoom' }, { search: { primaryLocation: 'Bengaluru, India', otherLocations: [] }, roleFamilies: [{ priority: 'High', name: 'X', keywords: ['k'] }], webSearch: {} });
  assert.match(p, /Zoom/); assert.match(p, /Bengaluru/);
});
