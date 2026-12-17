import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Check,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Copy,
  Download,
  FileJson2,
  Play,
  SlidersHorizontal,
  Sparkles,
  Package,
  ArrowRight,
  Trash2,
  Plus,
  Cpu,
  Terminal,
} from 'lucide-react';
import { Button } from './ui/button.tsx';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from './ui/card.tsx';
import { Badge } from './ui/badge.tsx';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs.tsx';
import { Switch } from './ui/switch.tsx';
import { Separator } from './ui/separator.tsx';
import {
  HOOK_CATALOG,
  isValidRegex,
  type CanvasNode,
  type DryRunSampleEvent,
  type GenUIWidget,
  type HookAction,
  type HookKind,
  type PipelineGraph,
  type PluginBundle,
  type TopologyValidation,
  type TraceResult,
} from '../lib/canvas-engine.ts';
import type { ModelContextTool } from '../lib/ui-sdk.ts';

export type InspectorTab = 'inspector' | 'genui' | 'bundle';

interface InspectorPanelProps {
  graph: PipelineGraph;
  activeTab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
  widgets: GenUIWidget[];
  trace: TraceResult;
  validation: TopologyValidation;
  selectedNode: CanvasNode | null;
  onSelectNode: (nodeId: string) => void;
  onUpdateNode: (nodeId: string, patch: Partial<CanvasNode>) => void;
  onToggleNode: (nodeId: string, enabled: boolean) => void;
  onDeleteNode: (nodeId: string) => void;
  onAddHook: (kind: HookKind) => void;
  bundle: PluginBundle;
  sampleEvent: DryRunSampleEvent;
  onSampleEventChange: (next: DryRunSampleEvent) => void;
  onRunTrace: () => void;
  sdkTools: ModelContextTool[];
  lastInvokedTool: string | null;
  onInvokeSdkTool: (name: string) => void;
}

const HOOK_ACTIONS: { value: HookAction; label: string; desc: string }[] = [
  { value: 'allow', label: 'allow', desc: 'Permit execution' },
  { value: 'ask', label: 'ask', desc: 'Prompt operator' },
  { value: 'deny', label: 'deny', desc: 'Block tool call' },
  { value: 'updatedInput', label: 'updatedInput', desc: 'Rewrite payload' },
];

const HOOK_KINDS = Object.keys(HOOK_CATALOG) as HookKind[];

function outcomeBadgeVariant(outcome: TraceResult['finalOutcome']) {
  switch (outcome) {
    case 'denied':
      return 'rose' as const;
    case 'asked':
      return 'amber' as const;
    case 'rewritten':
      return 'blue' as const;
    default:
      return 'emerald' as const;
  }
}

