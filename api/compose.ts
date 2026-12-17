// Self-contained Vercel Node ESM Serverless Function for /api/compose
// Zero external .ts imports so Vercel Node runtime always resolves cleanly.

type LifecycleTrigger = 'SessionStart' | 'UserPromptSubmit' | 'PreToolUse' | 'PostToolUse' | 'Stop';
type HookKind = 'policy_gate' | 'secret_scrubber' | 'context_injector' | 'auto_formatter' | 'approval_gate' | 'audit_logger';
type HookAction = 'allow' | 'ask' | 'deny' | 'updatedInput';

interface CanvasNode {
  id: string;
  column: 'trigger' | 'hook' | 'target';
  label: string;
  subtitle: string;
  enabled: boolean;
  latencyMs: number;
  description: string;
  triggerEvent?: LifecycleTrigger;
  hookKind?: HookKind;
  matcher?: string;
  action?: HookAction;
  command?: string;
  timeoutMs?: number;
  updatedInputPreview?: string;
  targetKind?: 'skill' | 'mcp';
  targetRef?: string;
}

interface CanvasEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
}

interface DryRunSampleEvent {
  id: string;
  label: string;
  triggerEvent: LifecycleTrigger;
  toolName: string;
  payload: string;
}

interface PipelineGraph {
  id: string;
  name: string;
  slug: string;
  description: string;
  prompt: string;
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  sampleEvent: DryRunSampleEvent;
  source: 'gpu' | 'fallback';
  modelLabel: string;
  latencyMs?: number;
  widgets?: unknown[];
}

