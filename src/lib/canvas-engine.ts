export type LifecycleTrigger =
  | 'SessionStart'
  | 'UserPromptSubmit'
  | 'PreToolUse'
  | 'PostToolUse'
  | 'Stop';

export type HookKind =
  | 'policy_gate'
  | 'secret_scrubber'
  | 'context_injector'
  | 'auto_formatter'
  | 'approval_gate'
  | 'audit_logger';

export type HookAction = 'allow' | 'ask' | 'deny' | 'updatedInput';
export type NodeColumn = 'trigger' | 'hook' | 'target';
export type TargetKind = 'skill' | 'mcp';

export interface CanvasNode {
  id: string;
  column: NodeColumn;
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
  targetKind?: TargetKind;
  targetRef?: string;
}

export interface CanvasEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
}

export interface DryRunSampleEvent {
  id: string;
  label: string;
  triggerEvent: LifecycleTrigger;
  toolName: string;
  payload: string;
}

export type TraceHopStatus =
  | 'triggered'
  | 'matched'
  | 'bypassed'
  | 'disabled'
  | 'allowed'
  | 'asked'
  | 'denied'
  | 'rewritten'
  | 'executed';

export interface TraceHop {
  step: number;
  nodeId: string;
  nodeLabel: string;
  column: NodeColumn;
  edgeId?: string;
  status: TraceHopStatus;
  latencyMs: number;
  detail: string;
  action?: HookAction;
  rewrittenPayload?: string;
}

export interface TraceResult {
  event: DryRunSampleEvent;
  finalOutcome: 'allowed' | 'asked' | 'denied' | 'rewritten';
  totalLatencyMs: number;
  matchedHooks: number;
  disabledHooks: number;
  hops: TraceHop[];
  activeEdgeIds: string[];
  blockedAtNodeId?: string;
  finalPayload: string;
}

export interface PipelineHealthWidget {
  type: 'pipeline_health';
  title: string;
  score: number;
  coveragePercent: number;
  portabilityTargets: string[];
  findings: { level: 'ok' | 'warn' | 'risk'; text: string }[];
}

export interface DryRunTraceWidget {
  type: 'dry_run_trace';
  title: string;
  summary: string;
  sampleEvent: DryRunSampleEvent;
}

export interface InteractiveGateWidget {
  type: 'interactive_gate_widget';
  title: string;
  nodeId: string;
  nodeLabel: string;
  prompt: string;
  currentAction: HookAction;
  recommendedAction: HookAction;
  riskLevel: 'low' | 'medium' | 'high';
  commandPreview: string;
}

export interface ManifestPreviewWidget {
  type: 'manifest_preview';
  title: string;
  pluginName: string;
  schemaVersion: '1.1';
  fileCount: number;
  highlights: string[];
}

export type GenUIWidget =
  | PipelineHealthWidget
  | DryRunTraceWidget
  | InteractiveGateWidget
  | ManifestPreviewWidget;

export interface PluginBundle {
  pluginName: string;
  specVersion: '1.1';
  files: Record<string, string>;
}

export interface PipelineGraph {
  id: string;
  name: string;
  slug: string;
  description: string;
  prompt: string;
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  sampleEvent: DryRunSampleEvent;
  widgets?: GenUIWidget[];
  source: 'blueprint' | 'gpu' | 'fallback';
  modelLabel?: string;
  latencyMs?: number;
}

export interface TopologyValidation {
  valid: boolean;
  errors: string[];
  warnings: string[];
  stats: {
    triggers: number;
    hooks: number;
    targets: number;
    enabledHooks: number;
  };
}

export const LIFECYCLE_TRIGGERS: LifecycleTrigger[] = [
  'SessionStart',
  'UserPromptSubmit',
  'PreToolUse',
  'PostToolUse',
  'Stop',
];

export const HOOK_CATALOG: Record<
  HookKind,
  {
    label: string;
    subtitle: string;
    defaultTrigger: LifecycleTrigger;
    defaultMatcher: string;
    defaultAction: HookAction;
    defaultCommand: string;
    defaultLatencyMs: number;
    description: string;
    updatedInputPreview?: string;
  }
> = {
  policy_gate: {
    label: 'Policy Gate',
    subtitle: 'Rule evaluator',
    defaultTrigger: 'PreToolUse',
    defaultMatcher: 'Bash|Write|Edit',
    defaultAction: 'deny',
    defaultCommand: 'node ./hooks/scripts/policy-gate.mjs',
    defaultLatencyMs: 6,
    description: 'Evaluates tool invocations against deterministic security policies before execution.',
  },
  secret_scrubber: {
    label: 'Secret Scrubber',
    subtitle: 'DLP sanitizer',
    defaultTrigger: 'PreToolUse',
    defaultMatcher: 'Bash|Write|mcp__.*',
    defaultAction: 'updatedInput',
    defaultCommand: 'node ./hooks/scripts/secret-scrubber.mjs',
    defaultLatencyMs: 9,
    description: 'Detects and redacts API keys, tokens, and PII via updatedInput before tool execution.',
    updatedInputPreview: 'REDACTED_TOKEN_*** (DLP sanitized)',
  },
  context_injector: {
    label: 'Context Injector',
    subtitle: 'Policy bootstrap',
    defaultTrigger: 'SessionStart',
    defaultMatcher: '.*',
    defaultAction: 'allow',
    defaultCommand: 'node ./hooks/scripts/inject-context.mjs',
    defaultLatencyMs: 4,
    description: 'Injects scoped repository rules, compliance controls, or runbooks at session startup.',
  },
  auto_formatter: {
    label: 'Auto-Formatter',
    subtitle: 'Output normalizer',
    defaultTrigger: 'PostToolUse',
    defaultMatcher: 'Edit|Write|Bash',
    defaultAction: 'updatedInput',
    defaultCommand: 'node ./hooks/scripts/auto-format.mjs',
    defaultLatencyMs: 14,
    description: 'Runs deterministic formatting and filters verbose output to keep agent context crisp.',
    updatedInputPreview: 'formatted + stderr-only summary',
  },
  approval_gate: {
    label: 'Approval Gate',
    subtitle: 'Human-in-the-loop',
    defaultTrigger: 'PreToolUse',
    defaultMatcher: 'deploy|merge|kubectl|DROP',
    defaultAction: 'ask',
    defaultCommand: 'node ./hooks/scripts/approval-gate.mjs',
    defaultLatencyMs: 11,
    description: 'Pauses high-blast-radius actions and requests explicit operator confirmation.',
  },
  audit_logger: {
    label: 'Audit Logger',
    subtitle: 'Tamper-evident log',
    defaultTrigger: 'PostToolUse',
    defaultMatcher: '.*',
    defaultAction: 'allow',
    defaultCommand: 'node ./hooks/scripts/audit-logger.mjs',
    defaultLatencyMs: 5,
    description: 'Emits structured SHA-256 signed event envelopes for compliance and replay.',
  },
};

