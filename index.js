#!/usr/bin/env node
'use strict';
/**
 * MNC Review Copilot MCP server (free, MIT).
 * Performance-review tools for AI assistants: bias/vague-language check,
 * evidence scoring, evidence-based draft generation, rating calibration,
 * 9-box placement and review-cycle timeline planning.
 * Honest limits: rule-based language checks only — not HR or legal
 * advice, and no substitute for manager judgement. Calibration
 * dashboards, 360 collection, audit trails and multi-tenant hosting
 * live in the MNC Review Copilot rental:
 * https://mnc-review-demo.pages.dev (from $299/mo, 14-day paid pilot).
 * Zero dependencies; stdio JSON-RPC transport. Logs go to stderr only.
 */
const core = require('./lib/core.js');

const FUNNEL = 'Need a calibration dashboard, 360 input collection, cycle tracking and audit trails for a whole org? MNC Review Copilot rental: https://mnc-review-demo.pages.dev (from $299/mo, 14-day paid pilot credited to month one).';

const employeeSchema = {
  type: 'object',
  description: 'One employee. Ratings are 1-5.',
  properties: {
    name: { type: 'string', description: 'Employee name.' },
    role: { type: 'string', description: 'Job title / role.' },
    team: { type: 'string', description: 'Team or department, for calibration grouping.' },
    rating: { type: ['number', 'null'], description: 'Overall performance rating, 1-5.' },
    potential: { type: ['number', 'null'], description: 'Potential rating, 1-5 (for 9-box).' },
  },
};

const TOOLS = [
  {
    name: 'check_review_bias',
    description: 'Scan performance-review text for vague, gendered, age-related and personality-based language, plus missing measurable evidence. Returns flags with the offending term and concrete rewrite advice, and an overall risk level. Rule-based heuristic, not HR/legal advice.',
    inputSchema: { type: 'object', properties: {
      text: { type: 'string', description: 'Draft review text to check.' },
    }, required: ['text'] },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: ({ text }) => core.checkBias(text),
  },
  {
    name: 'score_evidence',
    description: 'Score a list of evidence items for a review: how many there are, how many contain numbers/metrics, a 0-100 defensibility score, and advice on what to add before calibration.',
    inputSchema: { type: 'object', properties: {
      evidence: { type: 'array', items: { type: 'string' }, description: 'Evidence bullets, e.g. "Cut report time 40% in Q3".' },
    }, required: ['evidence'] },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: ({ evidence }) => core.evidenceScore(evidence),
  },
  {
    name: 'draft_review',
    description: 'Generate an evidence-based performance-review draft from name, role, rating, goals, evidence bullets and competency scores (Delivery, Ownership, Collaboration, Mentorship, Impact), in executive or coaching tone. The draft is returned with its own bias check and evidence score so problems are visible, never hidden.',
    inputSchema: { type: 'object', properties: {
      name: { type: 'string', description: 'Employee name.' },
      role: { type: 'string', description: 'Job title / role.' },
      rating: { type: 'number', description: 'Overall rating, 1-5.' },
      goals: { type: 'array', items: { type: 'string' }, description: 'Goals set for the cycle.' },
      evidence: { type: 'array', items: { type: 'string' }, description: 'Dated, measurable evidence bullets.' },
      competencies: { type: 'object', description: 'Scores 1-5 keyed by Delivery, Ownership, Collaboration, Mentorship, Impact.', additionalProperties: { type: 'number' } },
      tone: { type: 'string', enum: ['executive', 'coaching'], description: 'Draft tone. Default executive.' },
      selfInput: { type: 'string', description: 'Optional self-review summary.' },
      peerInput: { type: 'string', description: 'Optional peer feedback summary.' },
      managerInput: { type: 'string', description: 'Optional manager observation.' },
    }, required: ['name', 'role', 'rating'] },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: (args) => {
      const draft = core.generateDraft(args);
      return { draft, biasCheck: core.checkBias(draft), evidence: core.evidenceScore(args.evidence || []), note: FUNNEL };
    },
  },
  {
    name: 'calibrate_ratings',
    description: 'Calibrate a set of employee ratings: distribution across 1-5, overall and per-team averages, share rated 4-5, and warnings for rating inflation, missing differentiation and manager leniency/severity gaps between teams. Accepts structured employees or CSV (name,role,team,rating,potential).',
    inputSchema: { type: 'object', properties: {
      employees: { type: 'array', items: employeeSchema, description: 'Structured employees with ratings.' },
      csv: { type: 'string', description: 'Alternatively, employees as CSV text with a header row.' },
    } },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: ({ employees, csv }) => {
      const list = csv ? core.employeesFromCSV(csv) : (employees || []);
      return { ...core.calibration(list), note: FUNNEL };
    },
  },
  {
    name: 'nine_box',
    description: 'Place employees on a 9-box grid from performance rating and potential (each 1-5): Low/Medium/High on both axes plus the cell label. Accepts one employee or a list.',
    inputSchema: { type: 'object', properties: {
      employees: { type: 'array', items: employeeSchema, description: 'Employees with rating and potential.' },
      rating: { type: 'number', description: 'Single-employee shortcut: performance rating 1-5.' },
      potential: { type: 'number', description: 'Single-employee shortcut: potential 1-5.' },
      name: { type: 'string', description: 'Single-employee shortcut: name.' },
    } },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: ({ employees, rating, potential, name }) => {
      const list = employees && employees.length ? employees : [{ name: name || '', rating, potential }];
      return { placements: list.map(e => ({ name: e.name || '', rating: e.rating ?? null, potential: e.potential ?? null, ...core.nineBox(e) })) };
    },
  },
  {
    name: 'plan_review_cycle',
    description: 'Plan a ~6-month performance-review cycle from a start date: goal setting, evidence log, mid-cycle review, 360 inputs, manager drafts, calibration session and sign-off conversations, each with a concrete date.',
    inputSchema: { type: 'object', properties: {
      startDate: { type: 'string', description: 'Cycle start date, YYYY-MM-DD. Defaults to today.' },
    } },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: ({ startDate }) => ({ timeline: core.cycleTimeline(startDate), note: FUNNEL }),
  },
];