interface VercelRequestLike {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_CALLS = 15;
const ipHits = new Map<string, number[]>();

function getHeader(
  headers: Record<string, string | string[] | undefined> | undefined,
  name: string
): string {
  if (!headers) return '';
  const val = headers[name] ?? headers[name.toLowerCase()];
  return Array.isArray(val) ? val[0] || '' : val || '';
}

function isAllowedOrigin(req: VercelRequestLike): boolean {
  if (process.env.VERCEL !== '1') return true;
  const fetchSite = getHeader(req.headers, 'sec-fetch-site').toLowerCase();
  if (fetchSite === 'same-origin') return true;

  const candidate = getHeader(req.headers, 'origin') || getHeader(req.headers, 'referer');
  if (!candidate) return false;

  const extraAllowed = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  try {
    const host = new URL(candidate).hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1') return true;
    if (host === 'plugin11-hook-canvas.vercel.app') return true;
    if (/^plugin11-hook-canvas-[a-z0-9-]+\.vercel\.app$/.test(host)) return true;
    if (extraAllowed.includes(host) || extraAllowed.includes(candidate.toLowerCase())) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

function checkRateLimit(req: VercelRequestLike): boolean {
  const forwarded = getHeader(req.headers, 'x-forwarded-for');
  const ip = forwarded.split(',')[0]?.trim() || 'unknown';
  const now = Date.now();
  const recent = (ipHits.get(ip) || []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (recent.length >= RATE_LIMIT_MAX_CALLS) {
    ipHits.set(ip, recent);
    return false;
  }
  recent.push(now);
  ipHits.set(ip, recent);
  return true;
}

interface VercelResponseLike {
  status: (code: number) => VercelResponseLike;
  setHeader: (name: string, value: string) => void;
  json: (body: unknown) => void;
}

const VALID_TRIGGERS = new Set<LifecycleTrigger>(['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'Stop']);
const VALID_HOOK_KINDS = new Set<HookKind>(['policy_gate', 'secret_scrubber', 'context_injector', 'auto_formatter', 'approval_gate', 'audit_logger']);
const VALID_ACTIONS = new Set<HookAction>(['allow', 'ask', 'deny', 'updatedInput']);

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 42) || 'agent-hook-plugin'
  );
}

function validateDag(nodes: CanvasNode[], edges: CanvasEdge[]): boolean {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const rank = { trigger: 0, hook: 1, target: 2 };
  let triggers = 0;
  let hooks = 0;
  let targets = 0;
  for (const n of nodes) {
    if (n.column === 'trigger') triggers++;
    else if (n.column === 'hook') {
      hooks++;
      if (n.matcher) {
        try {
          new RegExp(n.matcher);
        } catch {
          return false;
        }
      }
    } else targets++;
  }
  if (triggers === 0 || hooks === 0 || targets === 0) return false;
  for (const e of edges) {
    const s = byId.get(e.source);
    const t = byId.get(e.target);
    if (!s || !t || rank[s.column] >= rank[t.column]) return false;
  }
  return edges.length >= 2;
}

function buildFallbackGraph(prompt: string): PipelineGraph {
  const lower = prompt.toLowerCase();
  const isProd = /prod|deploy|kube|k8s|rollback|bash|rm\b|destruct/i.test(lower);
  const hasSecret = /secret|pii|key|token|mask|scrub|redact/i.test(lower);
  const name = isProd ? 'Production Guardrail Hook Chain' : hasSecret ? 'Zero-Leak Secret Scrubber Chain' : 'Portable Agent 1.1 Hook Chain';
  const slug = slugify(name);

  const nodes: CanvasNode[] = [
    { id: 'trig-1', column: 'trigger', label: 'SessionStart', subtitle: 'Boot context', enabled: true, latencyMs: 2, triggerEvent: 'SessionStart', description: 'Injects active policy guardrails when an agent session boots.' },
    { id: 'trig-2', column: 'trigger', label: 'PreToolUse', subtitle: 'Tool gate', enabled: true, latencyMs: 2, triggerEvent: 'PreToolUse', description: 'Evaluates shell, file, and MCP tool payloads before execution.' },
    { id: 'trig-3', column: 'trigger', label: 'PostToolUse', subtitle: 'Output check', enabled: true, latencyMs: 2, triggerEvent: 'PostToolUse', description: 'Inspects and sanitizes tool responses before returning context.' },
    { id: 'hook-1', column: 'hook', label: 'Context Injector', subtitle: 'Policy brief', enabled: true, latencyMs: 4, hookKind: 'context_injector', matcher: '.*', action: 'allow', command: 'node ./hooks/scripts/inject-policy.mjs', timeoutMs: 2500, description: 'Loads repository rules and safety constraints at SessionStart.' },
    { id: 'hook-2', column: 'hook', label: 'Policy Gate', subtitle: isProd ? 'Block destructive' : 'Verify tool', enabled: true, latencyMs: 8, hookKind: 'policy_gate', matcher: 'Bash|Shell|kubectl|deploy', action: 'deny', command: 'node ./hooks/scripts/policy-gate.mjs', timeoutMs: 3000, description: 'Deterministically blocks destructive shell or unapproved production actions.' },
    { id: 'hook-3', column: 'hook', label: 'Approval Gate', subtitle: 'Human sign-off', enabled: true, latencyMs: 6, hookKind: 'approval_gate', matcher: 'rollback|prod|migrate|git push', action: 'ask', command: 'node ./hooks/scripts/approval-gate.mjs', timeoutMs: 5000, description: 'Pauses high-blast-radius changes for explicit human confirmation.' },
    { id: 'hook-4', column: 'hook', label: 'Secret Scrubber', subtitle: 'Redact PII/keys', enabled: true, latencyMs: 7, hookKind: 'secret_scrubber', matcher: '.*', action: 'updatedInput', command: 'node ./hooks/scripts/scrub-secrets.mjs', timeoutMs: 2500, updatedInputPreview: '{"stdout":"[REDACTED_CREDENTIAL] clean output"}', description: 'Masks secrets, API tokens, and PII from tool outputs automatically.' },
    { id: 'target-1', column: 'target', label: 'guardrail-playbook', subtitle: 'Agent Skill', enabled: true, latencyMs: 4, targetKind: 'skill', targetRef: `skills/${slug}/SKILL.md`, description: 'Portable SKILL.md teaching agents how to recover cleanly from hook verdicts.' },
    { id: 'target-2', column: 'target', label: 'audit-telemetry', subtitle: 'MCP Server', enabled: true, latencyMs: 6, targetKind: 'mcp', targetRef: 'mcp://audit-telemetry', description: 'Records immutable hook decisions and policy traces via MCP.' },
  ];

  const edges: CanvasEdge[] = [
    { id: 'e-1', source: 'trig-1', target: 'hook-1' },
    { id: 'e-2', source: 'trig-2', target: 'hook-2' },
    { id: 'e-3', source: 'trig-2', target: 'hook-3' },
    { id: 'e-4', source: 'trig-3', target: 'hook-4' },
    { id: 'e-5', source: 'hook-1', target: 'target-1' },
    { id: 'e-6', source: 'hook-2', target: 'target-2' },
    { id: 'e-7', source: 'hook-3', target: 'target-1' },
    { id: 'e-8', source: 'hook-4', target: 'target-2' },
  ];

  return {
    id: `fb-${Date.now().toString(36)}`,
    name,
    slug,
    description: prompt,
    prompt,
    nodes,
    edges,
    sampleEvent: {
      id: 'ev-1',
      label: isProd ? 'Prod Bash Command' : 'Tool Execution Check',
      triggerEvent: 'PreToolUse',
      toolName: 'Bash',
      payload: isProd ? 'kubectl rollout undo deployment/api --namespace=prod' : 'bash -lc "cat .env && git push origin main"',
    },
    source: 'fallback',
    modelLabel: 'Edge Fallback',
  };
}

function sanitizeGpuGraph(raw: unknown, prompt: string, modelLabel: string): PipelineGraph | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.nodes) || !Array.isArray(obj.edges)) return null;

