import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { TopBar } from './components/TopBar.tsx';
import { CommandBar } from './components/CommandBar.tsx';
import { HookCanvas } from './components/HookCanvas.tsx';
import { InspectorPanel, type InspectorTab } from './components/InspectorPanel.tsx';
import {
  BLUEPRINTS,
  addHookNodeToGraph,
  compilePromptToGraph,
  deriveGenUIWidgets,
  executeDryRunTrace,
  serializePluginBundle,
  validateGraphTopology,
  type CanvasNode,
  type DryRunSampleEvent,
  type HookKind,
  type PipelineGraph,
} from './lib/canvas-engine.ts';
import { registerHookCanvasTools, type UISdkRegistryState } from './lib/ui-sdk.ts';

interface ComposeApiResponse {
  ok: boolean;
  source: 'gpu' | 'fallback';
  model: string;
  latencyMs: number;
  graph: PipelineGraph;
}

export function App() {
  const [graph, setGraph] = useState<PipelineGraph>(() => structuredClone(BLUEPRINTS[0]));
  const [prompt, setPrompt] = useState<string>('');
  const [activeBlueprintId, setActiveBlueprintId] = useState<string | null>(
    BLUEPRINTS[0].id
  );
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>('hook-policy');
  const [showInspector, setShowInspector] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<InspectorTab>('inspector');
  const [isComposing, setIsComposing] = useState(false);

  const inspectorSectionRef = useRef<HTMLDivElement>(null);

  // Dry-run animation state
  const [sampleEvent, setSampleEvent] = useState<DryRunSampleEvent>(
    () => structuredClone(BLUEPRINTS[0].sampleEvent)
  );
  const [isTracing, setIsTracing] = useState(false);
  const [activeHopIndex, setActiveHopIndex] = useState<number>(99);
  const [traceRunKey, setTraceRunKey] = useState<number>(1);
  const traceTimersRef = useRef<number[]>([]);

  // UI SDK state
  const [lastInvokedTool, setLastInvokedTool] = useState<string | null>(null);
  const sdkRef = useRef<UISdkRegistryState | null>(null);

  const validation = useMemo(() => validateGraphTopology(graph), [graph]);
  const trace = useMemo(
    () => executeDryRunTrace(graph, sampleEvent),
    [graph, sampleEvent]
  );
  const bundle = useMemo(() => serializePluginBundle(graph), [graph]);
  const widgets = useMemo(
    () => deriveGenUIWidgets(graph, trace),
    [graph, trace]
  );

  const selectedNode = useMemo(
    () => graph.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [graph.nodes, selectedNodeId]
  );

  // Keep fresh refs for UI SDK tool execution
  const graphRef = useRef(graph);
  const sampleEventRef = useRef(sampleEvent);
  graphRef.current = graph;
  sampleEventRef.current = sampleEvent;

  const scrollToInspector = useCallback(() => {
    window.requestAnimationFrame(() => {
      inspectorSectionRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    });
  }, []);

  const openInspectorTab = useCallback(
    (tab: InspectorTab) => {
      setShowInspector(true);
      setActiveTab(tab);
      scrollToInspector();
    },
    [scrollToInspector]
  );

  const clearTraceTimers = useCallback(() => {
    for (const id of traceTimersRef.current) {
      window.clearTimeout(id);
    }
    traceTimersRef.current = [];
  }, []);

  const animateTrace = useCallback(
    (hopCount: number) => {
      clearTraceTimers();
      if (hopCount <= 0) {
        setIsTracing(false);
        setActiveHopIndex(-1);
        return;
      }

      setIsTracing(true);
      setActiveHopIndex(-1);
      setTraceRunKey((k) => k + 1);

      for (let i = 0; i < hopCount; i++) {
        const timerId = window.setTimeout(() => {
          setActiveHopIndex(i);
          if (i === hopCount - 1) {
            const doneId = window.setTimeout(() => setIsTracing(false), 450);
            traceTimersRef.current.push(doneId);
          }
        }, 90 + i * 320);
        traceTimersRef.current.push(timerId);
      }
    },
    [clearTraceTimers]
  );

  useEffect(() => {
    return () => clearTraceTimers();
  }, [clearTraceTimers]);

  const handleRunTrace = useCallback(() => {
    const latest = executeDryRunTrace(graphRef.current, sampleEventRef.current);
    animateTrace(latest.hops.length);
    return latest;
  }, [animateTrace]);

  const handleSelectBlueprint = useCallback(
    (bp: PipelineGraph) => {
      const cloned = structuredClone(bp);
      setGraph(cloned);
      setPrompt('');
      setActiveBlueprintId(cloned.id);
      setSampleEvent(structuredClone(cloned.sampleEvent));
      const firstHook = cloned.nodes.find((n) => n.column === 'hook');
      setSelectedNodeId(firstHook?.id ?? null);
      const nextTrace = executeDryRunTrace(cloned, cloned.sampleEvent);
      animateTrace(nextTrace.hops.length);
    },
    [animateTrace]
  );

  const handleCompose = useCallback(
    async (inputPrompt: string): Promise<PipelineGraph> => {
      const cleaned = inputPrompt.trim();
      if (!cleaned) return graphRef.current;

      setIsComposing(true);
      setPrompt(cleaned);
      setActiveBlueprintId(null);

      const started = performance.now();
      let nextGraph: PipelineGraph;

      try {
        const res = await fetch('/api/compose', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: cleaned }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as ComposeApiResponse;
        if (!data.ok || !data.graph) throw new Error('Malformed compose payload');
        nextGraph = {
          ...data.graph,
          source: data.source,
          modelLabel: data.model,
          latencyMs: data.latencyMs,
        };
      } catch {
        const fallback = compilePromptToGraph(cleaned);
        nextGraph = {
          ...fallback,
          source: 'fallback',
          modelLabel: 'Edge Fallback',
          latencyMs: Math.max(1, Math.round(performance.now() - started)),
        };
      }

      setGraph(nextGraph);
      setSampleEvent(structuredClone(nextGraph.sampleEvent));
      const firstHook = nextGraph.nodes.find((n) => n.column === 'hook');
      setSelectedNodeId(firstHook?.id ?? null);
      setIsComposing(false);

      const nextTrace = executeDryRunTrace(nextGraph, nextGraph.sampleEvent);
      animateTrace(nextTrace.hops.length);
      return nextGraph;
    },
    [animateTrace]
  );

  const handleUpdateNode = useCallback(
    (nodeId: string, patch: Partial<CanvasNode>) => {
      setGraph((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) => (n.id === nodeId ? { ...n, ...patch } : n)),
      }));
    },
    []
  );

  const handleToggleNode = useCallback((nodeId: string, enabled: boolean) => {
    setGraph((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) => (n.id === nodeId ? { ...n, enabled } : n)),
    }));
  }, []);

  const handleDeleteNode = useCallback((nodeId: string) => {
    setGraph((prev) => ({
      ...prev,
      nodes: prev.nodes.filter((n) => n.id !== nodeId),
      edges: prev.edges.filter((e) => e.source !== nodeId && e.target !== nodeId),
    }));
    setSelectedNodeId((curr) => (curr === nodeId ? null : curr));
  }, []);

  const handleAddHook = useCallback((kind: HookKind) => {
    let addedId = '';
    setGraph((prev) => {
      const res = addHookNodeToGraph(prev, { kind });
      addedId = res.newNodeId;
      return res.graph;
    });
    if (addedId) {
      setSelectedNodeId(addedId);
      setActiveTab('inspector');
    }
  }, []);

  // Register live navigator.modelContext tools once on mount
  const [sdkTools, setSdkTools] = useState<UISdkRegistryState['tools']>([]);

  useEffect(() => {
    const registry = registerHookCanvasTools(
      {
        generateHookGraph: async (p) => await handleCompose(p),
        addHookNode: (args) => {
          const res = addHookNodeToGraph(graphRef.current, args);
          setGraph(res.graph);
          setSelectedNodeId(res.newNodeId);
          return {
            newNodeId: res.newNodeId,
            totalHooks: res.graph.nodes.filter((n) => n.column === 'hook').length,
          };
        },
        toggleNode: (nodeId, enabled) => {
          const target = graphRef.current.nodes.find((n) => n.id === nodeId);
          if (!target) return null;
          const nextEnabled = enabled ?? !target.enabled;
          handleToggleNode(nodeId, nextEnabled);
          return { nodeId, enabled: nextEnabled };
        },
        runPipelineTrace: (args) => {
          const ev: DryRunSampleEvent = {
            ...sampleEventRef.current,
            ...(args?.toolName ? { toolName: args.toolName } : {}),
            ...(args?.payload ? { payload: args.payload } : {}),
          };
          setSampleEvent(ev);
          const result = executeDryRunTrace(graphRef.current, ev);
          animateTrace(result.hops.length);
          return result;
        },
        exportPluginBundle: () => {
          setShowInspector(true);
          setActiveTab('bundle');
          return serializePluginBundle(graphRef.current);
        },
      },
      (toolName) => setLastInvokedTool(toolName)
    );

    sdkRef.current = registry;
    setSdkTools(registry.tools);

    return () => {
      registry.cleanup();
      sdkRef.current = null;
    };
  }, [animateTrace, handleCompose, handleToggleNode]);

  const handleInvokeSdkTool = useCallback(async (toolName: string) => {
    const reg = sdkRef.current;
    if (!reg) return;
    if (toolName === 'generate_hook_graph') {
      await reg.invokeLocal(toolName, {
        prompt: 'Guard production Terraform deploys with approval gate and secret scrubbing',
      });
    } else if (toolName === 'add_hook_node') {
      await reg.invokeLocal(toolName, { kind: 'approval_gate' });
    } else if (toolName === 'toggle_node') {
      const firstHook = graphRef.current.nodes.find((n) => n.column === 'hook');
      if (firstHook) {
        await reg.invokeLocal(toolName, { nodeId: firstHook.id });
      }
    } else if (toolName === 'run_pipeline_trace') {
      await reg.invokeLocal(toolName, {});
    } else if (toolName === 'export_plugin_bundle') {
      await reg.invokeLocal(toolName, {});
    }
  }, []);

  const handleSelectCanvasNode = useCallback(
    (nodeId: string) => {
      setSelectedNodeId(nodeId);
      setActiveTab('inspector');
      if (!showInspector) {
        setShowInspector(true);
        scrollToInspector();
      }
    },
    [showInspector, scrollToInspector]
  );

  const handleToggleInspector = useCallback(() => {
    setShowInspector((prev) => {
      const next = !prev;
      if (next) {
        scrollToInspector();
      }
      return next;
    });
  }, [scrollToInspector]);

  return (
    <div className="min-h-screen bg-[#fafafa] text-[#09090b]">
      {/* Ultra-Clean Minimal Header */}
      <TopBar
        source={graph.source}
        modelLabel={graph.modelLabel}
        latencyMs={graph.latencyMs}
        onExportClick={() => openInspectorTab('bundle')}
      />

      {/* Layer 1: Centered Hero + Spacious Visual Pipeline Stage */}
      <main className="mx-auto max-w-5xl px-4 sm:px-6 pt-10 pb-16 sm:pt-14 sm:pb-20">
        <header className="mx-auto max-w-2xl text-center">
          <h1 className="text-3xl sm:text-[34px] font-semibold tracking-tight text-zinc-950 leading-tight">
            Watch portable 1.1 hooks intercept an agent live.
          </h1>
          <p className="mt-2.5 text-sm sm:text-[15px] text-zinc-500">
            Describe a workflow or pick a blueprint, then simulate a live agent tool call.
          </p>
        </header>

        <CommandBar
          prompt={prompt}
          onPromptChange={setPrompt}
          onCompose={handleCompose}
          isComposing={isComposing}
          activeBlueprintId={activeBlueprintId}
          onSelectBlueprint={handleSelectBlueprint}
        />

        <div className="mt-9">
          <HookCanvas
            graph={graph}
            selectedNodeId={selectedNodeId}
            onSelectNode={handleSelectCanvasNode}
            onToggleNode={handleToggleNode}
            trace={trace}
            isTracing={isTracing}
            activeHopIndex={activeHopIndex}
            traceRunKey={traceRunKey}
            onRunTrace={handleRunTrace}
            editMode={showInspector}
            onToggleEditMode={handleToggleInspector}
          />
        </div>

        {/* Layer 2: Progressive-Disclosure Power-User Studio (collapsed by default) */}
        {showInspector && (
          <div ref={inspectorSectionRef} className="mt-6 scroll-mt-20">
            <InspectorPanel
              graph={graph}
              activeTab={activeTab}
              onTabChange={setActiveTab}
              widgets={widgets}
              trace={trace}
              validation={validation}
              selectedNode={selectedNode}
              onSelectNode={setSelectedNodeId}
              onUpdateNode={handleUpdateNode}
              onToggleNode={handleToggleNode}
              onDeleteNode={handleDeleteNode}
              onAddHook={handleAddHook}
              bundle={bundle}
              sampleEvent={sampleEvent}
              onSampleEventChange={setSampleEvent}
              onRunTrace={handleRunTrace}
              sdkTools={sdkTools}
              lastInvokedTool={lastInvokedTool}
              onInvokeSdkTool={handleInvokeSdkTool}
            />
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
