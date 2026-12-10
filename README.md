# claude-play

Community-driven plugin marketplace for [Claude Code](https://claude.ai/code).

## Quick Start

```bash
# Add the marketplace (one-time)
claude plugin marketplace add odeciojunior/claude-play

# Install a plugin
claude plugin install productivity-tools@claude-play
```

Update: third-party marketplaces don't auto-update by default, so refresh manually.

```bash
claude plugin marketplace update claude-play
claude plugin update <plugin>@claude-play
```

## Available Plugins

| Plugin | Description | Category | Version |
|--------|-------------|----------|---------|
| [productivity-tools](plugins/productivity-tools/) | Research, analysis, planning, diagramming, and system health skills | productivity | 2.16.0 |
| [sql-server-tools](plugins/sql-server-tools/) | SQL Server performance monitoring, schema discovery, query optimization, T-SQL development, and code review agents | developer-tools | 1.1.0 |
| [mcp-sql-server](plugins/mcp-sql-server/) | Automated MCP SQL Server setup — connects Claude Code to SQL Server databases | developer-tools | 1.3.0 |
| [marketplace-tools](plugins/marketplace-tools/) | Maintainer tools: scaffold new plugins and validate plugin quality | developer-tools | 1.4.0 |

What changed in productivity-tools 2.16.0: read the [2.16.0 note](docs/releases/2026-12-10-productivity-tools-2.16.0.md) (fix release: acceptance evidence is measured by signed capture, a plan-coordinator step is never recorded with another commit's SHA and a hand-edited brief is asked about, `reject` and `ratify --amend` require `--origin`, gate commands with prose and plan file placeholders are refused; run `/reload-plugins` or restart after updating); in 2.15.2, the [2.15.2 note](docs/releases/2026-12-07-productivity-tools-2.15.2.md) (fix release: a short correction after a premature `script-runner` answer, only an existing decision turns off the final decision stop, merges of older roadmaps are not taken for the card's, the tracker retries transient Windows write errors; run `/reload-plugins` or restart after updating); in 2.15.0, the [2.15.0 note](docs/releases/2026-12-06-productivity-tools-2.15.0.md) (the P0-P3 plan work kept after review and fixed: `workflow-status.mjs`, `--payload-file`, preflight warnings, trailer handling; the unreviewable `orchestrate.mjs`, `git-step.mjs` and `verify-and-integrate` removed; `edge-case-untested` is a warning; run `/reload-plugins` or restart after updating); in 2.14.2, the [2.14.2 note](docs/releases/2026-12-05-productivity-tools-2.14.2.md) (fix release: the sync key command sits alone on its line and both merge commands carry the run trailer; run `/reload-plugins` or restart after updating); in 2.14.0, the [2.14.0 note](docs/releases/2026-12-05-productivity-tools-2.14.0.md) (spec and quality task reviews go out together; a resume can reuse the green gate baseline and the approved final review when only the run's own status commits and reports moved the target; run `/reload-plugins` or restart after updating); in 2.13.0, the [2.13.0 note](docs/releases/2026-12-04-productivity-tools-2.13.0.md) (fewer repeated steps on resume, two lean agents for the inline workflow steps, batched commits in plan-coordinator; run `/reload-plugins` or restart after updating); in 2.12.0, the [2.12.0 note](docs/releases/2026-12-04-productivity-tools-2.12.0.md) (spec and plan in a child workflow, sliced reads in parallel; needs Claude Code 2.1.332 or later); in 2.11.0, the [2.11.0 note](docs/releases/2026-12-04-productivity-tools-2.11.0.md) (Antigravity support removed; 2.10.4 is the last version with it); in 2.10.4, the [2.10.4 section](docs/releases/2026-12-03-productivity-tools-2.10.0.md#2104) of the 2.10.0 note; in 2.10.2, the [2.10.2 section](docs/releases/2026-12-03-productivity-tools-2.10.0.md#2102); in 2.10.0, the [2.10.0 note](docs/releases/2026-12-03-productivity-tools-2.10.0.md); in 2.9.0, the [2.9.0 note](docs/releases/2026-12-03-productivity-tools-2.9.0.md); in 2.8.0, the [2.8.0 note](docs/releases/2026-11-30-productivity-tools-2.8.0.md); in 2.7.0 and marketplace-tools 1.4.0, the [2.7.0 note](docs/releases/2026-11-28-productivity-tools-2.7.0.md) and the [1.4.0 note](docs/releases/2026-11-28-marketplace-tools-1.4.0.md); in 2.6.0, the [2.6.0 note](docs/releases/2026-11-25-productivity-tools-2.6.0.md); in 2.5.0, the [2.5.0 note](docs/releases/2026-11-24-productivity-tools-2.5.0.md); in 2.4.0, the [2.4.0 note](docs/releases/2026-11-23-productivity-tools-2.4.0.md); in 2.3.0, the [2.3.0 note](docs/releases/2026-11-17-productivity-tools-2.3.0.md); in 2.2.0, the [2.2.0 note](docs/releases/2026-11-15-productivity-tools-2.2.0.md); and in 2.1.0, the [2.1.0 note](docs/releases/2026-11-15-productivity-tools-2.1.0.md). Upgrading from 1.7.0 (breaking format changes in 2.0.0)? Read the [2.0.0 upgrade note](docs/releases/2026-11-15-productivity-tools-2.0.0.md) first (all in Portuguese).

## Contributing

We welcome plugin contributions! See [CONTRIBUTING.md](CONTRIBUTING.md) for the full guide.

**Quick version:**

1. Fork this repo
2. Copy `plugins/_template` to `plugins/your-plugin-name`
3. Add your skills, hooks, or agents
4. Open a PR

## License

[MIT](LICENSE)
