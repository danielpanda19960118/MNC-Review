'use strict';
/**
 * Core logic for the MNC Review Copilot MCP server.
 * Pure functions, zero dependencies, no network. Adapted from the
 * MNC Review Copilot product core (bias checker, evidence scoring,
 * draft generation, calibration, 9-box, review-cycle timeline).
 * Honest limits: rule-based language checks only — not HR or legal
 * advice, and no substitute for manager judgement.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ReviewCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const COMPETENCIES = ['Delivery', 'Ownership', 'Collaboration', 'Mentorship', 'Impact'];
  const VAGUE = ['good', 'great', 'nice', 'hardworking', 'team player', 'attitude', 'lazy', 'difficult', 'aggressive', 'emotional', 'abrasive', 'likeable', 'culture fit', 'rockstar', 'ninja', 'guru'];
  const GENDERED = ['he ', 'she ', 'him', 'her', 'his', 'hers', 'manpower', 'chairman', 'bossy', 'shrill', 'motherly', 'fatherly', 'girly', 'manly'];
  const AGE = ['young', 'old', 'energetic for', 'digital native', 'old school', 'fresh blood', 'seasoned veteran', 'overqualified', 'retirement'];
  const PERSONALITY = ['shy', 'quiet', 'loud', 'introverted', 'extroverted', 'personality', 'temperament'];

  function clampRating(n) { n = Number(n); return Number.isFinite(n) ? Math.min(5, Math.max(1, Math.round(n * 10) / 10)) : 3; }

  function validateEmployee(e) {
    const errors = [];
    if (!e || !String(e.name || '').trim()) errors.push('name required');
    if (!e || !String(e.role || '').trim()) errors.push('role required');
    if (e && e.rating != null && (Number(e.rating) < 1 || Number(e.rating) > 5)) errors.push('rating must be 1-5');
    return { ok: errors.length === 0, errors };
  }

  function evidenceScore(evidence) {
    const list = Array.isArray(evidence) ? evidence.filter(x => String(x).trim()) : [];
    const withNumbers = list.filter(x => /\d/.test(x)).length;
    const score = Math.min(100, list.length * 20 + withNumbers * 10);
    const advice = [];
    if (list.length === 0) advice.push('No evidence yet: add dated, measurable examples before drafting.');
    else if (list.length < 3) advice.push('Aim for at least 3 evidence items so the rating is defensible in calibration.');
    if (list.length && withNumbers === 0) advice.push('None of the evidence has a number: add metrics, deadlines or counts.');
    return { count: list.length, withNumbers, score, advice };
  }

  function checkBias(text) {
    const t = ' ' + String(text || '').toLowerCase() + ' ';
    const flags = [];
    const scan = (words, type, advice) => words.forEach(w => { if (t.includes(w)) flags.push({ type, term: w.trim(), advice }); });
    scan(VAGUE, 'vague', 'Replace with a specific behaviour and measurable result.');
    scan(GENDERED, 'gendered', 'Use the employee name and behaviour-based language; avoid gendered descriptors.');
    scan(AGE, 'age', 'Remove age-related language; cite observed work only.');
    scan(PERSONALITY, 'personality', 'Describe impact on work, not personality traits.');
    const hasEvidence = /\d|%|\$|delivered|launched|reduced|increased|completed/.test(t);
    if (!hasEvidence) flags.push({ type: 'evidence', term: '', advice: 'Add at least one dated, measurable example (metric, deadline, outcome).' });
    return { flags, risk: flags.length >= 4 ? 'high' : flags.length >= 2 ? 'medium' : 'low', hasEvidence };
  }

  function generateDraft(input) {
    const e = input || {};
    const name = String(e.name || 'The employee').trim() || 'The employee';
    const role = String(e.role || 'their role').trim();
    const rating = clampRating(e.rating);
    const goals = (e.goals || []).filter(Boolean);
    const evidence = (e.evidence || []).filter(Boolean);
    const comps = e.competencies || {};
    const top = COMPETENCIES.slice().sort((a, b) => (comps[b] || 0) - (comps[a] || 0)).slice(0, 2);
    const growth = COMPETENCIES.slice().sort((a, b) => (comps[a] || 0) - (comps[b] || 0))[0];
    const tone = e.tone || 'executive';
    const opener = tone === 'coaching'
      ? `${name} made meaningful progress as ${role} this cycle (overall ${rating}/5), with clear strengths to build on.`
      : `${name} delivered a ${rating >= 4 ? 'strong' : rating >= 3 ? 'solid' : 'developing'} performance as ${role} this cycle (overall ${rating}/5).`;
    const lines = [opener, '', 'Key outcomes:'];
    if (goals.length) goals.forEach(g => lines.push(`- Goal: ${g}`));
    if (evidence.length) evidence.forEach(ev => lines.push(`- Evidence: ${ev}`));
    if (!goals.length && !evidence.length) lines.push('- Add dated, measurable evidence before finalising this review.');
    lines.push('', `Strengths: ${top.join(' and ')} stand out, based on the competency assessment and observed work.`);
    if (e.selfInput) lines.push(`Self-reflection noted: ${e.selfInput}`);
    if (e.peerInput) lines.push(`Peer input noted: ${e.peerInput}`);
    if (e.managerInput) lines.push(`Manager observation: ${e.managerInput}`);
    lines.push('', `Development focus: strengthen ${growth} next cycle with one measurable goal, a named mentor or resource, and a mid-cycle check-in.`);
    lines.push('', 'Next-cycle priorities: agree 3-5 OKRs, define success metrics up front, and log evidence monthly.');
    return lines.join('\n');
  }

  function calibration(employees) {
    const list = Array.isArray(employees) ? employees : [];
    const dist = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    const teams = {};
    let sum = 0;
    list.forEach(e => {
      const r = Math.round(clampRating(e.rating)); dist[r]++; sum += clampRating(e.rating);
      const team = e.team || 'Unassigned';
      teams[team] = teams[team] || { count: 0, sum: 0 };
      teams[team].count++; teams[team].sum += clampRating(e.rating);
    });
    const teamAvg = Object.keys(teams).map(t => ({ team: t, count: teams[t].count, avg: Math.round(teams[t].sum / teams[t].count * 100) / 100 }));
    const avg = list.length ? Math.round(sum / list.length * 100) / 100 : 0;
    const topShare = list.length ? Math.round((dist[4] + dist[5]) / list.length * 100) : 0;
    const warnings = [];
    if (topShare > 60) warnings.push('Rating inflation risk: over 60% rated 4-5. Calibrate against evidence.');
    if (list.length && dist[1] + dist[2] === 0 && avg > 4) warnings.push('No low ratings with a high average; check differentiation.');
    const spread = teamAvg.length > 1 ? Math.round((Math.max(...teamAvg.map(t => t.avg)) - Math.min(...teamAvg.map(t => t.avg))) * 100) / 100 : 0;
    if (spread > 1) warnings.push(`Team averages differ by ${spread} points; check for manager leniency/severity gaps.`);
    return { count: list.length, avg, distribution: dist, teams: teamAvg, topShare, warnings };
  }

  function nineBox(e) {
    const perf = clampRating(e && e.rating);
    const pot = clampRating(e && e.potential);
    const p = perf >= 4 ? 'High' : perf >= 3 ? 'Medium' : 'Low';
    const q = pot >= 4 ? 'High' : pot >= 3 ? 'Medium' : 'Low';
    return { performance: p, potential: q, cell: `${p} performance / ${q} potential` };
  }

  function cycleTimeline(startISO) {
    const start = new Date(startISO || Date.now());
    if (Number.isNaN(start.getTime())) throw new Error('startDate must be a valid date, e.g. 2026-01-05');
    const add = d => { const x = new Date(start); x.setDate(x.getDate() + d); return x.toISOString().slice(0, 10); };
    return [
      { phase: 'Goal setting (OKRs agreed)', date: add(0) },
      { phase: 'Evidence log opens; monthly check-ins', date: add(7) },
      { phase: 'Mid-cycle review', date: add(90) },
      { phase: 'Self + peer 360 inputs due', date: add(165) },
      { phase: 'Manager drafts due', date: add(172) },
      { phase: 'Calibration session', date: add(179) },
      { phase: 'Review conversations + sign-off', date: add(186) },
    ];
  }

  function parseCSV(csv) {
    const rows = [];
    let row = [], cell = '', quoted = false;
    const s = String(csv || '');
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (quoted) {
        if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') quoted = false;
        else cell += c;
      } else if (c === '"') quoted = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && s[i + 1] === '\n') i++;
        row.push(cell); cell = '';
        if (row.some(x => x.trim() !== '')) rows.push(row);
        row = [];
      } else cell += c;
    }
    row.push(cell);
    if (row.some(x => x.trim() !== '')) rows.push(row);
    if (!rows.length) return [];
    const head = rows[0].map(h => h.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_'));
    return rows.slice(1).map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] || '').trim()])));
  }

  function employeesFromCSV(csv) {
    return parseCSV(csv).map(r => ({
      name: r.name || '', role: r.role || '', team: r.team || '',
      rating: r.rating === '' || r.rating == null ? null : Number(r.rating),
      potential: r.potential === '' || r.potential == null ? null : Number(r.potential),
    })).filter(e => e.name || e.rating != null);
  }

  return { COMPETENCIES, clampRating, validateEmployee, evidenceScore, checkBias, generateDraft, calibration, nineBox, cycleTimeline, employeesFromCSV };
});