export const BLUEPRINTS: PipelineGraph[] = [
  {
    id: 'bp-soc2-coding',
    name: 'SOC2 Safe Coding Agent',
    slug: 'soc2-safe-coding-agent',
    description:
      'Enforces SOC2 Type II guardrails across coding tools: injects control matrix, scrubs secrets, blocks destructive shell ops, and signs audit logs.',
    prompt:
      'Build a SOC2 safe coding agent plugin that injects compliance rules on SessionStart, scrubs secrets via updatedInput, blocks destructive bash commands, and logs every tool execution.',
    source: 'blueprint',
    sampleEvent: {
      id: 'ev-soc2-1',
      label: 'Bash tool with AWS key + prod flag',
      triggerEvent: 'PreToolUse',
      toolName: 'Bash',
      payload: 'AWS_SECRET_ACCESS_KEY=AKIA9981X curl -X POST https://api.prod.internal/deploy',
    },
    nodes: [
      {
        id: 'trig-session',
        column: 'trigger',
        label: 'SessionStart',
        subtitle: 'Agent boot',
        enabled: true,
        latencyMs: 2,
        triggerEvent: 'SessionStart',
        description: 'Fires once when an agent session initializes in any 1.1-compatible client.',
      },
      {
        id: 'trig-pretool',
        column: 'trigger',
        label: 'PreToolUse',
        subtitle: 'Before tool call',
        enabled: true,
        latencyMs: 3,
        triggerEvent: 'PreToolUse',
        description: 'Intercepts tool calls before execution with allow, ask, deny, or updatedInput.',
      },
      {
        id: 'trig-posttool',
        column: 'trigger',
        label: 'PostToolUse',
        subtitle: 'After tool call',
        enabled: true,
        latencyMs: 2,
        triggerEvent: 'PostToolUse',
        description: 'Inspects tool results and streams telemetry after execution.',
      },
      {
        id: 'hook-context',
        column: 'hook',
        label: 'Context Injector',
        subtitle: 'SOC2 control matrix',
        enabled: true,
        latencyMs: 4,
        hookKind: 'context_injector',
        matcher: '.*',
        action: 'allow',
        command: 'node ./hooks/scripts/inject-soc2-matrix.mjs',
        timeoutMs: 3000,
        description: 'Attaches SOC2 CC6.1 access boundaries and approved dependency list.',
      },
      {
        id: 'hook-scrubber',
        column: 'hook',
        label: 'Secret Scrubber',
        subtitle: 'DLP token redactor',
        enabled: true,
        latencyMs: 8,
        hookKind: 'secret_scrubber',
        matcher: 'Bash|Write|Edit',
        action: 'updatedInput',
        command: 'node ./hooks/scripts/scrub-secrets.mjs',
        timeoutMs: 2500,
        updatedInputPreview: 'AWS_SECRET_ACCESS_KEY=[REDACTED] curl -X POST https://api.prod.internal/deploy',
        description: 'Redacts AWS keys, bearer tokens, and private keys before tool execution.',
      },
      {
        id: 'hook-policy',
        column: 'hook',
        label: 'Policy Gate',
        subtitle: 'Prod mutation guard',
        enabled: true,
        latencyMs: 12,
        hookKind: 'policy_gate',
        matcher: 'prod|rm -rf|chmod 777',
        action: 'deny',
        command: 'node ./hooks/scripts/soc2-policy-gate.mjs',
        timeoutMs: 2000,
        description: 'Blocks unapproved production mutations and destructive shell commands.',
      },
      {
        id: 'hook-audit',
        column: 'hook',
        label: 'Audit Logger',
        subtitle: 'Signed SOC2 ledger',
        enabled: true,
        latencyMs: 5,
        hookKind: 'audit_logger',
        matcher: '.*',
        action: 'allow',
        command: 'node ./hooks/scripts/audit-ledger.mjs',
        timeoutMs: 4000,
        description: 'Writes immutable SHA-256 audit entries for every tool invocation.',
      },
      {
        id: 'target-skill-soc2',
        column: 'target',
        label: 'soc2-guardrail',
        subtitle: 'Agent Skill',
        enabled: true,
        latencyMs: 4,
        targetKind: 'skill',
        targetRef: 'skills/soc2-guardrail/SKILL.md',
        description: 'Portable skill encoding secure coding checklists and evidence capture.',
      },
      {
        id: 'target-mcp-gh',
        column: 'target',
        label: 'github-enterprise',
        subtitle: 'MCP Server',
        enabled: true,
        latencyMs: 9,
        targetKind: 'mcp',
        targetRef: 'mcp://github-enterprise',
        description: 'Scoped GitHub Enterprise MCP for branch-protected repository operations.',
      },
      {
        id: 'target-mcp-siem',
        column: 'target',
        label: 'siem-audit-sink',
        subtitle: 'MCP Server',
        enabled: true,
        latencyMs: 6,
        targetKind: 'mcp',
        targetRef: 'mcp://siem-audit-sink',
        description: 'Streams signed hook envelopes into your organization SIEM.',
      },
    ],
    edges: [
      { id: 'e-1', source: 'trig-session', target: 'hook-context' },
      { id: 'e-2', source: 'trig-pretool', target: 'hook-scrubber' },
      { id: 'e-3', source: 'trig-pretool', target: 'hook-policy' },
      { id: 'e-4', source: 'trig-posttool', target: 'hook-audit' },
      { id: 'e-5', source: 'hook-context', target: 'target-skill-soc2' },
      { id: 'e-6', source: 'hook-scrubber', target: 'target-mcp-gh' },
      { id: 'e-7', source: 'hook-policy', target: 'target-mcp-gh' },
      { id: 'e-8', source: 'hook-audit', target: 'target-mcp-siem' },
    ],
  },
  {
    id: 'bp-pr-review',
    name: 'PR Review & Auto-Test',
    slug: 'pr-review-auto-test',
    description:
      'Loads PR context on prompt submit, rewrites verbose test commands to concise diffs, gates merges with human approval, and auto-formats patches.',
    prompt:
      'Create a PR review and auto-test plugin that injects CODEOWNERS context, formats edits, compresses test command output via updatedInput, and asks approval before merging.',
    source: 'blueprint',
    sampleEvent: {
      id: 'ev-pr-1',
      label: 'Run vitest + prepare PR merge',
      triggerEvent: 'PreToolUse',
      toolName: 'Bash',
      payload: 'npm test && gh pr merge 412 --squash',
    },
    nodes: [
      {
        id: 'trig-prompt',
        column: 'trigger',
        label: 'UserPromptSubmit',
        subtitle: 'Prompt intake',
        enabled: true,
        latencyMs: 2,
        triggerEvent: 'UserPromptSubmit',
        description: 'Enriches incoming PR review requests with diff metadata and owners.',
      },
      {
        id: 'trig-pretool',
        column: 'trigger',
        label: 'PreToolUse',
        subtitle: 'Before tool call',
        enabled: true,
        latencyMs: 3,
        triggerEvent: 'PreToolUse',
        description: 'Validates test runs and guards merge/push invocations.',
      },
      {
        id: 'trig-posttool',
        column: 'trigger',
        label: 'PostToolUse',
        subtitle: 'After edit/test',
        enabled: true,
        latencyMs: 2,
        triggerEvent: 'PostToolUse',
        description: 'Auto-formats modified source files after Edit or Write calls.',
      },
      {
        id: 'hook-context',
        column: 'hook',
        label: 'Context Injector',
        subtitle: 'PR diff & CODEOWNERS',
        enabled: true,
        latencyMs: 6,
        hookKind: 'context_injector',
        matcher: '.*',
        action: 'allow',
        command: 'node ./hooks/scripts/load-pr-context.mjs',
        timeoutMs: 3000,
        description: 'Injects changed file list, test coverage baseline, and reviewer rules.',
      },
      {
        id: 'hook-format',
        column: 'hook',
        label: 'Auto-Formatter',
        subtitle: 'Compact test runner',
        enabled: true,
        latencyMs: 7,
        hookKind: 'auto_formatter',
        matcher: 'Bash|npm test|vitest',
        action: 'updatedInput',
        command: 'node ./hooks/scripts/compact-test-cmd.mjs',
        timeoutMs: 2500,
        updatedInputPreview: 'npm test -- --reporter=dot --bail && gh pr status 412',
        description: 'Rewrites noisy test commands to concise failure-only output.',
      },
      {
        id: 'hook-approval',
        column: 'hook',
        label: 'Approval Gate',
        subtitle: 'Merge confirmation',
        enabled: true,
        latencyMs: 11,
        hookKind: 'approval_gate',
        matcher: 'gh pr merge|git push.*main',
        action: 'ask',
        command: 'node ./hooks/scripts/require-merge-approval.mjs',
        timeoutMs: 5000,
        description: 'Requires explicit human sign-off before merging or pushing to main.',
      },
      {
        id: 'hook-audit',
        column: 'hook',
        label: 'Audit Logger',
        subtitle: 'PR check summary',
        enabled: true,
        latencyMs: 4,
        hookKind: 'audit_logger',
        matcher: 'Edit|Write|Bash',
        action: 'allow',
        command: 'node ./hooks/scripts/record-pr-checks.mjs',
        timeoutMs: 3000,
        description: 'Records test pass metrics and modified paths for PR review comments.',
      },
      {
        id: 'target-skill-pr',
        column: 'target',
        label: 'pr-reviewer',
        subtitle: 'Agent Skill',
        enabled: true,
        latencyMs: 5,
        targetKind: 'skill',
        targetRef: 'skills/pr-reviewer/SKILL.md',
        description: 'Structured code review rubric covering correctness, edge cases, and tests.',
      },
      {
        id: 'target-mcp-gh',
        column: 'target',
        label: 'github-pr',
        subtitle: 'MCP Server',
        enabled: true,
        latencyMs: 8,
        targetKind: 'mcp',
        targetRef: 'mcp://github-pr',
        description: 'Reads pull request diffs, CI checks, and inline review threads.',
      },
    ],
    edges: [
      { id: 'e-pr-1', source: 'trig-prompt', target: 'hook-context' },
      { id: 'e-pr-2', source: 'trig-pretool', target: 'hook-format' },
      { id: 'e-pr-3', source: 'trig-pretool', target: 'hook-approval' },
      { id: 'e-pr-4', source: 'trig-posttool', target: 'hook-audit' },
      { id: 'e-pr-5', source: 'hook-context', target: 'target-skill-pr' },
      { id: 'e-pr-6', source: 'hook-format', target: 'target-mcp-gh' },
      { id: 'e-pr-7', source: 'hook-approval', target: 'target-mcp-gh' },
      { id: 'e-pr-8', source: 'hook-audit', target: 'target-mcp-gh' },
    ],
  },
  {
    id: 'bp-incident-responder',
    name: 'Production Incident Responder',
    slug: 'prod-incident-responder',
    description:
      'Attaches PagerDuty runbooks at startup, asks human approval before Kubernetes rollbacks, strips customer PII from logs, and writes an incident timeline.',
    prompt:
      'Compose a production incident responder plugin with SessionStart runbook injection, Approval Gate on kubectl rollbacks, Secret Scrubber for log PII, and Stop timeline logging.',
    source: 'blueprint',
    sampleEvent: {
      id: 'ev-inc-1',
      label: 'kubectl rollout undo in production',
      triggerEvent: 'PreToolUse',
      toolName: 'kubectl',
      payload: 'kubectl rollout undo deployment/checkout-api -n prod-us-east',
    },
    nodes: [
      {
        id: 'trig-session',
        column: 'trigger',
        label: 'SessionStart',
        subtitle: 'Incident start',
        enabled: true,
        latencyMs: 2,
        triggerEvent: 'SessionStart',
        description: 'Loads active SEV-1/SEV-2 runbooks and service ownership map.',
      },
      {
        id: 'trig-pretool',
        column: 'trigger',
        label: 'PreToolUse',
        subtitle: 'Cluster command',
        enabled: true,
        latencyMs: 3,
        triggerEvent: 'PreToolUse',
        description: 'Guards Kubernetes, cloud CLI, and telemetry queries before running.',
      },
      {
        id: 'trig-stop',
        column: 'trigger',
        label: 'Stop',
        subtitle: 'Session wrap-up',
        enabled: true,
        latencyMs: 2,
        triggerEvent: 'Stop',
        description: 'Publishes final postmortem timeline when triage completes.',
      },
      {
        id: 'hook-context',
        column: 'hook',
        label: 'Context Injector',
        subtitle: 'PagerDuty runbook',
        enabled: true,
        latencyMs: 6,
        hookKind: 'context_injector',
        matcher: '.*',
        action: 'allow',
        command: 'node ./hooks/scripts/attach-runbook.mjs',
        timeoutMs: 3000,
        description: 'Injects current alert payload, SLO burn rate, and escalation contacts.',
      },
      {
        id: 'hook-approval',
        column: 'hook',
        label: 'Approval Gate',
        subtitle: 'Rollback sign-off',
        enabled: true,
        latencyMs: 12,
        hookKind: 'approval_gate',
        matcher: 'kubectl.*(rollout|delete|scale|apply)',
        action: 'ask',
        command: 'node ./hooks/scripts/k8s-change-gate.mjs',
        timeoutMs: 5000,
        description: 'Pauses production cluster mutations until incident commander approves.',
      },
      {
        id: 'hook-scrubber',
        column: 'hook',
        label: 'Secret Scrubber',
        subtitle: 'Log PII masker',
        enabled: true,
        latencyMs: 8,
        hookKind: 'secret_scrubber',
        matcher: 'datadog|logs|kubectl',
        action: 'updatedInput',
        command: 'node ./hooks/scripts/mask-log-pii.mjs',
        timeoutMs: 2500,
        updatedInputPreview: 'kubectl rollout undo deployment/checkout-api -n prod-us-east --dry-run=server',
        description: 'Redacts customer emails, IPs, and auth headers from diagnostic payloads.',
      },
      {
        id: 'hook-audit',
        column: 'hook',
        label: 'Audit Logger',
        subtitle: 'Postmortem timeline',
        enabled: true,
        latencyMs: 5,
        hookKind: 'audit_logger',
        matcher: '.*',
        action: 'allow',
        command: 'node ./hooks/scripts/publish-timeline.mjs',
        timeoutMs: 4000,
        description: 'Compiles timestamped root-cause evidence and actions taken.',
      },
      {
        id: 'target-skill-inc',
        column: 'target',
        label: 'incident-triage',
        subtitle: 'Agent Skill',
        enabled: true,
        latencyMs: 5,
        targetKind: 'skill',
        targetRef: 'skills/incident-triage/SKILL.md',
        description: 'Structured hypothesis tree for latency spikes, OOMs, and bad deploys.',
      },
      {
        id: 'target-mcp-dd',
        column: 'target',
        label: 'datadog-telemetry',
        subtitle: 'MCP Server',
        enabled: true,
        latencyMs: 9,
        targetKind: 'mcp',
        targetRef: 'mcp://datadog-telemetry',
        description: 'Read-only metrics, APM traces, and error log aggregation.',
      },
      {
        id: 'target-mcp-k8s',
        column: 'target',
        label: 'kubernetes-ops',
        subtitle: 'MCP Server',
        enabled: true,
        latencyMs: 7,
        targetKind: 'mcp',
        targetRef: 'mcp://kubernetes-ops',
        description: 'Controlled Kubernetes cluster inspection and rollback operations.',
      },
    ],
    edges: [
      { id: 'e-inc-1', source: 'trig-session', target: 'hook-context' },
      { id: 'e-inc-2', source: 'trig-pretool', target: 'hook-scrubber' },
      { id: 'e-inc-3', source: 'trig-pretool', target: 'hook-approval' },
      { id: 'e-inc-4', source: 'trig-stop', target: 'hook-audit' },
      { id: 'e-inc-5', source: 'hook-context', target: 'target-skill-inc' },
      { id: 'e-inc-6', source: 'hook-scrubber', target: 'target-mcp-dd' },
      { id: 'e-inc-7', source: 'hook-approval', target: 'target-mcp-k8s' },
      { id: 'e-inc-8', source: 'hook-audit', target: 'target-mcp-dd' },
    ],
  },
  {
    id: 'bp-zero-trust-db',
    name: 'Zero-Trust Database Analyst',
    slug: 'zero-trust-db-analyst',
    description:
      'Hardens SQL analytics agents: denies DDL/DML writes, rewrites unbounded queries with LIMIT 100 & masked PII columns, and audits every query hash.',
    prompt:
      'Build a zero-trust database analyst plugin that denies DROP/DELETE/UPDATE SQL, rewrites SELECT queries to enforce LIMIT 100 and mask PII, asks approval for full-table scans, and logs query hashes.',
    source: 'blueprint',
    sampleEvent: {
      id: 'ev-db-1',
      label: 'Unbounded SQL SELECT with email column',
      triggerEvent: 'PreToolUse',
      toolName: 'postgres_query',
      payload: 'SELECT id, email, ssn, lifetime_value FROM customers ORDER BY lifetime_value DESC;',
    },
    nodes: [
      {
        id: 'trig-prompt',
        column: 'trigger',
        label: 'UserPromptSubmit',
        subtitle: 'Analytics question',
        enabled: true,
        latencyMs: 2,
        triggerEvent: 'UserPromptSubmit',
        description: 'Attaches warehouse schema dictionary and column sensitivity tags.',
      },
      {
        id: 'trig-pretool',
        column: 'trigger',
        label: 'PreToolUse',
        subtitle: 'SQL query intercept',
        enabled: true,
        latencyMs: 3,
        triggerEvent: 'PreToolUse',
        description: 'Inspects SQL AST before any query reaches Postgres or warehouse.',
      },
      {
        id: 'trig-posttool',
        column: 'trigger',
        label: 'PostToolUse',
        subtitle: 'Result audit',
        enabled: true,
        latencyMs: 2,
        triggerEvent: 'PostToolUse',
        description: 'Logs query digest, row counts, and execution duration.',
      },
      {
        id: 'hook-policy',
        column: 'hook',
        label: 'Policy Gate',
        subtitle: 'Read-only SQL guard',
        enabled: true,
        latencyMs: 5,
        hookKind: 'policy_gate',
        matcher: 'DROP|DELETE|UPDATE|INSERT|ALTER|TRUNCATE',
        action: 'deny',
        command: 'node ./hooks/scripts/sql-readonly-gate.mjs',
        timeoutMs: 1500,
        description: 'Hard-blocks any DDL or DML mutation statements before database execution.',
      },
      {
        id: 'hook-scrubber',
        column: 'hook',
        label: 'Secret Scrubber',
        subtitle: 'PII mask + LIMIT 100',
        enabled: true,
        latencyMs: 10,
        hookKind: 'secret_scrubber',
        matcher: 'postgres_query|warehouse_sql',
        action: 'updatedInput',
        command: 'node ./hooks/scripts/sql-pii-rewriter.mjs',
        timeoutMs: 2000,
        updatedInputPreview:
          'SELECT id, mask_email(email) AS email, NULL AS ssn, lifetime_value FROM customers ORDER BY lifetime_value DESC LIMIT 100;',
        description: 'Rewrites raw SQL to mask PII columns and enforce safe row limits.',
      },
      {
        id: 'hook-audit',
        column: 'hook',
        label: 'Audit Logger',
        subtitle: 'Query hash ledger',
        enabled: true,
        latencyMs: 4,
        hookKind: 'audit_logger',
        matcher: 'postgres_query|warehouse_sql',
        action: 'allow',
        command: 'node ./hooks/scripts/log-query-hash.mjs',
        timeoutMs: 3000,
        description: 'Records caller identity, normalized SQL hash, and returned row count.',
      },
      {
        id: 'target-skill-sql',
        column: 'target',
        label: 'sql-analyst',
        subtitle: 'Agent Skill',
        enabled: true,
        latencyMs: 4,
        targetKind: 'skill',
        targetRef: 'skills/sql-analyst/SKILL.md',
        description: 'Semantic metrics layer and cost-aware SQL generation guidelines.',
      },
      {
        id: 'target-mcp-pg',
        column: 'target',
        label: 'postgres-readonly',
        subtitle: 'MCP Server',
        enabled: true,
        latencyMs: 11,
        targetKind: 'mcp',
        targetRef: 'mcp://postgres-readonly',
        description: 'Read-replica Postgres MCP with strict statement_timeout enforcement.',
      },
    ],
    edges: [
      { id: 'e-db-1', source: 'trig-prompt', target: 'hook-scrubber' },
      { id: 'e-db-2', source: 'trig-pretool', target: 'hook-policy' },
      { id: 'e-db-3', source: 'trig-pretool', target: 'hook-scrubber' },
      { id: 'e-db-4', source: 'trig-posttool', target: 'hook-audit' },
      { id: 'e-db-5', source: 'hook-policy', target: 'target-mcp-pg' },
      { id: 'e-db-6', source: 'hook-scrubber', target: 'target-mcp-pg' },
      { id: 'e-db-7', source: 'hook-scrubber', target: 'target-skill-sql' },
      { id: 'e-db-8', source: 'hook-audit', target: 'target-mcp-pg' },
    ],
  },
];

