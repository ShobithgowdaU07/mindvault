import type { ReactNode } from 'react';
import { motion } from 'motion/react';

interface StatTileProps {
  label: string;
  value: number | string;
  detail?: string;
  accent?: 'yellow' | 'green' | 'neutral';
  icon?: ReactNode;
  index?: number;
}

export function StatTile({
  label,
  value,
  detail,
  accent = 'neutral',
  icon,
  index = 0,
}: StatTileProps) {
  const valueColor =
    accent === 'yellow'
      ? 'text-[#67E8F9]'
      : accent === 'green'
        ? 'text-[#C4B5FD]'
        : 'text-[#F5F5F5]';

  const iconBg =
    accent === 'yellow'
      ? 'border-[#67E8F9]/25 bg-[#67E8F9]/10 text-[#67E8F9]'
      : accent === 'green'
        ? 'border-[#A78BFA]/25 bg-[#A78BFA]/10 text-[#C4B5FD]'
        : 'border-[#303754] bg-[#171C31] text-[#A3A3AD]';

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: index * 0.05 }}
      className="kv-panel relative overflow-hidden rounded-2xl border border-[#252B43] bg-[#111526] p-5 transition-all duration-300 hover:-translate-y-0.5 hover:border-[#67E8F9]/35"
    >
      <span
        aria-hidden="true"
        className={`absolute inset-x-5 top-0 h-px ${
          accent === 'yellow'
            ? 'bg-gradient-to-r from-transparent via-[#67E8F9]/70 to-transparent'
            : accent === 'green'
              ? 'bg-gradient-to-r from-transparent via-[#A78BFA]/70 to-transparent'
              : 'bg-gradient-to-r from-transparent via-[#A3A3AD]/25 to-transparent'
        }`}
      />
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium text-[#A3A3AD]">{label}</span>
        {icon && (
          <span className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border ${iconBg}`}>
            {icon}
          </span>
        )}
      </div>
      <div className={`mt-3 font-display text-3xl font-bold tabular-nums tracking-tight ${valueColor}`}>
        {value}
      </div>
      {detail && <p className="mt-1.5 text-xs text-[#A3A3AD] tabular-nums">{detail}</p>}
    </motion.div>
  );
}
