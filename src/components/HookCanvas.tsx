import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  KeyRound,
  FileCode2,
  Wand2,
  UserCheck,
  ScrollText,
  Zap,
  Server,
  BookOpen,
  ChevronDown,
  ArrowRight,
} from 'lucide-react';
import { Button } from './ui/button.tsx';
import { Badge } from './ui/badge.tsx';
import { Switch } from './ui/switch.tsx';
import {
  type CanvasNode,
  type HookAction,
  type HookKind,
  type PipelineGraph,
  type TraceHop,
  type TraceResult,
} from '../lib/canvas-engine.ts';

interface HookCanvasProps {
  graph: PipelineGraph;
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
  onToggleNode: (nodeId: string, enabled: boolean) => void;
  trace: TraceResult;
  isTracing: boolean;
  activeHopIndex: number;
  traceRunKey: number;
  onRunTrace: () => void;
  editMode: boolean;
  onToggleEditMode: () => void;
}

interface EdgePath {
  id: string;
  source: string;
  target: string;
  d: string;
  midX: number;
  midY: number;
}

const HOOK_ICONS: Record<HookKind, typeof ShieldAlert> = {
  policy_gate: ShieldAlert,
  secret_scrubber: KeyRound,
  context_injector: FileCode2,
  auto_formatter: Wand2,
  approval_gate: UserCheck,
  audit_logger: ScrollText,
};

function actionBadgeVariant(action?: HookAction) {
  switch (action) {
    case 'deny':
      return 'rose' as const;
    case 'ask':
      return 'amber' as const;
    case 'updatedInput':
      return 'blue' as const;
    default:
      return 'emerald' as const;
  }
}

function hopColor(status?: TraceHop['status']): string {
  switch (status) {
    case 'denied':
      return '#e11d48';
    case 'asked':
      return '#d97706';
    case 'rewritten':
      return '#2563eb';
    case 'disabled':
    case 'bypassed':
      return '#a1a1aa';
    default:
      return '#10b981';
  }
}

function hopPillClasses(status: TraceHop['status']): string {
  switch (status) {
    case 'denied':
      return 'bg-rose-50 text-rose-700 border-rose-200/90 shadow-[0_0_10px_rgba(225,29,72,0.16)]';
    case 'asked':
      return 'bg-amber-50 text-amber-700 border-amber-200/90 shadow-[0_0_10px_rgba(217,119,6,0.16)]';
    case 'rewritten':
      return 'bg-blue-50 text-blue-700 border-blue-200/90 shadow-[0_0_10px_rgba(37,99,235,0.16)]';
    case 'disabled':
    case 'bypassed':
      return 'bg-zinc-100 text-zinc-500 border-zinc-200';
    default:
      return 'bg-emerald-50 text-emerald-700 border-emerald-200/90 shadow-[0_0_10px_rgba(16,185,129,0.16)]';
  }
}

function hopOutcomeTextClass(status: TraceHop['status']): string {
  switch (status) {
    case 'denied':
      return 'text-rose-600';
    case 'asked':
      return 'text-amber-600';
    case 'rewritten':
      return 'text-blue-600';
    case 'disabled':
    case 'bypassed':
      return 'text-zinc-400';
    default:
      return 'text-emerald-600';
  }
}

function compactPayload(payload: string, maxLen = 36): string {
  const cleaned = payload.trim().replace(/\s+/g, ' ');
  if (cleaned.length <= maxLen) return cleaned;
  // Preserve start and tail context when possible for readability
  const head = cleaned.slice(0, 22).trimEnd();
  const tail = cleaned.slice(-11).trimStart();
  return `${head}…${tail}`;
}

function displayHopVerb(hop: TraceHop, node?: CanvasNode): string {
  if (hop.status === 'rewritten' && node?.hookKind === 'secret_scrubber') {
    return 'REDACTED';
  }
  return hop.status.toUpperCase();
}

