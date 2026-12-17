# Hook Canvas (`plugin11-hook-canvas`)

**Visual Hook-Chain Composer & Generative Agent UI for Agent Plugins 1.1**

Built for [`@vercel`'s Agent Plugins 1.1 Portable Hooks](https://x.com/vercel/status/2133313310997033451) ([changelog](https://vercel.com/changelog/agent-plugins-1-1-brings-portable-hooks-to-agents)).

**Live Demo:** https://plugin11-hook-canvas.vercel.app

## What It Does

1. **Generative UI Command Bar (`⌘K`) + Blueprints**: Type a 1-sentence goal (or pick a blueprint) to synthesize and animate a complete Agent Plugins 1.1 hook chain via `/api/compose` (live OpenAI-compatible LLM inference with instant deterministic Edge Fallback).
2. **Interactive 3-Column Visual Hook Canvas**: Wire **Lifecycle Triggers** (`SessionStart`, `UserPromptSubmit`, `PreToolUse`, `PostToolUse`, `Stop`) → **Portable 1.1 Hook Nodes** (`Policy Gate`, `Secret Scrubber`, `Context Injector`, `Auto-Formatter`, `Approval Gate`, `Audit Logger`) → **Target Skills & MCP Servers** over SVG bezier edges.
3. **Animated Dry-Run Trace Simulator**: Edit the test tool name/payload and run a live trace to watch signal pulses travel node-by-node with per-hop latency, `updatedInput` payload rewrites, and `allow`/`ask`/`deny` short-circuiting.
4. **Generative UI Inspector & 1.1 Bundle Exporter**: Live `pipeline_health`, `dry_run_trace`, `interactive_gate_widget`, and `manifest_preview` cards plus 1-click copy/download of spec-compliant `plugin.json`, `hooks/hooks.json`, `skills/*/SKILL.md`, and `mcp.json`.
5. **UI SDK Behavior Layer (`navigator.modelContext`)**: Exposes `generate_hook_graph`, `add_hook_node`, `toggle_node`, `run_pipeline_trace`, and `export_plugin_bundle` to browser agents.

## Environment Variables (Server-Side Only)

Copy `.env.example` to `.env.local` (or configure in Vercel Project Settings):

- `LLM_BASE_URL` — OpenAI-compatible `/v1` base URL (e.g. `https://api.openai.com/v1` or local vLLM/Ollama)
- `LLM_MODEL` — Model identifier (e.g. `gpt-4.1-mini`)
- `LLM_API_KEY` — Server-side Bearer token (never exposed to the browser)
- `LLM_JSON_PREFILL` — Optional (`1` enables assistant `{` prefill for reasoning vLLM endpoints)

When unset, `/api/compose` seamlessly runs in deterministic Edge Fallback mode with zero API keys required.

## Development & Verification

```bash
npm install
npm run typecheck
npm run build
npm test
```

## License

MIT
