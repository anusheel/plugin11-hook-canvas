import test from 'node:test';
import assert from 'node:assert/strict';

import {
  BLUEPRINTS,
  addHookNodeToGraph,
  compilePromptToGraph,
  deriveGenUIWidgets,
  executeDryRunTrace,
  serializePluginBundle,
  validateGraphTopology,
} from '../src/lib/canvas-engine.ts';
import composeHandler from '../api/compose.ts';

test('all 4 built-in blueprints pass topology validation', () => {
  assert.equal(BLUEPRINTS.length, 4);
  for (const bp of BLUEPRINTS) {
    const result = validateGraphTopology(bp);
    assert.equal(
      result.valid,
      true,
      `Blueprint ${bp.name} failed validation: ${result.errors.join('; ')}`
    );
    assert.ok(result.stats.triggers >= 2);
    assert.ok(result.stats.hooks >= 3);
    assert.ok(result.stats.targets >= 2);
  }
});

test('validateGraphTopology catches cycles, backward edges, dangling edges, and invalid regex', () => {
  const broken = {
    nodes: [
      {
        id: 't1',
        column: 'trigger',
        label: 'PreToolUse',
        subtitle: 'Trigger',
        enabled: true,
        latencyMs: 2,
        triggerEvent: 'PreToolUse',
        description: 'Trigger',
      },
      {
        id: 'h1',
        column: 'hook',
        label: 'Broken Regex Hook',
        subtitle: 'Hook',
        enabled: true,
        latencyMs: 5,
        hookKind: 'policy_gate',
        matcher: '[unclosed(',
        action: 'deny',
        description: 'Bad regex',
      },
      {
        id: 'h2',
        column: 'hook',
        label: 'Cycle Hook',
        subtitle: 'Hook',
        enabled: true,
        latencyMs: 5,
        hookKind: 'audit_logger',
        matcher: '.*',
        action: 'allow',
        description: 'Cycle partner',
      },
      {
        id: 'm1',
        column: 'target',
        label: 'mcp-db',
        subtitle: 'MCP',
        enabled: true,
        latencyMs: 6,
        targetKind: 'mcp',
        targetRef: 'mcp://db',
        description: 'DB',
      },
    ],
    edges: [
      { id: 'e1', source: 't1', target: 'h1' },
      { id: 'e2', source: 'h1', target: 'h2' },
      { id: 'e3', source: 'h2', target: 'h1' }, // cycle
      { id: 'e4', source: 'm1', target: 'h2' }, // backward edge
      { id: 'e5', source: 'h1', target: 'missing-node' }, // dangling
    ],
  };

  const res = validateGraphTopology(broken);
  assert.equal(res.valid, false);
  assert.ok(res.errors.some((e) => e.includes('Invalid regex matcher')));
  assert.ok(res.errors.some((e) => e.includes('Cycle detected')));
  assert.ok(res.errors.some((e) => e.includes('Invalid backward edge')));
  assert.ok(res.errors.some((e) => e.includes('missing target node')));
});

test('executeDryRunTrace handles deny short-circuiting and disabled hook bypass', () => {
  const soc2 = structuredClone(BLUEPRINTS[0]);

  // With Policy Gate enabled, the prod Bash sample event is denied and targets do not execute
  const deniedTrace = executeDryRunTrace(soc2);
  assert.equal(deniedTrace.finalOutcome, 'denied');
  assert.equal(deniedTrace.blockedAtNodeId, 'hook-policy');
  assert.ok(deniedTrace.totalLatencyMs > 0);
  assert.equal(
    deniedTrace.hops.some((h) => h.column === 'target'),
    false,
    'Targets must not execute when PreToolUse hook denies'
  );
  // Secret Scrubber ran before Policy Gate and redacted the AWS key
  assert.ok(deniedTrace.finalPayload.includes('[REDACTED]'));

  // Now disable Policy Gate — trace should become rewritten (via Secret Scrubber) and execute target
  const policyNode = soc2.nodes.find((n) => n.id === 'hook-policy');
  assert.ok(policyNode);
  policyNode.enabled = false;

  const allowedAfterDisable = executeDryRunTrace(soc2);
  assert.equal(allowedAfterDisable.finalOutcome, 'rewritten');
  assert.equal(allowedAfterDisable.disabledHooks, 1);
  assert.equal(
    allowedAfterDisable.hops.some((h) => h.nodeId === 'hook-policy' && h.status === 'disabled'),
    true
  );
  assert.equal(
    allowedAfterDisable.hops.some((h) => h.column === 'target' && h.status === 'executed'),
    true
  );
});