export function HookCanvas({
  graph,
  selectedNodeId,
  onSelectNode,
  onToggleNode,
  trace,
  isTracing,
  activeHopIndex,
  traceRunKey,
  onRunTrace,
  editMode,
  onToggleEditMode,
}: HookCanvasProps) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const nodeRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [edgePaths, setEdgePaths] = useState<EdgePath[]>([]);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);

  const nodeById = useMemo(() => {
    const map = new Map<string, CanvasNode>();
    for (const n of graph.nodes) map.set(n.id, n);
    return map;
  }, [graph.nodes]);

  const triggers = useMemo(
    () => graph.nodes.filter((n) => n.column === 'trigger'),
    [graph.nodes]
  );
  const hooks = useMemo(
    () => graph.nodes.filter((n) => n.column === 'hook'),
    [graph.nodes]
  );
  const targets = useMemo(
    () => graph.nodes.filter((n) => n.column === 'target'),
    [graph.nodes]
  );

  // Map nodeId and edgeId to their trace hop (filtered by activeHopIndex during animation)
  const visibleHops = useMemo(() => {
    if (activeHopIndex < 0) return [];
    return trace.hops.slice(0, activeHopIndex + 1);
  }, [trace.hops, activeHopIndex]);

  const hopByNodeId = useMemo(() => {
    const map = new Map<string, TraceHop>();
    for (const h of visibleHops) {
      map.set(h.nodeId, h);
    }
    return map;
  }, [visibleHops]);

  const hopByEdgeId = useMemo(() => {
    const map = new Map<string, TraceHop>();
    for (const h of visibleHops) {
      if (h.edgeId) map.set(h.edgeId, h);
    }
    return map;
  }, [visibleHops]);

  const measureEdges = () => {
    const container = canvasRef.current;
    if (!container) return;
    const containerRect = container.getBoundingClientRect();
    const computed: EdgePath[] = [];

    for (const edge of graph.edges) {
      const srcEl = nodeRefs.current[edge.source];
      const dstEl = nodeRefs.current[edge.target];
      if (!srcEl || !dstEl) continue;

      const srcRect = srcEl.getBoundingClientRect();
      const dstRect = dstEl.getBoundingClientRect();

      const x1 = srcRect.right - containerRect.left;
      const y1 = srcRect.top + srcRect.height / 2 - containerRect.top;
      const x2 = dstRect.left - containerRect.left;
      const y2 = dstRect.top + dstRect.height / 2 - containerRect.top;

      const dx = Math.max(40, Math.abs(x2 - x1) * 0.48);
      const d = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;

      computed.push({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        d,
        midX: (x1 + x2) / 2,
        midY: (y1 + y2) / 2,
      });
    }

    setEdgePaths(computed);
  };

  useLayoutEffect(() => {
    measureEdges();
    const raf = requestAnimationFrame(measureEdges);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graph.nodes, graph.edges, editMode, visibleHops.length]);

  useEffect(() => {
    const container = canvasRef.current;
    if (!container) return;
    const observer = new ResizeObserver(() => measureEdges());
    observer.observe(container);
    window.addEventListener('resize', measureEdges);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measureEdges);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graph.edges, editMode]);

  const focusId = hoveredNodeId ?? (editMode ? selectedNodeId : null);

  // Build concise 1-line Outcome Strip steps
  const outcomeSteps = useMemo(() => {
    const hookHops = trace.hops.filter(
      (h) => h.column === 'hook' && h.status !== 'disabled' && h.status !== 'bypassed'
    );
    if (hookHops.length > 0) return hookHops;
    return trace.hops.filter((h) => h.column === 'target').slice(0, 1);
  }, [trace.hops]);

  const outcomeDotColor =
    trace.finalOutcome === 'denied'
      ? 'bg-rose-500'
      : trace.finalOutcome === 'asked'
        ? 'bg-amber-500'
        : trace.finalOutcome === 'rewritten'
          ? 'bg-blue-500'
          : 'bg-emerald-500';

  const renderNodeCard = (node: CanvasNode) => {
    const isSelected = editMode && selectedNodeId === node.id;
    const hop = hopByNodeId.get(node.id);
    const isCurrentPulse =
      isTracing &&
      activeHopIndex >= 0 &&
      trace.hops[activeHopIndex]?.nodeId === node.id;

    let Icon = Zap;
    if (node.column === 'hook' && node.hookKind) {
      Icon = HOOK_ICONS[node.hookKind] ?? ShieldCheck;
    } else if (node.column === 'target') {
      Icon = node.targetKind === 'mcp' ? Server : BookOpen;
    }

    const ringStyle = hop
      ? hop.status === 'denied'
        ? 'border-rose-300 ring-2 ring-rose-500/15'
        : hop.status === 'asked'
          ? 'border-amber-300 ring-2 ring-amber-500/15'
          : hop.status === 'rewritten'
            ? 'border-blue-300 ring-2 ring-blue-500/15'
            : hop.status === 'disabled' || hop.status === 'bypassed'
              ? 'border-zinc-200'
              : 'border-emerald-300 ring-2 ring-emerald-500/15'
      : isSelected
        ? 'border-zinc-900 ring-2 ring-zinc-900/10'
        : 'border-zinc-200/90 hover:border-zinc-300';

    return (
      <div
        key={node.id}
        ref={(el) => {
          nodeRefs.current[node.id] = el;
        }}
        onClick={() => onSelectNode(node.id)}
        onMouseEnter={() => setHoveredNodeId(node.id)}
        onMouseLeave={() => setHoveredNodeId(null)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelectNode(node.id);
          }
        }}
        className={`group relative rounded-xl border bg-white px-3.5 py-3 transition-all duration-200 cursor-pointer select-none shadow-[0_1px_2px_rgba(9,9,11,0.03)] ${ringStyle} ${
          !node.enabled ? 'opacity-50 bg-zinc-50/80' : ''
        } ${isCurrentPulse ? 'scale-[1.02]' : ''}`}
      >
        {/* Floating Glowing Trace Pill in Minimalist Layer 1 (zero layout shift!) */}
        {!editMode && hop && (
          <span
            className={`pointer-events-none absolute -top-2.5 right-3 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider transition-all ${hopPillClasses(
              hop.status
            )}`}
          >
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: hopColor(hop.status) }}
            />
            {displayHopVerb(hop, node)}
          </span>
        )}

        {/* Left & Right Connection Ports */}
        {node.column !== 'trigger' && (
          <span
            className={`absolute -left-[5px] top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full border-2 border-white transition-colors ${
              hop ? 'bg-zinc-900' : 'bg-zinc-300 group-hover:bg-zinc-500'
            }`}
          />
        )}
        {node.column !== 'target' && (
          <span
            className={`absolute -right-[5px] top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full border-2 border-white transition-colors ${
              hop ? 'bg-zinc-900' : 'bg-zinc-300 group-hover:bg-zinc-500'
            }`}
          />
        )}

        {/* Primary Minimalist Row: Clean Icon + Node Title (+ Switch ONLY in Edit Mode) */}
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                node.column === 'hook'
                  ? 'border-zinc-900 bg-zinc-900 text-white'
                  : 'border-zinc-200/90 bg-zinc-50 text-zinc-700'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
            </div>
            <span className="text-[12.5px] font-medium tracking-tight text-zinc-950 truncate">
              {node.label}
            </span>
          </div>

          {editMode && (
            <Switch
              checked={node.enabled}
              onCheckedChange={(checked) => onToggleNode(node.id, checked)}
              aria-label={`Toggle ${node.label}`}
            />
          )}
        </div>

        {/* Edit Mode Details (hidden on calm Layer 1 landing!) */}
        {editMode && node.column === 'hook' && (
          <div className="mt-2.5 flex items-center justify-between gap-1.5 border-t border-zinc-100 pt-2">
            <code
              className="max-w-[125px] truncate rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600"
              title={`Matcher regex: /${node.matcher ?? '.*'}/`}
            >
              /{node.matcher || '.*'}/
            </code>
            <Badge
              variant={actionBadgeVariant(node.action)}
              className="font-mono text-[9.5px] px-1.5 py-0"
            >
              {node.action ?? 'allow'}
            </Badge>
          </div>
        )}

        {editMode && hop && (
          <div className="mt-2 flex items-center justify-between">
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[9.5px] font-semibold uppercase tracking-wider ${hopPillClasses(
                hop.status
              )}`}
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: hopColor(hop.status) }}
              />
              {hop.status}
            </span>
            <span className="font-mono text-[10px] text-zinc-400">
              {hop.latencyMs}ms
            </span>
          </div>
        )}
      </div>
    );
  };

  return (
    <section className="rounded-2xl border border-zinc-200 bg-white shadow-sm overflow-hidden">
      {/* Clean Stage Header: Blueprint Title Left + ONE Bold Primary CTA Right */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 bg-white px-5 sm:px-6 py-4">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold tracking-tight text-zinc-950 truncate">
            {graph.name}
          </h2>
          {editMode && (
            <p className="mt-0.5 text-xs text-zinc-500 truncate max-w-xl">
              {graph.description}
            </p>
          )}
        </div>

        <Button
          type="button"
          size="lg"
          variant="default"
          onClick={onRunTrace}
          className="h-9 rounded-xl bg-zinc-950 px-4 text-xs font-medium text-white shadow-xs hover:bg-zinc-800 shrink-0"
        >
          {isTracing ? (
            <>
              <RotateCcw className="h-3.5 w-3.5 animate-spin" />
              <span>Simulating…</span>
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>Simulate Agent Call</span>
            </>
          )}
        </Button>
      </div>

      {/* Breathing 3-Column Visual Pipeline Stage */}
      <div className="canvas-dot-grid overflow-x-auto px-5 sm:px-8 py-7 sm:py-9">
        <div ref={canvasRef} className="relative mx-auto min-w-[680px] max-w-[920px]">
          {/* Dynamic SVG Bezier Connection Layer */}
          <svg
            className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
            aria-hidden="true"
          >
            <defs>
              <filter id="pulse-glow" x="-60%" y="-60%" width="220%" height="220%">
                <feGaussianBlur stdDeviation="2.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {edgePaths.map((edge) => {
              const hop = hopByEdgeId.get(edge.id);
              const isHighlighted =
                focusId !== null &&
                (edge.source === focusId || edge.target === focusId);
              const activeStroke = hop
                ? hopColor(hop.status)
                : isHighlighted
                  ? '#18181b'
                  : '#e4e4e7';

              return (
                <g key={edge.id}>
                  {/* Base crisp bezier wire */}
                  <path
                    d={edge.d}
                    fill="none"
                    stroke={hop ? `${activeStroke}45` : activeStroke}
                    strokeWidth={hop || isHighlighted ? 2 : 1.5}
                    className="transition-colors duration-200"
                  />

                  {/* Animated flow dash + glowing traveling signal pulse */}
                  {hop && (
                    <>
                      <path
                        d={edge.d}
                        fill="none"
                        stroke={activeStroke}
                        strokeWidth={2}
                        strokeLinecap="round"
                        className="animate-edge-flow"
                      />
                      <circle
                        key={`${edge.id}-${traceRunKey}`}
                        r="4"
                        fill={activeStroke}
                        filter="url(#pulse-glow)"
                      >
                        <animateMotion
                          dur="0.72s"
                          repeatCount="1"
                          fill="freeze"
                          path={edge.d}
                        />
                      </circle>
                      {editMode && (
                        <g transform={`translate(${edge.midX}, ${edge.midY})`}>
                          <rect
                            x="-19"
                            y="-9"
                            width="38"
                            height="18"
                            rx="9"
                            fill="#ffffff"
                            stroke={activeStroke}
                            strokeWidth="1.1"
                          />
                          <text
                            textAnchor="middle"
                            dominantBaseline="central"
                            fill={activeStroke}
                            fontSize="9"
                            fontFamily="JetBrains Mono, monospace"
                            fontWeight="600"
                          >
                            {hop.latencyMs}ms
                          </text>
                        </g>
                      )}
                    </>
                  )}
                </g>
              );
            })}
          </svg>

          {/* 3 Architectural Columns */}
          <div className="relative z-10 grid grid-cols-3 gap-10 sm:gap-14 items-start">
            {/* Column 1: Triggers */}
            <div className="space-y-3.5">
              <div className="px-1 text-[11px] font-medium text-zinc-400">
                Lifecycle Triggers
              </div>
              <div className="space-y-4">{triggers.map(renderNodeCard)}</div>
            </div>

            {/* Column 2: Portable 1.1 Hooks */}
            <div className="space-y-3.5">
              <div className="px-1 text-[11px] font-medium text-zinc-400">
                Portable 1.1 Hooks
              </div>
              <div className="space-y-4">{hooks.map(renderNodeCard)}</div>
            </div>

            {/* Column 3: Targets */}
            <div className="space-y-3.5">
              <div className="px-1 text-[11px] font-medium text-zinc-400">
                Skills &amp; MCP
              </div>
              <div className="space-y-4">{targets.map(renderNodeCard)}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Crisp 1-Line Outcome Strip + Subtle Progressive-Disclosure Toggle */}
      <div className="border-t border-zinc-100 bg-zinc-50/70 px-5 sm:px-6 py-3.5 space-y-3">
        {/* Outcome Strip */}
        <div className="flex items-center gap-2 overflow-x-auto whitespace-nowrap text-xs text-zinc-700 pb-0.5">
          <span
            className={`h-2 w-2 rounded-full shrink-0 ${outcomeDotColor}`}
            aria-hidden="true"
          />
          <code className="rounded-md bg-white border border-zinc-200/80 px-2 py-0.5 font-mono text-[11px] text-zinc-800">
            {trace.event.toolName}(&quot;{compactPayload(trace.event.payload)}&quot;)
          </code>

          {outcomeSteps.map((hop) => (
            <span
              key={`${hop.step}-${hop.nodeId}`}
              className="inline-flex items-center gap-1.5 shrink-0"
            >
              <ArrowRight className="h-3 w-3 text-zinc-300" />
              <span className="font-medium text-zinc-800">{hop.nodeLabel}</span>
              <span
                className={`font-mono text-[10.5px] font-semibold uppercase tracking-wide ${hopOutcomeTextClass(
                  hop.status
                )}`}
              >
                {displayHopVerb(hop, nodeById.get(hop.nodeId))}
              </span>
            </span>
          ))}

          <span className="text-zinc-400 font-mono text-[11px] shrink-0">
            in {trace.totalLatencyMs}ms
          </span>
        </div>

        {/* Subtle Dig Deeper Toggle Button */}
        <div className="flex items-center justify-center border-t border-zinc-200/60 pt-2.5">
          <button
            type="button"
            onClick={onToggleEditMode}
            aria-expanded={editMode}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium text-zinc-500 transition-colors hover:bg-zinc-200/50 hover:text-zinc-900 cursor-pointer"
          >
            <span>
              Dig deeper: Edit Regex/Hooks, Generative UI Inspector &amp; 1.1 Bundle
            </span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform duration-200 ${
                editMode ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>
      </div>
    </section>
  );
}
