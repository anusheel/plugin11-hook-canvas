import { ArrowUpRight, Download } from 'lucide-react';
import { Button } from './ui/button.tsx';

interface TopBarProps {
  source: 'blueprint' | 'gpu' | 'fallback';
  modelLabel?: string;
  latencyMs?: number;
  onExportClick: () => void;
}

export function TopBar({
  source,
  modelLabel,
  latencyMs,
  onExportClick,
}: TopBarProps) {
  const isGpu = source === 'gpu';
  const statusLabel = isGpu ? modelLabel || 'Live LLM' : 'Live';
  const statusTitle = isGpu
    ? `Composed live via ${modelLabel || 'Live LLM'}${latencyMs ? ` (${latencyMs}ms)` : ''}`
    : source === 'fallback'
      ? `Deterministic edge compiler${latencyMs ? ` (${latencyMs}ms)` : ''}`
      : 'Ready · Agent Plugins 1.1 runtime';

  return (
    <header className="sticky top-0 z-30 border-b border-zinc-200/70 bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
        {/* Left: Logo + Hook Canvas 1.1 + subtle @vercel 1.1 link */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#09090b] text-white shadow-xs">
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
              >
                <path d="M5 7h5a3 3 0 0 1 0 6h-1a3 3 0 0 0 0 6h10" />
                <circle cx="5" cy="7" r="2" fill="#10b981" stroke="none" />
                <circle cx="19" cy="19" r="2" fill="currentColor" stroke="none" />
              </svg>
            </div>
            <span className="text-[14px] font-semibold tracking-tight text-zinc-950">
              Hook Canvas{' '}
              <span className="font-mono text-[12px] font-medium text-zinc-400">
                1.1
              </span>
            </span>
          </div>

          <span className="hidden sm:inline-block h-3.5 w-px bg-zinc-200" />

          <a
            href="https://x.com/vercel/status/2133313310997033451"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden sm:inline-flex items-center gap-1 text-xs font-medium text-zinc-400 transition-colors hover:text-zinc-800"
          >
            <span>@vercel 1.1</span>
            <ArrowUpRight className="h-3 w-3" />
          </a>
        </div>

        {/* Right: Quiet status dot + subtle Export 1.1 button */}
        <div className="flex items-center gap-3 shrink-0">
          <div
            className="inline-flex items-center gap-1.5 text-xs text-zinc-500"
            title={statusTitle}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isGpu
                  ? 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.7)]'
                  : 'bg-emerald-500/80'
              }`}
            />
            <span className="font-medium text-zinc-600">{statusLabel}</span>
          </div>

          <Button
            size="sm"
            variant="outline"
            onClick={onExportClick}
            className="h-8 rounded-lg border-zinc-200/90 px-3 text-xs font-medium text-zinc-700 hover:text-zinc-950"
          >
            <Download className="h-3.5 w-3.5 text-zinc-500" />
            <span>Export 1.1</span>
          </Button>
        </div>
      </div>
    </header>
  );
}