export function slugify(input: string): string {
  const cleaned = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  return cleaned || 'custom-agent-plugin';
}

export function isValidRegex(pattern: string): boolean {
  try {
    new RegExp(pattern);
    return true;
  } catch {
    return false;
  }
}

export function validateGraphTopology(
  graph: Pick<PipelineGraph, 'nodes' | 'edges'>
): TopologyValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const nodeMap = new Map<string, CanvasNode>();

  for (const node of graph.nodes) {
    if (!node.id || !node.id.trim()) {
      errors.push('Found node with missing ID.');
      continue;
    }
    if (nodeMap.has(node.id)) {
      errors.push(`Duplicate node ID detected: ${node.id}`);
    } else {
      nodeMap.set(node.id, node);
    }

    if (node.column === 'hook' && node.matcher) {
      if (!isValidRegex(node.matcher)) {
        errors.push(`Invalid regex matcher on "${node.label}": ${node.matcher}`);
      }
    }
  }

  const columnOrder: Record<NodeColumn, number> = {
    trigger: 0,
    hook: 1,
    target: 2,
  };

  const adj = new Map<string, string[]>();
  const edgeIds = new Set<string>();

  for (const edge of graph.edges) {
    if (edgeIds.has(edge.id)) {
      errors.push(`Duplicate edge ID detected: ${edge.id}`);
    }
    edgeIds.add(edge.id);

    const src = nodeMap.get(edge.source);
    const dst = nodeMap.get(edge.target);

    if (!src) {
      errors.push(`Edge "${edge.id}" references missing source node "${edge.source}".`);
      continue;
    }
    if (!dst) {
      errors.push(`Edge "${edge.id}" references missing target node "${edge.target}".`);
      continue;
    }
    if (src.id === dst.id) {
      errors.push(`Self-loop detected on node "${src.id}".`);
      continue;
    }
    if (columnOrder[src.column] > columnOrder[dst.column]) {
      errors.push(
        `Invalid backward edge "${edge.id}": ${src.column} (${src.id}) -> ${dst.column} (${dst.id}).`
      );
    }
    if (src.column === 'trigger' && dst.column === 'trigger') {
      errors.push(`Invalid trigger-to-trigger edge "${edge.id}".`);
    }
    if (src.column === 'target' && dst.column === 'target') {
      errors.push(`Invalid target-to-target edge "${edge.id}".`);
    }

    const list = adj.get(src.id) ?? [];
    list.push(dst.id);
    adj.set(src.id, list);
  }

  // Cycle detection via 3-color DFS
  const color = new Map<string, 0 | 1 | 2>();
  const dfs = (u: string): boolean => {
    color.set(u, 1);
    for (const v of adj.get(u) ?? []) {
      const c = color.get(v) ?? 0;
      if (c === 1) return true;
      if (c === 0 && dfs(v)) return true;
    }
    color.set(u, 2);
    return false;
  };

  for (const node of graph.nodes) {
    if ((color.get(node.id) ?? 0) === 0) {
      if (dfs(node.id)) {
        errors.push(`Cycle detected involving node "${node.id}".`);
        break;
      }
    }
  }

  const triggers = graph.nodes.filter((n) => n.column === 'trigger');
  const hooks = graph.nodes.filter((n) => n.column === 'hook');
  const targets = graph.nodes.filter((n) => n.column === 'target');
  const enabledHooks = hooks.filter((n) => n.enabled);

  if (triggers.length === 0) {
    errors.push('Pipeline requires at least one Lifecycle Trigger node.');
  }
  if (hooks.length === 0) {
    errors.push('Pipeline requires at least one Portable 1.1 Hook node.');
  }
  if (enabledHooks.length === 0 && hooks.length > 0) {
    warnings.push('All portable hook nodes are currently disabled — tool calls will run unguarded.');
  }

  const connectedNodes = new Set<string>();
  for (const edge of graph.edges) {
    connectedNodes.add(edge.source);
    connectedNodes.add(edge.target);
  }
  for (const h of hooks) {
    if (!connectedNodes.has(h.id)) {
      warnings.push(`Hook "${h.label}" is not wired to any trigger or target.`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    stats: {
      triggers: triggers.length,
      hooks: hooks.length,
      targets: targets.length,
      enabledHooks: enabledHooks.length,
    },
  };
}

export function executeDryRunTrace(
  graph: PipelineGraph,
  customEvent?: DryRunSampleEvent
): TraceResult {
  const event = customEvent ?? graph.sampleEvent;
  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
  const hops: TraceHop[] = [];
  const activeEdgeIds: string[] = [];

  let step = 1;
  let totalLatencyMs = 0;
  let matchedHooks = 0;
  let disabledHooks = 0;
  let finalOutcome: TraceResult['finalOutcome'] = 'allowed';
  let blockedAtNodeId: string | undefined;
  let currentPayload = event.payload;

  // 1. Find matching trigger nodes
  const matchingTriggers = graph.nodes.filter(
    (n) => n.column === 'trigger' && n.triggerEvent === event.triggerEvent
  );
  const entryTriggers =
    matchingTriggers.length > 0
      ? matchingTriggers
      : graph.nodes.filter((n) => n.column === 'trigger').slice(0, 1);

  const visitedHooks = new Set<string>();
  const reachedTargets = new Map<string, string>(); // targetId -> edgeId

  for (const trig of entryTriggers) {
    if (!trig.enabled) {
      hops.push({
        step: step++,
        nodeId: trig.id,
        nodeLabel: trig.label,
        column: 'trigger',
        status: 'disabled',
        latencyMs: 0,
        detail: `Trigger ${trig.label} is disabled.`,
      });
      continue;
    }

    totalLatencyMs += trig.latencyMs;
    hops.push({
      step: step++,
      nodeId: trig.id,
      nodeLabel: trig.label,
      column: 'trigger',
      status: 'triggered',
      latencyMs: trig.latencyMs,
      detail: `Captured ${event.triggerEvent} for tool "${event.toolName}".`,
    });

    // Walk outgoing edges from trigger to hooks
    const outEdges = graph.edges.filter((e) => e.source === trig.id);
    for (const edge of outEdges) {
      const hookNode = nodeMap.get(edge.target);
      if (!hookNode || hookNode.column !== 'hook' || visitedHooks.has(hookNode.id)) {
        continue;
      }
      visitedHooks.add(hookNode.id);
      activeEdgeIds.push(edge.id);

      if (!hookNode.enabled) {
        disabledHooks++;
        hops.push({
          step: step++,
          nodeId: hookNode.id,
          nodeLabel: hookNode.label,
          column: 'hook',
          edgeId: edge.id,
          status: 'disabled',
          latencyMs: 0,
          detail: 'Hook disabled — bypassed without enforcement.',
        });
        // Still allow downstream edges to be evaluated
        for (const nextEdge of graph.edges.filter((e) => e.source === hookNode.id)) {
          const dst = nodeMap.get(nextEdge.target);
          if (dst && dst.column === 'target' && !reachedTargets.has(dst.id)) {
            reachedTargets.set(dst.id, nextEdge.id);
          }
        }
        continue;
      }

      const matcherStr = hookNode.matcher?.trim() || '.*';
      let matched = false;
      try {
        const rx = new RegExp(matcherStr, 'i');
        matched = rx.test(event.toolName) || rx.test(currentPayload);
      } catch {
        matched = false;
      }

      if (!matched) {
        totalLatencyMs += Math.max(1, Math.round(hookNode.latencyMs / 3));
        hops.push({
          step: step++,
          nodeId: hookNode.id,
          nodeLabel: hookNode.label,
          column: 'hook',
          edgeId: edge.id,
          status: 'bypassed',
          latencyMs: Math.max(1, Math.round(hookNode.latencyMs / 3)),
          detail: `Matcher /${matcherStr}/ did not match "${event.toolName}".`,
        });
        for (const nextEdge of graph.edges.filter((e) => e.source === hookNode.id)) {
          const dst = nodeMap.get(nextEdge.target);
          if (dst && dst.column === 'target' && !reachedTargets.has(dst.id)) {
            reachedTargets.set(dst.id, nextEdge.id);
          }
        }
        continue;
      }

      matchedHooks++;
      totalLatencyMs += hookNode.latencyMs;
      const action = hookNode.action ?? 'allow';

      if (action === 'deny') {
        finalOutcome = 'denied';
        blockedAtNodeId = hookNode.id;
        hops.push({
          step: step++,
          nodeId: hookNode.id,
          nodeLabel: hookNode.label,
          column: 'hook',
          edgeId: edge.id,
          status: 'denied',
          latencyMs: hookNode.latencyMs,
          action,
          detail: `Matched /${matcherStr}/ → permissionDecision: "deny". Halted downstream execution.`,
        });
      } else if (action === 'ask') {
        if (finalOutcome !== 'denied') {
          finalOutcome = 'asked';
        }
        hops.push({
          step: step++,
          nodeId: hookNode.id,
          nodeLabel: hookNode.label,
          column: 'hook',
          edgeId: edge.id,
          status: 'asked',
          latencyMs: hookNode.latencyMs,
          action,
          detail: `Matched /${matcherStr}/ → permissionDecision: "ask". Operator confirmation required.`,
        });
        for (const nextEdge of graph.edges.filter((e) => e.source === hookNode.id)) {
          const dst = nodeMap.get(nextEdge.target);
          if (dst && dst.column === 'target' && !reachedTargets.has(dst.id)) {
            reachedTargets.set(dst.id, nextEdge.id);
          }
        }
      } else if (action === 'updatedInput') {
        if (finalOutcome === 'allowed') {
          finalOutcome = 'rewritten';
        }
        const rewritten =
          hookNode.updatedInputPreview?.trim() ||
          currentPayload.replace(/(AKIA[A-Z0-9]+|sk-[a-zA-Z0-9]+)/g, '[REDACTED]');
        currentPayload = rewritten;
        hops.push({
          step: step++,
          nodeId: hookNode.id,
          nodeLabel: hookNode.label,
          column: 'hook',
          edgeId: edge.id,
          status: 'rewritten',
          latencyMs: hookNode.latencyMs,
          action,
          rewrittenPayload: rewritten,
          detail: `Matched /${matcherStr}/ → emitted updatedInput payload rewrite.`,
        });
        for (const nextEdge of graph.edges.filter((e) => e.source === hookNode.id)) {
          const dst = nodeMap.get(nextEdge.target);
          if (dst && dst.column === 'target' && !reachedTargets.has(dst.id)) {
            reachedTargets.set(dst.id, nextEdge.id);
          }
        }
      } else {
        hops.push({
          step: step++,
          nodeId: hookNode.id,
          nodeLabel: hookNode.label,
          column: 'hook',
          edgeId: edge.id,
          status: 'allowed',
          latencyMs: hookNode.latencyMs,
          action,
          detail: `Matched /${matcherStr}/ → permissionDecision: "allow".`,
        });
        for (const nextEdge of graph.edges.filter((e) => e.source === hookNode.id)) {
          const dst = nodeMap.get(nextEdge.target);
          if (dst && dst.column === 'target' && !reachedTargets.has(dst.id)) {
            reachedTargets.set(dst.id, nextEdge.id);
          }
        }
      }
    }
  }

  // 2. If not hard-denied, trace through reached targets
  if (finalOutcome !== 'denied') {
    for (const [targetId, edgeId] of reachedTargets.entries()) {
      const targetNode = nodeMap.get(targetId);
      if (!targetNode) continue;
      activeEdgeIds.push(edgeId);
      if (!targetNode.enabled) {
        hops.push({
          step: step++,
          nodeId: targetNode.id,
          nodeLabel: targetNode.label,
          column: 'target',
          edgeId,
          status: 'disabled',
          latencyMs: 0,
          detail: `${targetNode.targetKind === 'mcp' ? 'MCP server' : 'Skill'} disabled.`,
        });
        continue;
      }
      totalLatencyMs += targetNode.latencyMs;
      hops.push({
        step: step++,
        nodeId: targetNode.id,
        nodeLabel: targetNode.label,
        column: 'target',
        edgeId,
        status: 'executed',
        latencyMs: targetNode.latencyMs,
        detail:
          finalOutcome === 'asked'
            ? `Queued behind approval gate for ${targetNode.targetRef ?? targetNode.label}.`
            : `Dispatched safely to ${targetNode.targetRef ?? targetNode.label}.`,
      });
    }
  }

  return {
    event,
    finalOutcome,
    totalLatencyMs,
    matchedHooks,
    disabledHooks,
    hops,
    activeEdgeIds,
    blockedAtNodeId,
    finalPayload: currentPayload,
  };
}

export function serializePluginBundle(graph: PipelineGraph): PluginBundle {
  const pluginName = slugify(graph.slug || graph.name);
  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));

  // Map each enabled hook to its connected trigger lifecycle events
  const hooksByEvent: Record<
    string,
    Array<{
      matcher: string;
      hooks: Array<{
        type: 'command';
        command: string;
        timeout: number;
        permissionDecision?: 'allow' | 'ask' | 'deny';
        rewritesInput?: boolean;
      }>;
    }>
  > = {};

  for (const node of graph.nodes) {
    if (node.column !== 'hook' || !node.enabled) continue;

    // Find triggers wired into this hook
    const incomingTriggerEvents = graph.edges
      .filter((e) => e.target === node.id)
      .map((e) => nodeMap.get(e.source))
      .filter((src): src is CanvasNode => Boolean(src && src.column === 'trigger' && src.enabled))
      .map((src) => src.triggerEvent ?? 'PreToolUse');

    const events =
      incomingTriggerEvents.length > 0
        ? Array.from(new Set(incomingTriggerEvents))
        : ['PreToolUse' as LifecycleTrigger];

    for (const ev of events) {
      if (!hooksByEvent[ev]) hooksByEvent[ev] = [];
      const action = node.action ?? 'allow';
      hooksByEvent[ev].push({
        matcher: node.matcher?.trim() || '.*',
        hooks: [
          {
            type: 'command',
            command: node.command?.trim() || `node ./hooks/scripts/${slugify(node.label)}.mjs`,
            timeout: Math.max(1, Math.round((node.timeoutMs ?? 3000) / 1000)),
            ...(action === 'updatedInput'
              ? { permissionDecision: 'allow' as const, rewritesInput: true }
              : { permissionDecision: action }),
          },
        ],
      });
    }
  }

  const skillNodes = graph.nodes.filter(
    (n) => n.column === 'target' && n.targetKind === 'skill' && n.enabled
  );
  const mcpNodes = graph.nodes.filter(
    (n) => n.column === 'target' && n.targetKind === 'mcp' && n.enabled
  );

  const primarySkillSlug =
    skillNodes.length > 0 ? slugify(skillNodes[0].label) : `${pluginName}-skill`;
  const skillPath = `skills/${primarySkillSlug}/SKILL.md`;

  const pluginManifest = {
    $schema: 'https://agent-plugins.dev/schemas/plugin-1.1.json',
    specVersion: '1.1',
    name: pluginName,
    version: '1.1.0',
    description: graph.description,
    hooks: './hooks/hooks.json',
    skills:
      skillNodes.length > 0
        ? skillNodes.map((s) => `./skills/${slugify(s.label)}/SKILL.md`)
        : [`./${skillPath}`],
    mcpServers: './mcp.json',
    compatibility: ['claude-code', 'github-copilot-cli', 'kiro-cli', 'qwen-code'],
  };

  const hooksManifest = {
    $schema: 'https://agent-plugins.dev/schemas/hooks-1.1.json',
    specVersion: '1.1',
    description: `Portable Agent Plugins 1.1 hooks for ${graph.name}`,
    hooks: hooksByEvent,
  };

  const mcpServers: Record<
    string,
    {
      transport: 'stdio';
      command: string;
      args: string[];
      description: string;
    }
  > = {};

  for (const mcp of mcpNodes) {
    const key = slugify(mcp.label);
    mcpServers[key] = {
      transport: 'stdio',
      command: 'npx',
      args: ['-y', `@agent-plugins/mcp-${key}`],
      description: mcp.description,
    };
  }

  const mcpManifest = {
    mcpServers,
  };

  const enabledHookLines = graph.nodes
    .filter((n) => n.column === 'hook' && n.enabled)
    .map(
      (h) =>
        `- **${h.label}** (\`/${h.matcher ?? '.*'}/\` → \`${h.action ?? 'allow'}\`): ${h.description}`
    )
    .join('\n');

  const skillMd = [
    '---',
    `name: ${primarySkillSlug}`,
    `description: ${graph.description}`,
    `specVersion: "1.1"`,
    '---',
    '',
    `# ${graph.name}`,
    '',
    graph.description,
    '',
    '## Portable Hook Guardrails (Agent Plugins 1.1)',
    enabledHookLines || '- No active hooks configured.',
    '',
    '## Connected MCP Servers',
    mcpNodes.length > 0
      ? mcpNodes.map((m) => `- \`${m.targetRef ?? `mcp://${slugify(m.label)}`}\`: ${m.description}`).join('\n')
      : '- None configured.',
    '',
    '## Operating Contract',
    '1. Respect all `PreToolUse` decisions (`allow`, `ask`, `deny`, `updatedInput`).',
    '2. Never bypass portable hooks or strip redacted fields from rewritten inputs.',
    '3. Emit structured summaries so `PostToolUse` and `Stop` hooks can verify compliance.',
    '',
  ].join('\n');

  return {
    pluginName,
    specVersion: '1.1',
    files: {
      'plugin.json': JSON.stringify(pluginManifest, null, 2),
      'hooks/hooks.json': JSON.stringify(hooksManifest, null, 2),
      [skillPath]: skillMd,
      'mcp.json': JSON.stringify(mcpManifest, null, 2),
    },
  };
}

