import type {
  HookAction,
  HookKind,
  LifecycleTrigger,
  PipelineGraph,
  PluginBundle,
  TraceResult,
} from './canvas-engine.ts';

export interface ModelContextTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  execute: (args: Record<string, unknown>) => Promise<unknown> | unknown;
}

interface NavigatorModelContext {
  registerTool?: (tool: ModelContextTool) => void | (() => void);
  unregisterTool?: (name: string) => void;
  provideContext?: (ctx: { tools: ModelContextTool[] }) => void;
  clearContext?: () => void;
  __hookCanvasTools?: ModelContextTool[];
}

export interface UISdkHandlers {
  generateHookGraph: (prompt: string) => Promise<PipelineGraph>;
  addHookNode: (args: {
    kind: HookKind;
    triggerEvent?: LifecycleTrigger;
    matcher?: string;
    action?: HookAction;
    label?: string;
  }) => { newNodeId: string; totalHooks: number };
  toggleNode: (nodeId: string, enabled?: boolean) => { nodeId: string; enabled: boolean } | null;
  runPipelineTrace: (args?: { toolName?: string; payload?: string }) => TraceResult;
  exportPluginBundle: () => PluginBundle;
}

export interface UISdkRegistryState {
  tools: ModelContextTool[];
  nativeApiDetected: boolean;
  invokeLocal: (name: string, args?: Record<string, unknown>) => Promise<unknown>;
  cleanup: () => void;
}

export function registerHookCanvasTools(
  handlers: UISdkHandlers,
  onToolInvoked?: (toolName: string) => void
): UISdkRegistryState {
  const wrap =
    (name: string, fn: (args: Record<string, unknown>) => Promise<unknown> | unknown) =>
    async (args: Record<string, unknown> = {}) => {
      onToolInvoked?.(name);
      return await fn(args);
    };

  const tools: ModelContextTool[] = [
    {
      name: 'generate_hook_graph',
      description:
        'Generate and animate a complete Agent Plugins 1.1 visual hook pipeline from a 1-sentence goal via /api/compose.',
      inputSchema: {
        type: 'object',
        properties: {
          prompt: {
            type: 'string',
            description: 'Goal or security policy for the agent hook chain.',
          },
        },
        required: ['prompt'],
      },
      execute: wrap('generate_hook_graph', async (args) => {
        const prompt = typeof args.prompt === 'string' ? args.prompt : '';
        return await handlers.generateHookGraph(prompt);
      }),
    },
    {
      name: 'add_hook_node',
      description:
        'Add and wire a new portable Agent Plugins 1.1 hook node onto the canvas.',
      inputSchema: {
        type: 'object',
        properties: {
          kind: {
            type: 'string',
            enum: [
              'policy_gate',
              'secret_scrubber',
              'context_injector',
              'auto_formatter',
              'approval_gate',
              'audit_logger',
            ],
          },
          triggerEvent: {
            type: 'string',
            enum: ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'Stop'],
          },
          matcher: { type: 'string' },
          action: { type: 'string', enum: ['allow', 'ask', 'deny', 'updatedInput'] },
          label: { type: 'string' },
        },
        required: ['kind'],
      },
      execute: wrap('add_hook_node', (args) => {
        const kind = (args.kind as HookKind) ?? 'policy_gate';
        return handlers.addHookNode({
          kind,
          triggerEvent: args.triggerEvent as LifecycleTrigger | undefined,
          matcher: typeof args.matcher === 'string' ? args.matcher : undefined,
          action: args.action as HookAction | undefined,
          label: typeof args.label === 'string' ? args.label : undefined,
        });
      }),
    },
    {
      name: 'toggle_node',
      description: 'Enable or disable a trigger, hook, skill, or MCP node on the canvas.',
      inputSchema: {
        type: 'object',
        properties: {
          nodeId: { type: 'string' },
          enabled: { type: 'boolean' },
        },
        required: ['nodeId'],
      },
      execute: wrap('toggle_node', (args) => {
        const nodeId = typeof args.nodeId === 'string' ? args.nodeId : '';
        const enabled = typeof args.enabled === 'boolean' ? args.enabled : undefined;
        return handlers.toggleNode(nodeId, enabled);
      }),
    },
    {
      name: 'run_pipeline_trace',
      description:
        'Run an animated dry-run trace through the visual hook chain and return per-hop latencies and permission decisions.',
      inputSchema: {
        type: 'object',
        properties: {
          toolName: { type: 'string' },
          payload: { type: 'string' },
        },
      },
      execute: wrap('run_pipeline_trace', (args) => {
        return handlers.runPipelineTrace({
          toolName: typeof args.toolName === 'string' ? args.toolName : undefined,
          payload: typeof args.payload === 'string' ? args.payload : undefined,
        });
      }),
    },
    {
      name: 'export_plugin_bundle',
      description:
        'Serialize and return the full Agent Plugins 1.1 package (plugin.json, hooks/hooks.json, skills/*/SKILL.md, mcp.json).',
      inputSchema: {
        type: 'object',
        properties: {},
      },
      execute: wrap('export_plugin_bundle', () => handlers.exportPluginBundle()),
    },
  ];

  const cleanups: Array<() => void> = [];
  let nativeApiDetected = false;

  if (typeof navigator !== 'undefined') {
    const nav = navigator as Navigator & { modelContext?: NavigatorModelContext };
    const mc = nav.modelContext;
    if (mc && typeof mc === 'object') {
      nativeApiDetected =
        typeof mc.registerTool === 'function' || typeof mc.provideContext === 'function';
      if (typeof mc.registerTool === 'function') {
        for (const tool of tools) {
          try {
            const dispose = mc.registerTool(tool);
            if (typeof dispose === 'function') {
              cleanups.push(dispose);
            } else if (typeof mc.unregisterTool === 'function') {
              cleanups.push(() => mc.unregisterTool?.(tool.name));
            }
          } catch {
            // Ignore host-specific registration constraints
          }
        }
      } else if (typeof mc.provideContext === 'function') {
        try {
          mc.provideContext({ tools });
          cleanups.push(() => mc.clearContext?.());
        } catch {
          // Ignore host-specific constraints
        }
      }
      mc.__hookCanvasTools = tools;
    } else {
      // Expose a spec-compatible read-only surface when browser lacks native WebMCP
      try {
        Object.defineProperty(nav, 'modelContext', {
          configurable: true,
          value: {
            tools,
            __hookCanvasTools: tools,
            invokeTool: async (name: string, args?: Record<string, unknown>) => {
              const found = tools.find((t) => t.name === name);
              if (!found) throw new Error(`Unknown tool: ${name}`);
              return await found.execute(args ?? {});
            },
          },
        });
      } catch {
        // Non-configurable navigator fallback
      }
    }
  }

  return {
    tools,
    nativeApiDetected,
    invokeLocal: async (name: string, args?: Record<string, unknown>) => {
      const found = tools.find((t) => t.name === name);
      if (!found) throw new Error(`Unknown UI SDK tool: ${name}`);
      return await found.execute(args ?? {});
    },
    cleanup: () => {
      for (const fn of cleanups) {
        try {
          fn();
        } catch {
          // ignore cleanup errors
        }
      }
    },
  };
}
