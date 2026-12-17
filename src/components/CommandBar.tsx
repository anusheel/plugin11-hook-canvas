import { useEffect, useRef } from 'react';
import { ArrowRight, Command, Loader2, Sparkles } from 'lucide-react';
import { Button } from './ui/button.tsx';
import { BLUEPRINTS, type PipelineGraph } from '../lib/canvas-engine.ts';

interface CommandBarProps {
  prompt: string;
  onPromptChange: (val: string) => void;
  onCompose: (prompt: string) => void;
  isComposing: boolean;
  activeBlueprintId: string | null;
  onSelectBlueprint: (bp: PipelineGraph) => void;
}

const PRESET_BLUEPRINTS: { id: string; label: string }[] = [
  { id: 'bp-soc2-coding', label: 'SOC2 Guardrail' },
  { id: 'bp-pr-review', label: 'PR Auto-Test' },
  { id: 'bp-zero-trust-db', label: 'Zero-Trust DB' },
];

export function CommandBar({
  prompt,
  onPromptChange,
  onCompose,
  isComposing,
  activeBlueprintId,
  onSelectBlueprint,
}: CommandBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || isComposing) return;
    onCompose(prompt.trim());
  };

  return (
    <div className="mx-auto mt-7 w-full max-w-2xl">
      {/* Single Clean Prompt Bar */}
      <form
        onSubmit={handleSubmit}
        className="relative flex items-center gap-2 rounded-2xl border border-zinc-200/90 bg-white p-1.5 pl-4 shadow-[0_2px_10px_rgba(9,9,11,0.03)] transition-all focus-within:border-zinc-900 focus-within:shadow-[0_0_0_4px_rgba(9,9,11,0.05)] overflow-hidden"
      >
        {isComposing && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] overflow-hidden bg-zinc-100">
            <div className="h-full w-1/2 bg-zinc-900 animate-shimmer" />
          </div>
        )}

        <Sparkles className="h-4 w-4 text-zinc-400 shrink-0" />

        <input
          ref={inputRef}
          type="text"
          value={prompt}
          onChange={(e) => onPromptChange(e.target.value)}
          placeholder="Describe an agent workflow (e.g., scrub AWS keys & block prod deploys)..."
          className="h-10 flex-1 bg-transparent text-[13.5px] text-zinc-950 placeholder:text-zinc-400 focus:outline-none min-w-0"
        />

        <kbd className="hidden sm:inline-flex items-center gap-0.5 rounded-md border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-400 shrink-0">
          <Command className="h-2.5 w-2.5" />K
        </kbd>

        <Button
          type="submit"
          size="lg"
          disabled={isComposing || !prompt.trim()}
          className="h-10 rounded-xl px-4 text-xs font-medium shrink-0"
        >
          {isComposing ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Building…</span>
            </>
          ) : (
            <>
              <span>Build Pipeline</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </>
          )}
        </Button>
      </form>

      {/* 3 Simple Preset Pills Underneath */}
      <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
        {PRESET_BLUEPRINTS.map((preset) => {
          const bp = BLUEPRINTS.find((b) => b.id === preset.id);
          if (!bp) return null;
          const active = activeBlueprintId === bp.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onSelectBlueprint(bp)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                active
                  ? 'bg-zinc-900 text-white shadow-xs'
                  : 'border border-zinc-200/90 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-950'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
