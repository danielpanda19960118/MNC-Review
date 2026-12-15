'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const path = require('node:path');
const { TOOLS, handle } = require('../index.js');

const call = (name, args) => {
  const r = handle({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } });
  assert.strictEqual(r.result.isError, false, JSON.stringify(r));
  return r.result.structuredContent;
};

test('tools/list exposes six documented read-only tools', () => {
  const r = handle({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
  assert.strictEqual(r.result.tools.length, 6);
  assert.strictEqual(TOOLS.length, 6);
  for (const t of r.result.tools) {
    assert.ok(t.description.length > 40, t.name);
    assert.strictEqual(t.annotations.readOnlyHint, true);
    assert.strictEqual(t.annotations.openWorldHint, false);
  }
});

test('check_review_bias flags vague/gendered language and missing evidence', () => {
  const out = call('check_review_bias', { text: 'She is a great team player with a nice attitude.' });
  assert.strictEqual(out.hasEvidence, false);
  assert.ok(out.flags.some(f => f.type === 'vague'));
  assert.ok(out.flags.some(f => f.type === 'gendered'));
  assert.ok(out.flags.some(f => f.type === 'evidence'));
  const clean = call('check_review_bias', { text: 'Ana delivered the billing migration 2 weeks early and reduced failed payments by 30% in Q3.' });
  assert.strictEqual(clean.hasEvidence, true);
  assert.strictEqual(clean.risk, 'low');
});

test('score_evidence + draft_review', () => {
  const s = call('score_evidence', { evidence: ['Cut report time 40%', 'Shipped v2 in March', 'Mentored 3 engineers'] });
  assert.strictEqual(s.count, 3);
  assert.strictEqual(s.withNumbers, 3); // "v2" counts as a number, as in the product core
  assert.ok(s.score >= 80);
  const d = call('draft_review', {
    name: 'Ana', role: 'Senior Engineer', rating: 4, tone: 'coaching',
    evidence: ['Cut report time 40% in Q3'],
    competencies: { Delivery: 5, Ownership: 4, Collaboration: 3, Mentorship: 2, Impact: 4 },
  });
  assert.ok(d.draft.includes('Ana'));
  assert.ok(d.draft.includes('Cut report time 40%'));
  assert.ok(d.biasCheck);
  assert.ok(/mnc-review-demo/.test(d.note));
});

test('calibrate_ratings warns on inflation; CSV input works', () => {
  const csv = 'name,role,team,rating,potential\nA,Eng,Core,5,4\nB,Eng,Core,5,5\nC,Eng,Core,4,3\nD,PM,Core,5,4';
  const out = call('calibrate_ratings', { csv });
  assert.strictEqual(out.count, 4);
  assert.strictEqual(out.topShare, 100);
  assert.ok(out.warnings.some(w => /inflation/.test(w)));
});

test('nine_box + plan_review_cycle', () => {
  const nb = call('nine_box', { name: 'Ana', rating: 5, potential: 2 });
  assert.strictEqual(nb.placements[0].cell, 'High performance / Low potential');
  const plan = call('plan_review_cycle', { startDate: '2026-01-05' });
  assert.strictEqual(plan.timeline.length, 7);
  assert.strictEqual(plan.timeline[0].date, '2026-01-05');
  assert.ok(plan.timeline[6].date > plan.timeline[0].date);
});

test('stdio protocol smoke: initialize + tools/list', async () => {
  const proc = spawn(process.execPath, [path.join(__dirname, '..', 'index.js')], { stdio: ['pipe', 'pipe', 'pipe'] });
  const lines = [];
  proc.stdout.setEncoding('utf8');
  proc.stdout.on('data', d => lines.push(...d.split('\n').filter(Boolean)));
  proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } }) + '\n');
  proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
  proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }) + '\n');
  await new Promise(r => setTimeout(r, 800));
  proc.kill();
  const msgs = lines.map(l => JSON.parse(l));
  assert.strictEqual(msgs[0].result.serverInfo.name, 'mnc-review-mcp');
  assert.ok(/not HR\/legal advice/.test(msgs[0].result.instructions));
  assert.strictEqual(msgs[1].result.tools.length, 6);
});