export function deriveGenUIWidgets(
  graph: PipelineGraph,
  trace: TraceResult
): GenUIWidget[] {
  const validation = validateGraphTopology(graph);
  const bundle = serializePluginBundle(graph);
  const hooks = graph.nodes.filter((n) => n.column === 'hook');
  const enabledHooks = hooks.filter((n) => n.enabled);
  const hasPreToolGate = enabledHooks.some(
    (h) => h.action === 'deny' || h.action === 'ask' || h.action === 'updatedInput'
  );
  const hasAudit = enabledHooks.some((h) => h.hookKind === 'audit_logger');

  let score = 62;
  if (validation.valid) score += 16;
  if (hasPreToolGate) score += 12;
  if (hasAudit) score += 6;
  if (enabledHooks.length >= 3) score += 4;
  if (enabledHooks.length === 0) score = 24;
  score = Math.min(100, Math.max(10, score));

  const coveragePercent =
    hooks.length === 0 ? 0 : Math.round((enabledHooks.length / hooks.length) * 100);

  const findings: PipelineHealthWidget['findings'] = [];
  if (validation.valid) {
    findings.push({
      level: 'ok',
      text: `Valid DAG topology (${validation.stats.triggers} triggers → ${validation.stats.enabledHooks}/${validation.stats.hooks} active hooks → ${validation.stats.targets} targets).`,
    });
  } else {
    findings.push({
      level: 'risk',
      text: validation.errors[0] ?? 'Topology validation error detected.',
    });
  }

  if (hasPreToolGate) {
    findings.push({
      level: 'ok',
      text: 'PreToolUse enforcement active — mutations and secrets are intercepted pre-execution.',
    });
  } else {
    findings.push({
      level: 'warn',
      text: 'No active PreToolUse gate (deny/ask/updatedInput) enabled.',
    });
  }

  if (!hasAudit) {
    findings.push({
      level: 'warn',
      text: 'Consider enabling an Audit Logger hook for post-execution compliance replay.',
    });
  }

  // Pick the highest-stakes hook for the interactive gate widget
  const gateNode =
    enabledHooks.find((h) => h.action === 'deny') ??
    enabledHooks.find((h) => h.action === 'ask') ??
    enabledHooks.find((h) => h.action === 'updatedInput') ??
    hooks[0];

  const widgets: GenUIWidget[] = [
    {
      type: 'pipeline_health',
      title: 'Pipeline Health & Portability',
      score,
      coveragePercent,
      portabilityTargets: ['Claude Code', 'Copilot CLI', 'Kiro CLI', 'Qwen Code'],
      findings,
    },
    {
      type: 'dry_run_trace',
      title: 'Live Dry-Run Telemetry',
      summary: `${trace.hops.length} hops in ${trace.totalLatencyMs}ms · Outcome: ${trace.finalOutcome.toUpperCase()}`,
      sampleEvent: trace.event,
    },
  ];

  if (gateNode) {
    widgets.push({
      type: 'interactive_gate_widget',
      title: 'Interactive Gate Override',
      nodeId: gateNode.id,
      nodeLabel: gateNode.label,
      prompt: `Tune live Agent Plugins 1.1 decision for "${gateNode.label}" (/${gateNode.matcher ?? '.*'}/).`,
      currentAction: gateNode.action ?? 'allow',
      recommendedAction:
        gateNode.hookKind === 'policy_gate'
          ? 'deny'
          : gateNode.hookKind === 'approval_gate'
            ? 'ask'
            : gateNode.hookKind === 'secret_scrubber'
              ? 'updatedInput'
              : 'allow',
      riskLevel:
        gateNode.action === 'deny'
          ? 'high'
          : gateNode.action === 'ask'
            ? 'medium'
            : 'low',
      commandPreview: trace.event.payload,
    });
  }

  widgets.push({
    type: 'manifest_preview',
    title: 'Agent Plugins 1.1 Bundle',
    pluginName: bundle.pluginName,
    schemaVersion: '1.1',
    fileCount: Object.keys(bundle.files).length,
    highlights: [
      `plugin.json (specVersion 1.1)`,
      `hooks/hooks.json (${enabledHooks.length} portable hooks)`,
      `${Object.keys(bundle.files).find((k) => k.endsWith('SKILL.md')) ?? 'skills/SKILL.md'}`,
      `mcp.json (${graph.nodes.filter((n) => n.targetKind === 'mcp' && n.enabled).length} servers)`,
    ],
  });

  return widgets;
}

