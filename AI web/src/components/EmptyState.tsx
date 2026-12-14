import type { ReactNode } from 'react';
import { FolderOpen } from 'lucide-react';

interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: ReactNode;
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
  icon,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-[#2A2A2A] bg-[#1A1A1A] px-6 py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#303030] bg-[#222222] text-[#FFC93C]">
        {icon || <FolderOpen className="h-6 w-6" />}
      </div>
      <h3 className="mt-4 font-display text-lg font-semibold text-[#F5F5F5]">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-[#A3A3A3]">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#FFC93C] px-4 py-2 text-sm font-semibold text-[#0D0D0D] shadow-[0_0_20px_rgba(255,201,60,0.18)] transition-colors hover:bg-[#FFD60A] whitespace-nowrap shrink-0"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