test('serializePluginBundle outputs valid Agent Plugins 1.1 manifests and excludes disabled hooks', () => {
  const dbGraph = structuredClone(BLUEPRINTS[3]);
  const scrubber = dbGraph.nodes.find((n) => n.id === 'hook-scrubber');
  assert.ok(scrubber);
  scrubber.enabled = false;

  const bundle = serializePluginBundle(dbGraph);
  assert.equal(bundle.specVersion, '1.1');
  assert.ok(bundle.files['plugin.json']);
  assert.ok(bundle.files['hooks/hooks.json']);
  assert.ok(bundle.files['mcp.json']);

  const skillFileKey = Object.keys(bundle.files).find((k) => k.endsWith('SKILL.md'));
  assert.ok(skillFileKey, 'Bundle must contain a skills/*/SKILL.md file');

  const pluginJson = JSON.parse(bundle.files['plugin.json']);
  assert.equal(pluginJson.specVersion, '1.1');
  assert.equal(pluginJson.hooks, './hooks/hooks.json');
  assert.equal(pluginJson.mcpServers, './mcp.json');

  const hooksJson = JSON.parse(bundle.files['hooks/hooks.json']);
  assert.equal(hooksJson.specVersion, '1.1');
  assert.ok(Array.isArray(hooksJson.hooks.PreToolUse));
  // Only the enabled Policy Gate should be serialized under PreToolUse (scrubber was disabled)
  assert.equal(hooksJson.hooks.PreToolUse.length, 1);
  assert.equal(hooksJson.hooks.PreToolUse[0].hooks[0].permissionDecision, 'deny');
});

test('compilePromptToGraph compiles natural language prompts into valid executable pipelines', () => {
  const prompts = [
    'Block Terraform destroy, scrub AWS tokens, and require human approval before prod deploy',
    'Guard Stripe billing refunds with approval gate and audit logs',
    'Build a zero-trust Postgres analytics agent with PII masking',
    'Automate PR review with test output formatting and merge approval',
  ];

  for (const prompt of prompts) {
    const graph = compilePromptToGraph(prompt);
    const validation = validateGraphTopology(graph);
    assert.equal(
      validation.valid,
      true,
      `Prompt "${prompt}" produced invalid graph: ${validation.errors.join('; ')}`
    );

    const trace = executeDryRunTrace(graph);
    assert.ok(trace.hops.length >= 2);
    const widgets = deriveGenUIWidgets(graph, trace);
    assert.ok(widgets.some((w) => w.type === 'pipeline_health'));
    assert.ok(widgets.some((w) => w.type === 'dry_run_trace'));
    assert.ok(widgets.some((w) => w.type === 'interactive_gate_widget'));
    assert.ok(widgets.some((w) => w.type === 'manifest_preview'));
  }
});

test('addHookNodeToGraph wires new portable hook cleanly while preserving DAG validity', () => {
  const base = structuredClone(BLUEPRINTS[1]);
  const { graph, newNodeId } = addHookNodeToGraph(base, {
    kind: 'secret_scrubber',
    triggerEvent: 'PreToolUse',
    matcher: 'Bash|gh',
    action: 'updatedInput',
  });

  assert.ok(graph.nodes.some((n) => n.id === newNodeId));
  assert.ok(graph.edges.some((e) => e.target === newNodeId));
  assert.ok(graph.edges.some((e) => e.source === newNodeId));
  assert.equal(validateGraphTopology(graph).valid, true);
});

test('/api/compose serverless handler returns valid fallback response without LLM env', async () => {
  const prevUrl = process.env.LLM_BASE_URL;
  const prevGpuUrl = process.env.GPU_LLM_BASE_URL;
  delete process.env.LLM_BASE_URL;
  delete process.env.GPU_LLM_BASE_URL;

  try {
    let statusCode = 0;
    let payload = null;
    const mockRes = {
      status(code) {
        statusCode = code;
        return this;
      },
      setHeader() {},
      json(body) {
        payload = body;
      },
    };

    await composeHandler(
      {
        method: 'POST',
        body: {
          prompt: 'Require approval before Kubernetes rollbacks and mask customer PII in logs',
        },
      },
      mockRes
    );

    assert.equal(statusCode, 200);
    assert.equal(payload.ok, true);
    assert.equal(payload.source, 'fallback');
    assert.equal(validateGraphTopology(payload.graph).valid, true);
    assert.ok(payload.bundle.files['hooks/hooks.json']);
    assert.ok(Array.isArray(payload.widgets) && payload.widgets.length >= 4);

    // Verify 405 on GET
    await composeHandler({ method: 'GET' }, mockRes);
    assert.equal(statusCode, 405);
  } finally {
    if (prevUrl !== undefined) process.env.LLM_BASE_URL = prevUrl;
    if (prevGpuUrl !== undefined) process.env.GPU_LLM_BASE_URL = prevGpuUrl;
  }
});