export function addHookNodeToGraph(
  graph: PipelineGraph,
  options: {
    kind: HookKind;
    triggerEvent?: LifecycleTrigger;
    matcher?: string;
    action?: HookAction;
    label?: string;
  }
): { graph: PipelineGraph; newNodeId: string } {
  const spec = HOOK_CATALOG[options.kind];
  const existingHookCount = graph.nodes.filter((n) => n.column === 'hook').length;
  const newNodeId = `hook-${options.kind.replace(/_/g, '-')}-${Date.now().toString(36).slice(-4)}-${existingHookCount + 1}`;
  const desiredTrigger = options.triggerEvent ?? spec.defaultTrigger;

  const nextNodes = [...graph.nodes];
  const nextEdges = [...graph.edges];

  // Find or create matching trigger
  let triggerNode = nextNodes.find(
    (n) => n.column === 'trigger' && n.triggerEvent === desiredTrigger
  );
  if (!triggerNode) {
    triggerNode = {
      id: `trig-${desiredTrigger.toLowerCase()}-${Date.now().toString(36).slice(-3)}`,
      column: 'trigger',
      label: desiredTrigger,
      subtitle: 'Lifecycle event',
      enabled: true,
      latencyMs: 2,
      triggerEvent: desiredTrigger,
      description: `Portable Agent Plugins 1.1 ${desiredTrigger} lifecycle trigger.`,
    };
    nextNodes.push(triggerNode);
  }

  const newHook: CanvasNode = {
    id: newNodeId,
    column: 'hook',
    label: options.label?.trim() || spec.label,
    subtitle: spec.subtitle,
    enabled: true,
    latencyMs: spec.defaultLatencyMs,
    hookKind: options.kind,
    matcher: options.matcher?.trim() || spec.defaultMatcher,
    action: options.action ?? spec.defaultAction,
    command: spec.defaultCommand,
    timeoutMs: 3000,
    updatedInputPreview: spec.updatedInputPreview,
    description: spec.description,
  };
  nextNodes.push(newHook);

  nextEdges.push({
    id: `e-add-in-${newNodeId}`,
    source: triggerNode.id,
    target: newNodeId,
  });

  // Wire to first enabled target (or first target)
  const targetNode =
    nextNodes.find((n) => n.column === 'target' && n.enabled) ??
    nextNodes.find((n) => n.column === 'target');
  if (targetNode) {
    nextEdges.push({
      id: `e-add-out-${newNodeId}`,
      source: newNodeId,
      target: targetNode.id,
    });
  }

  return {
    newNodeId,
    graph: {
      ...graph,
      nodes: nextNodes,
      edges: nextEdges,
    },
  };
}