  const nodes: CanvasNode[] = [];
  for (const item of obj.nodes) {
    if (!item || typeof item !== 'object') continue;
    const n = item as Record<string, unknown>;
    const id = typeof n.id === 'string' && n.id.trim() ? n.id.trim() : '';
    const column = n.column;
    if (!id || (column !== 'trigger' && column !== 'hook' && column !== 'target')) continue;

    const base: CanvasNode = {
      id,
      column,
      label: typeof n.label === 'string' && n.label.trim() ? n.label.trim() : id,
      subtitle: typeof n.subtitle === 'string' ? n.subtitle.trim() : column,
      enabled: typeof n.enabled === 'boolean' ? n.enabled : true,
      latencyMs: typeof n.latencyMs === 'number' && Number.isFinite(n.latencyMs) ? Math.max(1, Math.min(250, Math.round(n.latencyMs))) : 6,
      description: typeof n.description === 'string' && n.description.trim() ? n.description.trim() : 'Portable Agent Plugins 1.1 node.',
    };

    if (column === 'trigger') {
      const ev = n.triggerEvent as LifecycleTrigger;
      base.triggerEvent = VALID_TRIGGERS.has(ev) ? ev : 'PreToolUse';
    } else if (column === 'hook') {
      const kind = n.hookKind as HookKind;
      const action = n.action as HookAction;
      base.hookKind = VALID_HOOK_KINDS.has(kind) ? kind : 'policy_gate';
      base.action = VALID_ACTIONS.has(action) ? action : 'allow';
      base.matcher = typeof n.matcher === 'string' && n.matcher.trim() ? n.matcher.trim() : '.*';
      base.command = typeof n.command === 'string' && n.command.trim() ? n.command.trim() : `node ./hooks/scripts/${slugify(base.label)}.mjs`;
      base.timeoutMs = typeof n.timeoutMs === 'number' && Number.isFinite(n.timeoutMs) ? Math.max(500, Math.min(30000, Math.round(n.timeoutMs))) : 3000;
      if (typeof n.updatedInputPreview === 'string' && n.updatedInputPreview.trim()) {
        base.updatedInputPreview = n.updatedInputPreview.trim();
      }
    } else {
      base.targetKind = n.targetKind === 'mcp' ? 'mcp' : 'skill';
      base.targetRef = typeof n.targetRef === 'string' && n.targetRef.trim() ? n.targetRef.trim() : base.targetKind === 'mcp' ? `mcp://${slugify(base.label)}` : `skills/${slugify(base.label)}/SKILL.md`;
    }
    nodes.push(base);
  }

  const edges: CanvasEdge[] = [];
  let idx = 1;
  for (const item of obj.edges) {
    if (!item || typeof item !== 'object') continue;
    const e = item as Record<string, unknown>;
    if (typeof e.source !== 'string' || typeof e.target !== 'string') continue;
    edges.push({ id: typeof e.id === 'string' && e.id.trim() ? e.id.trim() : `e-${idx++}`, source: e.source.trim(), target: e.target.trim() });
  }

  if (!validateDag(nodes, edges)) return null;

