import { FileText, GitBranch, HelpCircle } from 'lucide-react';
import type { AnswerOrigin, FactOrigin } from '../types';

interface FactBadgeProps {
  origin: FactOrigin | AnswerOrigin;
  compact?: boolean;
}

export function FactBadge({ origin, compact = false }: FactBadgeProps) {
  if (origin === 'extracted') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-md border border-[#FFC93C]/35 bg-[#FFC93C]/12 font-mono font-semibold tracking-wide text-[#FFC93C] whitespace-nowrap shrink-0 ${
          compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]'
        }`}
      >
        <FileText className="h-3 w-3 shrink-0" aria-hidden="true" />
        EXTRACTED
      </span>
    );
  }

  if (origin === 'inferred') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-md border border-[#2ECC71]/35 bg-[#2ECC71]/12 font-mono font-semibold tracking-wide text-[#34D399] whitespace-nowrap shrink-0 ${
          compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]'
        }`}
      >
        <GitBranch className="h-3 w-3 shrink-0" aria-hidden="true" />
        INFERRED
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border border-[#404040] bg-[#222222] font-mono font-semibold tracking-wide text-[#A3A3A3] whitespace-nowrap shrink-0 ${
        compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]'
      }`}
    >
      <HelpCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
      NOT FOUND
    </span>
  );
}