export function InspectorPanel({
  graph,
  activeTab,
  onTabChange,
  widgets,
  trace,
  validation,
  selectedNode,
  onSelectNode,
  onUpdateNode,
  onToggleNode,
  onDeleteNode,
  onAddHook,
  bundle,
  sampleEvent,
  onSampleEventChange,
  onRunTrace,
  sdkTools,
  lastInvokedTool,
  onInvokeSdkTool,
}: InspectorPanelProps) {
  const fileKeys = Object.keys(bundle.files);
  const [activeFile, setActiveFile] = useState<string>('hooks/hooks.json');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [sdkOpen, setSdkOpen] = useState(false);
  const addMenuRef = useRef<HTMLDivElement>(null);
  const sdkMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!addMenuOpen && !sdkOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (addMenuRef.current && !addMenuRef.current.contains(e.target as Node)) {
        setAddMenuOpen(false);
      }
      if (sdkMenuRef.current && !sdkMenuRef.current.contains(e.target as Node)) {
        setSdkOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [addMenuOpen, sdkOpen]);

  const effectiveFile = fileKeys.includes(activeFile)
    ? activeFile
    : fileKeys[0] ?? 'plugin.json';
  const fileContent = bundle.files[effectiveFile] ?? '';

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1600);
    } catch {
      // Clipboard API fallback ignored in non-secure contexts
    }
  };

  const downloadBlob = (filename: string, content: string, mime = 'application/json') => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadBundle = () => {
    const payload = JSON.stringify(
      {
        pluginName: bundle.pluginName,
        specVersion: bundle.specVersion,
        generatedBy: 'plugin11-hook-canvas',
        files: bundle.files,
      },
      null,
      2
    );
    downloadBlob(`${bundle.pluginName}-plugin-1.1.bundle.json`, payload);
  };

  const handleDownloadCurrentFile = () => {
    const baseName = effectiveFile.split('/').pop() || 'manifest.json';
    const mime = baseName.endsWith('.md') ? 'text/markdown' : 'application/json';
    downloadBlob(baseName, fileContent, mime);
  };

  const regexValid =
    selectedNode?.column === 'hook' && selectedNode.matcher
      ? isValidRegex(selectedNode.matcher)
      : true;

  const hookNodes = graph.nodes.filter((n) => n.column === 'hook');
  const triggerNodes = graph.nodes.filter((n) => n.column === 'trigger');
  const targetNodes = graph.nodes.filter((n) => n.column === 'target');

  return (
    <section
      aria-label="Power-User Studio Inspector"
      className="rounded-2xl border border-zinc-200 bg-white shadow-sm overflow-visible animate-studio-reveal"
    >
      <Tabs
        value={activeTab}
        onValueChange={(v) => onTabChange(v as InspectorTab)}
        className="flex flex-col"
      >
        {/* Studio Header: Tabs Left + Add Hook, Validation & UI SDK Tools Right */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 px-5 sm:px-6 py-3.5">
          <TabsList className="h-9 bg-zinc-100/80">
            <TabsTrigger value="inspector" className="px-3">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Node Inspector</span>
            </TabsTrigger>
            <TabsTrigger value="genui" className="px-3">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Generative UI</span>
            </TabsTrigger>
            <TabsTrigger value="bundle" className="px-3">
              <Package className="h-3.5 w-3.5" />
              <span>1.1 Bundle</span>
            </TabsTrigger>
          </TabsList>

          <div className="flex flex-wrap items-center gap-2">
            {validation.valid ? (
              <Badge variant="emerald" className="gap-1 px-2.5 py-1">
                <CheckCircle2 className="h-3 w-3" />
                <span>
                  Valid 1.1 DAG · {validation.stats.enabledHooks}/{validation.stats.hooks} hooks
                </span>
              </Badge>
            ) : (
              <Badge variant="rose" className="gap-1 px-2.5 py-1">
                <AlertTriangle className="h-3 w-3" />
                <span>{validation.errors.length} topology error</span>
              </Badge>
            )}

            {/* + Add Hook Node Dropdown */}
            <div className="relative" ref={addMenuRef}>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setAddMenuOpen((o) => !o)}
                className="h-8 rounded-lg text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Hook Node</span>
              </Button>

              {addMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-64 rounded-xl border border-zinc-200 bg-white p-1.5 shadow-lg z-40">
                  <div className="px-2 py-1 text-[10px] font-medium uppercase tracking-wider text-zinc-400">
                    Portable 1.1 Hook Nodes
                  </div>
                  {HOOK_KINDS.map((kind) => {
                    const spec = HOOK_CATALOG[kind];
                    return (
                      <button
                        key={kind}
                        type="button"
                        onClick={() => {
                          onAddHook(kind);
                          setAddMenuOpen(false);
                        }}
                        className="flex w-full items-start justify-between rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-zinc-100 cursor-pointer"
                      >
                        <div>
                          <div className="text-xs font-medium text-zinc-950">
                            {spec.label}
                          </div>
                          <div className="text-[10px] text-zinc-500">
                            {spec.defaultTrigger} · {spec.subtitle}
                          </div>
                        </div>
                        <span className="mt-0.5 rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[9.5px] text-zinc-600">
                          {spec.defaultAction}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* UI SDK (navigator.modelContext) Popover */}
            <div className="relative" ref={sdkMenuRef}>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setSdkOpen((o) => !o)}
                className="h-8 rounded-lg text-xs"
              >
                <Cpu className="h-3.5 w-3.5 text-zinc-500" />
                <span>UI SDK</span>
                <Badge variant="secondary" className="px-1.5 py-0 text-[9.5px] font-mono">
                  {sdkTools.length}
                </Badge>
              </Button>

              {sdkOpen && (
                <div className="absolute right-0 mt-1.5 w-80 rounded-xl border border-zinc-200 bg-white p-3 shadow-lg z-50">
                  <div className="flex items-center justify-between pb-2 border-b border-zinc-100">
                    <div className="flex items-center gap-1.5">
                      <Terminal className="h-3.5 w-3.5 text-zinc-900" />
                      <span className="text-xs font-semibold text-zinc-950">
                        navigator.modelContext
                      </span>
                    </div>
                    <Badge variant="emerald" className="text-[9.5px]">
                      Live
                    </Badge>
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">
                    Browser agents and tool-use runtimes can inspect and drive this canvas directly via{' '}
                    <code className="font-mono text-[10px] text-zinc-800">
                      navigator.modelContext
                    </code>
                    .
                  </p>
                  <div className="mt-2.5 space-y-1.5">
                    {sdkTools.map((tool) => {
                      const isRecent = lastInvokedTool === tool.name;
                      return (
                        <div
                          key={tool.name}
                          className="flex items-center justify-between rounded-lg border border-zinc-200/80 bg-zinc-50/70 px-2.5 py-1.5"
                        >
                          <div className="min-w-0 pr-2">
                            <div className="flex items-center gap-1.5">
                              <code className="font-mono text-[10.5px] font-medium text-zinc-950 truncate">
                                {tool.name}
                              </code>
                              {isRecent && (
                                <CheckCircle2 className="h-3 w-3 text-emerald-600 shrink-0" />
                              )}
                            </div>
                            <p className="text-[10px] text-zinc-500 truncate">
                              {tool.description}
                            </p>
                          </div>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-6 px-2 text-[10px] shrink-0"
                            onClick={() => {
                              onInvokeSdkTool(tool.name);
                              setSdkOpen(false);
                            }}
                          >
                            <Sparkles className="h-2.5 w-2.5" />
                            Test
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Custom Dry-Run Event Input Bar */}
        <div className="border-b border-zinc-100 bg-zinc-50/60 px-5 sm:px-6 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium text-zinc-500 shrink-0">
              Custom Dry-Run Input
            </span>

            <select
              aria-label="Dry-run lifecycle trigger"
              value={sampleEvent.triggerEvent}
              onChange={(e) =>
                onSampleEventChange({
                  ...sampleEvent,
                  triggerEvent: e.target.value as DryRunSampleEvent['triggerEvent'],
                })
              }
              className="h-8 rounded-lg border border-zinc-200 bg-white px-2.5 font-mono text-[11px] text-zinc-900 focus:border-zinc-900 focus:outline-none"
            >
              <option value="SessionStart">SessionStart</option>
              <option value="UserPromptSubmit">UserPromptSubmit</option>
              <option value="PreToolUse">PreToolUse</option>
              <option value="PostToolUse">PostToolUse</option>
              <option value="Stop">Stop</option>
            </select>

            <input
              type="text"
              aria-label="Dry-run tool name"
              value={sampleEvent.toolName}
              onChange={(e) =>
                onSampleEventChange({ ...sampleEvent, toolName: e.target.value })
              }
              placeholder="Tool (e.g. Bash)"
              className="h-8 w-28 rounded-lg border border-zinc-200 bg-white px-2.5 font-mono text-[11px] text-zinc-900 focus:border-zinc-900 focus:outline-none"
            />

            <input
              type="text"
              aria-label="Dry-run tool payload"
              value={sampleEvent.payload}
              onChange={(e) =>
                onSampleEventChange({ ...sampleEvent, payload: e.target.value })
              }
              placeholder="Tool command or JSON payload..."
              className="h-8 min-w-[220px] flex-1 rounded-lg border border-zinc-200 bg-white px-3 font-mono text-[11px] text-zinc-900 focus:border-zinc-900 focus:outline-none"
            />

            <div className="flex items-center gap-2 shrink-0">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={onRunTrace}
                className="h-8 rounded-lg px-3 text-xs"
              >
                <Play className="h-3 w-3 fill-current" />
                <span>Test</span>
              </Button>
              <Badge
                variant={outcomeBadgeVariant(trace.finalOutcome)}
                className="font-mono uppercase text-[10px]"
              >
                {trace.finalOutcome}
              </Badge>
              <span className="font-mono text-[11px] text-zinc-400">
                {trace.totalLatencyMs}ms
              </span>
            </div>
          </div>
        </div>

        {/* TAB 1: NODE INSPECTOR + INTERACTIVE HOOK SWITCHES */}
        <TabsContent value="inspector" className="p-5 sm:p-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left Column: Quick Hook & Node Switch List */}
            <div className="lg:col-span-5 space-y-3">
              <div className="text-xs font-semibold text-zinc-900">
                Pipeline Nodes &amp; Switches
              </div>

              <div className="space-y-2">
                <div className="text-[10.5px] font-medium uppercase tracking-wider text-zinc-400">
                  Portable 1.1 Hooks ({hookNodes.length})
                </div>
                <div className="space-y-1.5">
                  {hookNodes.map((node) => {
                    const active = selectedNode?.id === node.id;
                    return (
                      <div
                        key={node.id}
                        onClick={() => onSelectNode(node.id)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onSelectNode(node.id);
                          }
                        }}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 transition-colors cursor-pointer ${
                          active
                            ? 'border-zinc-900 bg-zinc-50'
                            : 'border-zinc-200/80 bg-white hover:border-zinc-300'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-zinc-950 truncate">
                            {node.label}
                          </div>
                          <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] text-zinc-500 truncate">
                            <span>/{node.matcher || '.*'}/</span>
                            <span>·</span>
                            <span>{node.action ?? 'allow'}</span>
                          </div>
                        </div>
                        <Switch
                          checked={node.enabled}
                          onCheckedChange={(checked) => onToggleNode(node.id, checked)}
                          aria-label={`Toggle ${node.label}`}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <div className="space-y-1.5">
                  <div className="text-[10.5px] font-medium uppercase tracking-wider text-zinc-400">
                    Triggers ({triggerNodes.length})
                  </div>
                  {triggerNodes.map((node) => {
                    const active = selectedNode?.id === node.id;
                    return (
                      <button
                        key={node.id}
                        type="button"
                        onClick={() => onSelectNode(node.id)}
                        className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-medium transition-colors cursor-pointer ${
                          active
                            ? 'border-zinc-900 bg-zinc-50 text-zinc-950'
                            : 'border-zinc-200/80 bg-white text-zinc-600 hover:border-zinc-300'
                        }`}
                      >
                        <span className="truncate">{node.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-1.5">
                  <div className="text-[10.5px] font-medium uppercase tracking-wider text-zinc-400">
                    Targets ({targetNodes.length})
                  </div>
                  {targetNodes.map((node) => {
                    const active = selectedNode?.id === node.id;
                    return (
                      <button
                        key={node.id}
                        type="button"
                        onClick={() => onSelectNode(node.id)}
                        className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-medium transition-colors cursor-pointer ${
                          active
                            ? 'border-zinc-900 bg-zinc-50 text-zinc-950'
                            : 'border-zinc-200/80 bg-white text-zinc-600 hover:border-zinc-300'
                        }`}
                      >
                        <span className="truncate">{node.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right Column: Selected Node Editor */}
            <div className="lg:col-span-7">
              {!selectedNode ? (
                <div className="flex h-full min-h-[240px] flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-zinc-50/70 p-6 text-center">
                  <SlidersHorizontal className="h-5 w-5 text-zinc-400" />
                  <p className="mt-2 text-xs font-medium text-zinc-700">
                    Select any node on the canvas or list
                  </p>
                  <p className="mt-1 text-[11px] text-zinc-500 max-w-xs">
                    Click a trigger, portable hook, skill, or MCP server to edit its matcher regex, permission decision, or script command.
                  </p>
                </div>
              ) : (
                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <Badge variant="outline" className="mb-1 uppercase text-[9.5px]">
                          {selectedNode.column}
                        </Badge>
                        <CardTitle className="text-sm">{selectedNode.label}</CardTitle>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-zinc-500">
                          {selectedNode.enabled ? 'Enabled' : 'Disabled'}
                        </span>
                        <Switch
                          checked={selectedNode.enabled}
                          onCheckedChange={(checked) =>
                            onUpdateNode(selectedNode.id, { enabled: checked })
                          }
                        />
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[10.5px] font-medium text-zinc-600">
                          Node Label
                        </label>
                        <input
                          type="text"
                          value={selectedNode.label}
                          onChange={(e) =>
                            onUpdateNode(selectedNode.id, { label: e.target.value })
                          }
                          className="h-8 w-full rounded-md border border-[#e4e4e7] bg-white px-2.5 text-xs text-[#09090b] focus:border-zinc-900 focus:outline-none"
                        />
                      </div>

                      {selectedNode.column === 'hook' && (
                        <div className="space-y-1">
                          <div className="flex items-center justify-between">
                            <label className="text-[10.5px] font-medium text-zinc-600">
                              Matcher Regex
                            </label>
                            <Badge
                              variant={regexValid ? 'emerald' : 'rose'}
                              className="text-[9.5px]"
                            >
                              {regexValid ? 'Valid RegExp' : 'Invalid Syntax'}
                            </Badge>
                          </div>
                          <input
                            type="text"
                            value={selectedNode.matcher ?? ''}
                            onChange={(e) =>
                              onUpdateNode(selectedNode.id, { matcher: e.target.value })
                            }
                            placeholder="Bash|Write|Edit"
                            className={`h-8 w-full rounded-md border px-2.5 font-mono text-xs focus:outline-none ${
                              regexValid
                                ? 'border-[#e4e4e7] focus:border-zinc-900'
                                : 'border-rose-400 bg-rose-50/50 focus:border-rose-600'
                            }`}
                          />
                        </div>
                      )}
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10.5px] font-medium text-zinc-600">
                        Description
                      </label>
                      <textarea
                        rows={2}
                        value={selectedNode.description}
                        onChange={(e) =>
                          onUpdateNode(selectedNode.id, { description: e.target.value })
                        }
                        className="w-full rounded-md border border-[#e4e4e7] bg-white px-2.5 py-1.5 text-xs text-[#09090b] focus:border-zinc-900 focus:outline-none"
                      />
                    </div>

                    {selectedNode.column === 'hook' && (
                      <>
                        <Separator />
                        <div className="space-y-1.5">
                          <label className="text-[10.5px] font-medium text-zinc-600">
                            Agent Plugins 1.1 Action
                          </label>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                            {HOOK_ACTIONS.map((opt) => {
                              const active = selectedNode.action === opt.value;
                              return (
                                <button
                                  key={opt.value}
                                  type="button"
                                  onClick={() =>
                                    onUpdateNode(selectedNode.id, { action: opt.value })
                                  }
                                  className={`rounded-md border px-2.5 py-1.5 text-left font-mono text-[11px] transition-colors cursor-pointer ${
                                    active
                                      ? 'border-[#09090b] bg-[#09090b] text-white'
                                      : 'border-[#e4e4e7] bg-white text-zinc-700 hover:bg-zinc-50'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {selectedNode.action === 'updatedInput' && (
                          <div className="space-y-1">
                            <label className="text-[10.5px] font-medium text-zinc-600">
                              Rewritten Input Preview (`updatedInput`)
                            </label>
                            <input
                              type="text"
                              value={selectedNode.updatedInputPreview ?? ''}
                              onChange={(e) =>
                                onUpdateNode(selectedNode.id, {
                                  updatedInputPreview: e.target.value,
                                })
                              }
                              placeholder="Sanitized or rewritten command payload..."
                              className="h-8 w-full rounded-md border border-[#e4e4e7] bg-white px-2.5 font-mono text-[11px] text-[#09090b] focus:border-zinc-900 focus:outline-none"
                            />
                          </div>
                        )}

                        <div className="grid grid-cols-3 gap-2">
                          <div className="col-span-2 space-y-1">
                            <label className="text-[10.5px] font-medium text-zinc-600">
                              Hook Command
                            </label>
                            <input
                              type="text"
                              value={selectedNode.command ?? ''}
                              onChange={(e) =>
                                onUpdateNode(selectedNode.id, { command: e.target.value })
                              }
                              className="h-8 w-full rounded-md border border-[#e4e4e7] bg-white px-2.5 font-mono text-[11px] text-[#09090b] focus:border-zinc-900 focus:outline-none"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10.5px] font-medium text-zinc-600">
                              Timeout (ms)
                            </label>
                            <input
                              type="number"
                              min={500}
                              max={30000}
                              step={500}
                              value={selectedNode.timeoutMs ?? 3000}
                              onChange={(e) =>
                                onUpdateNode(selectedNode.id, {
                                  timeoutMs: Math.max(500, Number(e.target.value) || 3000),
                                })
                              }
                              className="h-8 w-full rounded-md border border-[#e4e4e7] bg-white px-2.5 font-mono text-[11px] text-[#09090b] focus:border-zinc-900 focus:outline-none"
                            />
                          </div>
                        </div>

                        <Separator />
                        <div className="flex items-center justify-between">
                          <Button size="sm" variant="default" onClick={onRunTrace}>
                            <Play className="h-3 w-3 fill-current" />
                            <span>Test in Simulation</span>
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                            onClick={() => onDeleteNode(selectedNode.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Remove Hook</span>
                          </Button>
                        </div>
                      </>
                    )}

                    {selectedNode.column === 'target' && (
                      <>
                        <Separator />
                        <div className="space-y-1">
                          <label className="text-[10.5px] font-medium text-zinc-600">
                            Target Reference
                          </label>
                          <input
                            type="text"
                            value={selectedNode.targetRef ?? ''}
                            onChange={(e) =>
                              onUpdateNode(selectedNode.id, { targetRef: e.target.value })
                            }
                            className="h-8 w-full rounded-md border border-[#e4e4e7] bg-white px-2.5 font-mono text-[11px] text-[#09090b] focus:border-zinc-900 focus:outline-none"
                          />
                        </div>
                      </>
                    )}
                  </CardContent>
                </Card>
              )}
            </div>
          </div>
        </TabsContent>

        {/* TAB 2: GENERATIVE UI TELEMETRY CARDS */}
        <TabsContent value="genui" className="p-5 sm:p-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {widgets.map((widget) => {
              if (widget.type === 'pipeline_health') {
                return (
                  <Card key={widget.type}>
                    <CardHeader>
                      <div className="flex items-center justify-between">
                        <CardTitle className="flex items-center gap-1.5">
                          <Activity className="h-3.5 w-3.5 text-zinc-700" />
                          {widget.title}
                        </CardTitle>
                        <Badge
                          variant={
                            widget.score >= 85
                              ? 'emerald'
                              : widget.score >= 60
                                ? 'amber'
                                : 'rose'
                          }
                          className="font-mono"
                        >
                          {widget.score}/100
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="space-y-1">
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
                          <div
                            className="h-full rounded-full bg-[#09090b] transition-all duration-300"
                            style={{ width: `${widget.score}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-zinc-500">
                          <span>Hook coverage: {widget.coveragePercent}%</span>
                          <span>Spec 1.1 Portable</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1">
                        {widget.portabilityTargets.map((client) => (
                          <Badge key={client} variant="outline" className="text-[10px]">
                            {client}
                          </Badge>
                        ))}
                      </div>

                      <div className="space-y-1.5">
                        {widget.findings.map((f, idx) => (
                          <div
                            key={idx}
                            className="flex items-start gap-2 rounded-lg bg-zinc-50 px-2.5 py-1.5 text-[11px] leading-snug text-zinc-700"
                          >
                            {f.level === 'ok' ? (
                              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                            ) : f.level === 'warn' ? (
                              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                            ) : (
                              <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
                            )}
                            <span>{f.text}</span>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                );
              }

              if (widget.type === 'interactive_gate_widget') {
                return (
                  <Card key={widget.type} className="border-zinc-300/80">
                    <CardHeader>
                      <div className="flex items-center justify-between">
                        <CardTitle className="flex items-center gap-1.5">
                          <ShieldAlert className="h-3.5 w-3.5 text-[#09090b]" />
                          {widget.title}
                        </CardTitle>
                        <Badge
                          variant={
                            widget.riskLevel === 'high'
                              ? 'rose'
                              : widget.riskLevel === 'medium'
                                ? 'amber'
                                : 'emerald'
                          }
                          className="uppercase text-[9.5px]"
                        >
                          {widget.riskLevel} risk
                        </Badge>
                      </div>
                      <CardDescription>{widget.prompt}</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-2.5">
                      <div className="rounded-lg border border-[#e4e4e7] bg-zinc-50 px-2.5 py-2 font-mono text-[10.5px] text-zinc-700 break-all">
                        {widget.commandPreview}
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {HOOK_ACTIONS.map((opt) => {
                          const active = widget.currentAction === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => {
                                onUpdateNode(widget.nodeId, { action: opt.value });
                                onRunTrace();
                              }}
                              className={`flex flex-col items-start rounded-lg border px-2.5 py-1.5 text-left transition-all cursor-pointer ${
                                active
                                  ? 'border-[#09090b] bg-[#09090b] text-white'
                                  : 'border-[#e4e4e7] bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50'
                              }`}
                            >
                              <span className="font-mono text-[10.5px] font-semibold">
                                {opt.label}
                              </span>
                              <span
                                className={`text-[9.5px] ${
                                  active ? 'text-zinc-300' : 'text-zinc-500'
                                }`}
                              >
                                {opt.desc}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </CardContent>
                  </Card>
                );
              }

              if (widget.type === 'dry_run_trace') {
                return (
                  <Card key={widget.type}>
                    <CardHeader>
                      <div className="flex items-center justify-between">
                        <CardTitle>{widget.title}</CardTitle>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-6 px-2 text-[10px]"
                          onClick={onRunTrace}
                        >
                          <Play className="h-2.5 w-2.5 fill-current" />
                          Replay
                        </Button>
                      </div>
                      <CardDescription className="font-mono text-[10.5px]">
                        {widget.summary}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      <div className="space-y-1.5">
                        {trace.hops.map((hop) => (
                          <div
                            key={`${hop.step}-${hop.nodeId}`}
                            className="flex items-start justify-between gap-2 rounded-lg border border-[#e4e4e7] bg-zinc-50/70 px-2.5 py-1.5"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-[10px] text-zinc-400">
                                  #{hop.step}
                                </span>
                                <span className="text-[11px] font-medium text-[#09090b] truncate">
                                  {hop.nodeLabel}
                                </span>
                                <Badge
                                  variant={
                                    hop.status === 'denied'
                                      ? 'rose'
                                      : hop.status === 'asked'
                                        ? 'amber'
                                        : hop.status === 'rewritten'
                                          ? 'blue'
                                          : hop.status === 'disabled' || hop.status === 'bypassed'
                                            ? 'secondary'
                                            : 'emerald'
                                  }
                                  className="px-1.5 py-0 text-[9px] uppercase"
                                >
                                  {hop.status}
                                </Badge>
                              </div>
                              <p className="mt-0.5 text-[10.5px] leading-snug text-zinc-500">
                                {hop.detail}
                              </p>
                            </div>
                            <span className="font-mono text-[10px] text-zinc-500 shrink-0">
                              {hop.latencyMs}ms
                            </span>
                          </div>
                        ))}
                      </div>

                      {trace.finalPayload !== trace.event.payload && (
                        <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-2">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-blue-700">
                            updatedInput Rewritten Payload
                          </div>
                          <code className="mt-1 block font-mono text-[10.5px] text-blue-950 break-all">
                            {trace.finalPayload}
                          </code>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              }

              // manifest_preview
              return (
                <Card key={widget.type}>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <CardTitle className="flex items-center gap-1.5">
                        <FileJson2 className="h-3.5 w-3.5 text-zinc-700" />
                        {widget.title}
                      </CardTitle>
                      <Badge variant="outline" className="font-mono text-[10px]">
                        {widget.fileCount} files
                      </Badge>
                    </div>
                    <CardDescription className="font-mono text-[10.5px]">
                      {widget.pluginName} · schema v{widget.schemaVersion}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2.5">
                    <ul className="space-y-1 text-[11px] text-zinc-600">
                      {widget.highlights.map((h) => (
                        <li key={h} className="flex items-center gap-1.5 font-mono text-[10.5px]">
                          <span className="h-1 w-1 rounded-full bg-zinc-400" />
                          <span className="truncate">{h}</span>
                        </li>
                      ))}
                    </ul>
                    <Button
                      size="sm"
                      variant="outline"
                      className="w-full justify-between"
                      onClick={() => onTabChange('bundle')}
                    >
                      <span>Inspect &amp; Download 1.1 Bundle</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </TabsContent>

        {/* TAB 3: AGENT PLUGINS 1.1 BUNDLE */}
        <TabsContent value="bundle" className="p-5 sm:p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-sm font-semibold text-zinc-950 truncate">
                {bundle.pluginName}
              </div>
              <div className="text-xs text-zinc-500">
                Portable Agent Plugins 1.1 package (`plugin.json`, `hooks/hooks.json`, `SKILL.md`, `mcp.json`)
              </div>
            </div>
            <Button size="sm" variant="default" onClick={handleDownloadBundle}>
              <Download className="h-3.5 w-3.5" />
              <span>Download All</span>
            </Button>
          </div>

          {/* File Selector Pills */}
          <div className="flex flex-wrap gap-1.5">
            {fileKeys.map((filePath) => {
              const active = filePath === effectiveFile;
              const shortLabel = filePath.startsWith('skills/')
                ? 'SKILL.md'
                : filePath;
              return (
                <button
                  key={filePath}
                  type="button"
                  onClick={() => setActiveFile(filePath)}
                  title={filePath}
                  className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] transition-colors cursor-pointer ${
                    active
                      ? 'border-zinc-950 bg-zinc-950 text-white'
                      : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100'
                  }`}
                >
                  {shortLabel}
                </button>
              );
            })}
          </div>

          {/* Code Viewer Card */}
          <div className="flex flex-col overflow-hidden rounded-xl border border-zinc-200 bg-[#fafafa]">
            <div className="flex items-center justify-between border-b border-zinc-200 bg-white px-3.5 py-2">
              <code className="font-mono text-[11px] text-zinc-600 truncate">
                {effectiveFile}
              </code>
              <div className="flex items-center gap-1 shrink-0">
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2.5 text-[11px]"
                  onClick={() => copyText(fileContent, effectiveFile)}
                >
                  {copiedKey === effectiveFile ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-600" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>Copy</span>
                    </>
                  )}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-[11px]"
                  onClick={handleDownloadCurrentFile}
                >
                  <Download className="h-3 w-3" />
                </Button>
              </div>
            </div>
            <pre className="max-h-[420px] overflow-auto p-4 font-mono text-[11.5px] leading-relaxed text-zinc-800 whitespace-pre">
              {fileContent}
            </pre>
          </div>
        </TabsContent>
      </Tabs>
    </section>
  );
}