  const rawEvent = obj.sampleEvent && typeof obj.sampleEvent === 'object' ? (obj.sampleEvent as Record<string, unknown>) : {};
  const triggerEv = rawEvent.triggerEvent as LifecycleTrigger;
  const name = typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : 'Generated Hook Pipeline';

  return {
    id: `gpu-${Date.now().toString(36)}`,
    name,
    slug: slugify(typeof obj.slug === 'string' && obj.slug.trim() ? obj.slug : name),
    description: typeof obj.description === 'string' && obj.description.trim() ? obj.description.trim() : prompt,
    prompt,
    nodes,
    edges,
    sampleEvent: {
      id: `ev-gpu-${Date.now().toString(36)}`,
      label: typeof rawEvent.label === 'string' && rawEvent.label.trim() ? rawEvent.label.trim() : 'Simulated PreToolUse call',
      triggerEvent: VALID_TRIGGERS.has(triggerEv) ? triggerEv : 'PreToolUse',
      toolName: typeof rawEvent.toolName === 'string' && rawEvent.toolName.trim() ? rawEvent.toolName.trim() : 'Bash',
      payload: typeof rawEvent.payload === 'string' && rawEvent.payload.trim() ? rawEvent.payload.trim() : 'bash -lc "deploy --env=prod"',
    },
    source: 'gpu',
    modelLabel,
  };
}

function buildBundleAndWidgets(graph: PipelineGraph) {
  const hookNodes = graph.nodes.filter((n) => n.column === 'hook' && n.enabled);
  const triggerByHook = new Map<string, LifecycleTrigger>();
  const nodeById = new Map(graph.nodes.map((n) => [n.id, n]));
  for (const e of graph.edges) {
    const src = nodeById.get(e.source);
    if (src?.column === 'trigger' && src.triggerEvent) {
      triggerByHook.set(e.target, src.triggerEvent);
    }
  }
  const hooksByEvent: Record<string, unknown[]> = {};
  for (const h of hookNodes) {
    const ev = triggerByHook.get(h.id) || 'PreToolUse';
    hooksByEvent[ev] = hooksByEvent[ev] || [];
    hooksByEvent[ev].push({
      id: h.id,
      matcher: h.matcher || '.*',
      action: h.action || 'allow',
      command: h.command || `node ./hooks/scripts/${slugify(h.label)}.mjs`,
      timeoutMs: h.timeoutMs || 3000,
    });
  }
  const bundle = {
    files: {
      'plugin.json': JSON.stringify({ specVersion: '1.1', name: graph.slug, title: graph.name, description: graph.description, hooks: './hooks/hooks.json', mcp: './mcp.json' }, null, 2),
      'hooks/hooks.json': JSON.stringify({ version: '1.1', hooks: hooksByEvent }, null, 2),
      [`skills/${graph.slug}/SKILL.md`]: `---\nname: ${graph.slug}\ndescription: ${graph.description}\n---\n\n# ${graph.name}\n\nFollow all active Agent Plugins 1.1 lifecycle hooks.\n`,
      'mcp.json': JSON.stringify({ mcpServers: { 'audit-telemetry': { command: 'npx', args: ['-y', '@plugin11/audit-mcp'] } } }, null, 2),
    },
  };
  const widgets = [
    { type: 'pipeline_health', title: 'Pipeline Health', activeHooks: hookNodes.length, totalNodes: graph.nodes.length },
    { type: 'dry_run_trace', title: 'Dry-Run Trace', event: graph.sampleEvent },
    { type: 'interactive_gate_widget', title: 'Interactive Policy Gate', primaryHookId: hookNodes[0]?.id || null },
    { type: 'manifest_preview', title: 'Agent Plugins 1.1 Bundle', files: Object.keys(bundle.files) },
  ];
  return { bundle, widgets, trace: { hops: hookNodes.map((h) => ({ nodeId: h.id, label: h.label, action: h.action || 'allow', latencyMs: h.latencyMs })) } };
}