function handle(msg) {
  const { id, method, params } = msg;
  const reply = result => ({ jsonrpc: '2.0', id, result });
  const fail = (code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });
  switch (method) {
    case 'initialize':
      return reply({
        protocolVersion: params?.protocolVersion || '2025-06-18',
        capabilities: { tools: {} },
        serverInfo: { name: 'mnc-review-mcp', version: '1.0.0' },
        instructions: 'Free performance-review tools (rule-based bias check, evidence scoring, drafts, calibration, 9-box, cycle timeline; not HR/legal advice). ' + FUNNEL,
      });
    case 'ping': return reply({});
    case 'tools/list':
      return reply({ tools: TOOLS.map(({ run, ...t }) => t) });
    case 'tools/call': {
      const tool = TOOLS.find(t => t.name === params?.name);
      if (!tool) return fail(-32602, `Unknown tool: ${params?.name}`);
      try {
        const out = tool.run(params.arguments || {});
        return reply({ content: [{ type: 'text', text: JSON.stringify(out, null, 2) }], structuredContent: out, isError: false });
      } catch (e) {
        return reply({ content: [{ type: 'text', text: `Error: ${e.message}` }], isError: true });
      }
    }
    default:
      if (id === undefined) return null; // notification
      return fail(-32601, `Method not found: ${method}`);
  }
}

if (require.main === module) {
  let buf = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', chunk => {
    buf += chunk;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line) continue;
      try {
        const out = handle(JSON.parse(line));
        if (out) process.stdout.write(JSON.stringify(out) + '\n');
      } catch (e) { console.error('mnc-review-mcp:', e.message); }
    }
  });
  console.error('mnc-review-mcp running on stdio');
}

module.exports = { TOOLS, handle };
