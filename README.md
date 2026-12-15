# MNC Review Copilot MCP — free performance-review tools for AI assistants

<!-- mcp-name: io.github.danielpanda19960118/mnc-review-mcp -->

A free, MIT-licensed [Model Context Protocol](https://modelcontextprotocol.io)
server that gives Claude, ChatGPT, Cursor and other MCP clients real
performance-review tools. Zero dependencies, runs locally over stdio,
no data leaves your machine.

**Honest limits:** the bias check is a rule-based language heuristic —
it flags vague, gendered, age-related and personality-based wording and
missing measurable evidence, but it is **not HR or legal advice** and no
substitute for manager judgement or your company's review policy.
Drafts are assembled from the evidence you supply; weak evidence in,
weak review out (the tools tell you when that is happening).

> Need a calibration dashboard, 360 input collection, cycle tracking,
> CSV/print export, audit trails and multi-tenant hosting for a whole
> org? That's the **MNC Review Copilot rental**:
> **https://mnc-review-demo.pages.dev** — from $299/mo, with a 14-day
> paid pilot fully credited toward month one.

## Tools

| Tool | What it does |
|---|---|
| `check_review_bias` | Flag vague/gendered/age/personality language + missing evidence, with rewrite advice |
| `score_evidence` | Evidence count, metrics coverage, 0-100 defensibility score |
| `draft_review` | Evidence-based review draft (executive/coaching) with its own bias check attached |
| `calibrate_ratings` | Rating distribution, team averages, inflation/leniency warnings (structured or CSV) |
| `nine_box` | 9-box placement from performance + potential |
| `plan_review_cycle` | ~6-month cycle timeline with concrete dates from a start date |

## Install

```bash
npx -y mnc-review-mcp-server
```

Claude Code:

```bash
claude mcp add --transport stdio mnc-review -- npx -y mnc-review-mcp-server
```

Generic MCP client config:

```json
{
  "mcpServers": {
    "mnc-review": {
      "command": "npx",
      "args": ["-y", "mnc-review-mcp-server"]
    }
  }
}
```

Requires Node.js >= 18. No API keys, no environment variables.

## Example prompts

- "Bias-check this review draft and rewrite the flagged lines with evidence."
- "Here is my team's ratings CSV — calibrate it and tell me which teams look inflated."
- "Draft a coaching-tone review for Ana, rating 4, evidence: shipped billing migration 2 weeks early, cut support tickets 30%."

## Development

```bash
npm test
```

## License

MIT. The hosted MNC Review Copilot product is a separate commercial
rental; this free server is a genuinely useful subset, not a trial
that phones home.
