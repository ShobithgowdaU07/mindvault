import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

interface TopBarProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  primaryCtaLabel?: string;
  primaryCtaTo?: string;
}

export function TopBar({
  title,
  subtitle,
  action,
  primaryCtaLabel,
  primaryCtaTo,
}: TopBarProps) {
  return (
    <header className="kv-topbar sticky top-0 z-10 flex flex-wrap items-center justify-between gap-4 border-b border-[#24242A] px-6 py-4 backdrop-blur-md">
      <div className="min-w-0">
        <h1 className="font-display text-xl font-bold tracking-tight text-[#F5F5F5] truncate">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-0.5 text-xs text-[#A3A3AD] truncate">{subtitle}</p>
        )}
      </div>
      <div className="flex items-center gap-3 shrink-0">
        {action}
        {primaryCtaLabel && primaryCtaTo && (
          <Link
            to={primaryCtaTo}
            className="inline-flex items-center gap-2 rounded-lg border border-[#67E8F9]/30 bg-[#67E8F9] px-4 py-2 text-xs font-semibold text-[#081019] shadow-[0_8px_24px_rgba(34,211,238,.12)] transition-all hover:-translate-y-0.5 hover:bg-[#A5F3FC] whitespace-nowrap shrink-0"
          >
            {primaryCtaLabel}
          </Link>
        )}
      </div>
    </header>
  );
}