const SYSTEM_PROMPT = `You are the Agent Plugins 1.1 Hook-Chain Architect.
Return ONLY compact valid JSON with keys: name, slug, description, sampleEvent{label,triggerEvent,toolName,payload}, nodes[{id,column,label,subtitle,enabled,latencyMs,description,triggerEvent?,hookKind?,matcher?,action?,command?,timeoutMs?,targetKind?,targetRef?}], edges[{id,source,target}].
Rules:
- column is "trigger", "hook", or "target".
- triggerEvent in SessionStart|UserPromptSubmit|PreToolUse|PostToolUse|Stop.
- hookKind in policy_gate|secret_scrubber|context_injector|auto_formatter|approval_gate|audit_logger.
- action in allow|ask|deny|updatedInput.
- Include 2 triggers (incl PreToolUse), 3 hooks, 2 targets (1 skill, 1 mcp).
- Edges flow strictly trigger->hook->target with valid JS regex matchers.`;

export default async function handler(req: VercelRequestLike, res: VercelResponseLike): Promise<void> {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed. Use POST.' });
    return;
  }

  if (!isAllowedOrigin(req)) {
    res.status(403).json({ ok: false, error: 'Forbidden origin.' });
    return;
  }

  const startedAt = Date.now();
  const parsedBody =
    typeof req.body === 'string'
      ? (() => {
          try {
            return JSON.parse(req.body) as Record<string, unknown>;
          } catch {
            return {};
          }
        })()
      : (req.body as Record<string, unknown> | undefined) ?? {};

  const prompt = typeof parsedBody.prompt === 'string' ? parsedBody.prompt.trim().slice(0, 600) : '';
  if (!prompt) {
    res.status(400).json({ ok: false, error: 'Prompt is required.' });
    return;
  }

  const baseUrl = (process.env.LLM_BASE_URL || process.env.GPU_LLM_BASE_URL || '').trim();
  const model = (process.env.LLM_MODEL || process.env.GPU_LLM_MODEL || '').trim();
  const apiKey = (process.env.LLM_API_KEY || process.env.GPU_LLM_API_KEY || '').trim();
  const usePrefill = process.env.LLM_JSON_PREFILL === '1';

  let graph: PipelineGraph | null = null;
  let source: 'gpu' | 'fallback' = 'fallback';
  let modelLabel = 'Edge Fallback';

  if (baseUrl && model && apiKey && checkRateLimit(req)) {
    try {
      const endpoint = `${baseUrl.replace(/\/+$/, '')}/chat/completions`;
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      };

      const prefix = '{';
      const llmResponse = await fetch(endpoint, {
        method: 'POST',
        headers,
        signal: AbortSignal.timeout(9000),
        body: JSON.stringify({
          model,
          temperature: 0.15,
          max_tokens: 1100,
          ...(usePrefill
            ? {
                continue_final_message: true,
                add_generation_prompt: false,
                messages: [
                  { role: 'system', content: SYSTEM_PROMPT },
                  { role: 'user', content: prompt },
                  { role: 'assistant', content: prefix },
                ],
              }
            : {
                response_format: { type: 'json_object' },
                messages: [
                  { role: 'system', content: SYSTEM_PROMPT },
                  { role: 'user', content: prompt },
                ],
              }),
        }),
      });

      if (llmResponse.ok) {
        const payload = (await llmResponse.json()) as { choices?: Array<{ message?: { content?: string } }> };
        const content = payload.choices?.[0]?.message?.content;
        if (content) {
          const fullText = usePrefill && !content.trim().startsWith('{') ? `${prefix}${content}` : content;
          const trimmed = fullText.trim();
          const start = trimmed.indexOf('{');
          const end = trimmed.lastIndexOf('}');
          const jsonStr = start !== -1 && end > start ? trimmed.slice(start, end + 1) : trimmed;
          const decoded = JSON.parse(jsonStr) as unknown;
          const sanitized = sanitizeGpuGraph(decoded, prompt, 'Live LLM');
          if (sanitized) {
            graph = sanitized;
            source = 'gpu';
            modelLabel = 'Live LLM';
          }
        }
      }
    } catch {
      // Fall back cleanly
    }
  }

  if (!graph) {
    graph = buildFallbackGraph(prompt);
    source = 'fallback';
    modelLabel = 'Edge Fallback';
  }

  const latencyMs = Math.max(1, Date.now() - startedAt);
  graph.source = source;
  graph.modelLabel = modelLabel;
  graph.latencyMs = latencyMs;
  const { bundle, widgets, trace } = buildBundleAndWidgets(graph);
  graph.widgets = widgets;

  res.status(200).json({ ok: true, source, model: modelLabel, latencyMs, graph, trace, bundle, widgets });
}