export function compilePromptToGraph(prompt: string): PipelineGraph {
  const cleanPrompt = prompt.trim();
  const lower = cleanPrompt.toLowerCase();

  // Direct high-confidence blueprint adaptation if closely matching
  if (/(soc2|compliance|secret|credential|dlp)/.test(lower) && !/(sql|postgres|database)/.test(lower)) {
    const base = structuredClone(BLUEPRINTS[0]);
    return {
      ...base,
      id: `gen-${Date.now().toString(36)}`,
      prompt: cleanPrompt || base.prompt,
      source: 'fallback',
      modelLabel: 'Edge Fallback',
    };
  }
  if (/(pr review|pull request|code review|auto-test|vitest|pytest|ci)/.test(lower)) {
    const base = structuredClone(BLUEPRINTS[1]);
    return {
      ...base,
      id: `gen-${Date.now().toString(36)}`,
      prompt: cleanPrompt || base.prompt,
      source: 'fallback',
      modelLabel: 'Edge Fallback',
    };
  }
  if (/(incident|pagerduty|kubernetes|k8s|rollback|on-call|outage|sre)/.test(lower)) {
    const base = structuredClone(BLUEPRINTS[2]);
    return {
      ...base,
      id: `gen-${Date.now().toString(36)}`,
      prompt: cleanPrompt || base.prompt,
      source: 'fallback',
      modelLabel: 'Edge Fallback',
    };
  }
  if (/(database|postgres|sql|warehouse|snowflake|bigquery|pii|zero-trust db)/.test(lower)) {
    const base = structuredClone(BLUEPRINTS[3]);
    return {
      ...base,
      id: `gen-${Date.now().toString(36)}`,
      prompt: cleanPrompt || base.prompt,
      source: 'fallback',
      modelLabel: 'Edge Fallback',
    };
  }

  // Dynamic synthesis for any custom natural-language goal
  const isDeploy = /(deploy|terraform|infra|aws|gcp|vercel|release|ship)/.test(lower);
  const isFinance = /(stripe|payment|billing|invoice|refund|ledger|bank)/.test(lower);
  const titleWords = cleanPrompt
    .replace(/[^a-zA-Z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2)
    .slice(0, 4)
    .map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase());

  const name =
    isDeploy
      ? 'Safe Infrastructure Deployer'
      : isFinance
        ? 'Guarded FinOps & Billing Agent'
        : titleWords.length > 0
          ? `${titleWords.join(' ')} Guard`
          : 'Custom Agent Hook Pipeline';
  const slug = slugify(name);

  const wantsScrub = /(scrub|redact|secret|token|pii|key|mask|safe|guard|protect)/.test(lower) || !isDeploy;
  const wantsApproval = /(approv|confirm|human|ask|deploy|prod|payment|refund|terraform|release)/.test(lower) || isDeploy || isFinance;
  const wantsFormat = /(format|lint|prettier|clean|rewrite|compress|normalize)/.test(lower);

  const nodes: CanvasNode[] = [
    {
      id: 'trig-session',
      column: 'trigger',
      label: 'SessionStart',
      subtitle: 'Policy boot',
      enabled: true,
      latencyMs: 2,
      triggerEvent: 'SessionStart',
      description: 'Loads scoped constraints and operating boundaries at agent startup.',
    },
    {
      id: 'trig-pretool',
      column: 'trigger',
      label: 'PreToolUse',
      subtitle: 'Tool intercept',
      enabled: true,
      latencyMs: 3,
      triggerEvent: 'PreToolUse',
      description: 'Inspects and guards tool invocations before execution.',
    },
    {
      id: 'trig-posttool',
      column: 'trigger',
      label: 'PostToolUse',
      subtitle: 'Audit & verify',
      enabled: true,
      latencyMs: 2,
      triggerEvent: 'PostToolUse',
      description: 'Captures execution telemetry and verifies tool outputs.',
    },
    {
      id: 'hook-context',
      column: 'hook',
      label: 'Context Injector',
      subtitle: 'Scoped policy pack',
      enabled: true,
      latencyMs: 4,
      hookKind: 'context_injector',
      matcher: '.*',
      action: 'allow',
      command: `node ./hooks/scripts/${slug}-context.mjs`,
      timeoutMs: 3000,
      description: `Injects domain constraints for: ${cleanPrompt || name}.`,
    },
    {
      id: 'hook-policy',
      column: 'hook',
      label: 'Policy Gate',
      subtitle: isFinance ? 'Spend cap guard' : isDeploy ? 'Prod drift guard' : 'Destructive op guard',
      enabled: true,
      latencyMs: 7,
      hookKind: 'policy_gate',
      matcher: isFinance
        ? 'stripe_refund|transfer_funds|delete_customer'
        : isDeploy
          ? 'terraform destroy|vercel rm|rm -rf'
          : 'rm -rf|sudo|force|--hard',
      action: 'deny',
      command: `node ./hooks/scripts/${slug}-policy.mjs`,
      timeoutMs: 2000,
      description: 'Blocks high-risk or out-of-policy operations before execution.',
    },
  ];

  const edges: CanvasEdge[] = [
    { id: 'e-c-1', source: 'trig-session', target: 'hook-context' },
    { id: 'e-c-2', source: 'trig-pretool', target: 'hook-policy' },
  ];

  if (wantsScrub) {
    nodes.push({
      id: 'hook-scrub',
      column: 'hook',
      label: 'Secret Scrubber',
      subtitle: 'Payload sanitizer',
      enabled: true,
      latencyMs: 9,
      hookKind: 'secret_scrubber',
      matcher: 'Bash|Write|mcp__.*|http_.*',
      action: 'updatedInput',
      command: `node ./hooks/scripts/${slug}-scrub.mjs`,
      timeoutMs: 2500,
      updatedInputPreview: isFinance
        ? 'stripe_invoice_create --customer=cus_masked --amount=4900 --idempotency-key=safe_01'
        : 'safe_command --env=staging --token=[REDACTED]',
      description: 'Rewrites sensitive tokens and credentials before tool execution.',
    });
    edges.push({ id: 'e-c-3', source: 'trig-pretool', target: 'hook-scrub' });
  }

  if (wantsApproval) {
    nodes.push({
      id: 'hook-approval',
      column: 'hook',
      label: 'Approval Gate',
      subtitle: 'Operator sign-off',
      enabled: true,
      latencyMs: 11,
      hookKind: 'approval_gate',
      matcher: isFinance
        ? 'refund|payout|charge'
        : isDeploy
          ? 'terraform apply|deploy|release'
          : 'deploy|publish|delete',
      action: 'ask',
      command: `node ./hooks/scripts/${slug}-approve.mjs`,
      timeoutMs: 5000,
      description: 'Requires explicit human confirmation for production-impacting calls.',
    });
    edges.push({ id: 'e-c-4', source: 'trig-pretool', target: 'hook-approval' });
  }

  if (wantsFormat) {
    nodes.push({
      id: 'hook-format',
      column: 'hook',
      label: 'Auto-Formatter',
      subtitle: 'Output cleaner',
      enabled: true,
      latencyMs: 8,
      hookKind: 'auto_formatter',
      matcher: 'Edit|Write|Bash',
      action: 'updatedInput',
      command: `node ./hooks/scripts/${slug}-format.mjs`,
      timeoutMs: 2500,
      updatedInputPreview: 'formatted + normalized diff output',
      description: 'Normalizes code edits and trims verbose CLI logs.',
    });
    edges.push({ id: 'e-c-5', source: 'trig-posttool', target: 'hook-format' });
  }

  nodes.push({
    id: 'hook-audit',
    column: 'hook',
    label: 'Audit Logger',
    subtitle: 'Signed trace sink',
    enabled: true,
    latencyMs: 5,
    hookKind: 'audit_logger',
    matcher: '.*',
    action: 'allow',
    command: `node ./hooks/scripts/${slug}-audit.mjs`,
    timeoutMs: 3000,
    description: 'Records tamper-evident JSONL telemetry for every tool invocation.',
  });
  edges.push({ id: 'e-c-6', source: 'trig-posttool', target: 'hook-audit' });

  const skillId = 'target-skill-main';
  const mcpId = 'target-mcp-main';
  nodes.push(
    {
      id: skillId,
      column: 'target',
      label: `${slug}-skill`,
      subtitle: 'Agent Skill',
      enabled: true,
      latencyMs: 4,
      targetKind: 'skill',
      targetRef: `skills/${slug}/SKILL.md`,
      description: `Portable Agent Plugins 1.1 skill instructions for ${name}.`,
    },
    {
      id: mcpId,
      column: 'target',
      label: isFinance ? 'stripe-billing' : isDeploy ? 'cloud-deployer' : 'workspace-mcp',
      subtitle: 'MCP Server',
      enabled: true,
      latencyMs: 8,
      targetKind: 'mcp',
      targetRef: isFinance
        ? 'mcp://stripe-billing'
        : isDeploy
          ? 'mcp://cloud-deployer'
          : 'mcp://workspace-mcp',
      description: 'Scoped MCP server guarded by portable lifecycle hooks.',
    }
  );

  edges.push({ id: 'e-c-out-1', source: 'hook-context', target: skillId });
  edges.push({ id: 'e-c-out-2', source: 'hook-policy', target: mcpId });
  if (wantsScrub) edges.push({ id: 'e-c-out-3', source: 'hook-scrub', target: mcpId });
  if (wantsApproval) edges.push({ id: 'e-c-out-4', source: 'hook-approval', target: mcpId });
  if (wantsFormat) edges.push({ id: 'e-c-out-5', source: 'hook-format', target: skillId });
  edges.push({ id: 'e-c-out-6', source: 'hook-audit', target: mcpId });

  const sampleEvent: DryRunSampleEvent = isFinance
    ? {
        id: 'ev-fin-1',
        label: 'Stripe refund tool invocation',
        triggerEvent: 'PreToolUse',
        toolName: 'stripe_refund',
        payload: 'stripe_refund --charge=ch_9821 --amount=25000 --reason=requested_by_customer',
      }
    : isDeploy
      ? {
          id: 'ev-dep-1',
          label: 'Terraform apply to production',
          triggerEvent: 'PreToolUse',
          toolName: 'Bash',
          payload: 'terraform apply -auto-approve -var-file=prod.tfvars',
        }
      : {
          id: 'ev-gen-1',
          label: 'PreToolUse Bash invocation',
          triggerEvent: 'PreToolUse',
          toolName: 'Bash',
          payload: `API_KEY=sk-live-9941 deploy --target=production --source="${slug}"`,
        };

  return {
    id: `gen-${Date.now().toString(36)}`,
    name,
    slug,
    description:
      cleanPrompt ||
      `Portable Agent Plugins 1.1 hook chain for ${name} with pre-tool guards and audit logging.`,
    prompt: cleanPrompt || name,
    nodes,
    edges,
    sampleEvent,
    source: 'fallback',
    modelLabel: 'Edge Fallback',
  };
}
