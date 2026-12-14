import type { ProductionRule, TriplePattern } from '../types';

function formatPattern(p: TriplePattern): string {
  return `(${p.subject}, ${p.predicate}, ${p.object})`;
}

export function RuleCard({ rule }: { rule: ProductionRule }) {
  return (
    <article className="rounded-xl border border-[#2A2A2A] bg-[#1A1A1A] p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-mono text-sm font-semibold text-[#FFC93C]">
          {rule.name}
        </h3>
        <span className="font-mono text-xs text-[#A3A3A3] tabular-nums">
          Priority {rule.priority}
        </span>
      </div>

      <p className="mt-2 text-sm text-[#F5F5F5]/90">{rule.description}</p>

      <div className="mt-4 space-y-2 rounded-lg bg-[#141414] p-3.5 font-mono text-xs">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="font-semibold text-[#A3A3A3]">IF</span>
          <span className="text-[#F5F5F5]">
            {rule.condition_pattern.map(formatPattern).join('  AND  ')}
          </span>
        </div>
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="font-semibold text-[#34D399]">THEN</span>
          <span className="text-[#34D399]">
            {formatPattern(rule.conclusion_pattern)}
          </span>
        </div>
      </div>
    </article>
  );
}
