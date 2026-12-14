import { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  BarChart3,
  Box,
  Database,
  Files,
  GitBranch,
  History,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Settings,
  Sparkles,
  UploadCloud,
  X,
} from 'lucide-react';

const NAV_GROUPS = [
  {
    label: 'Workspace',
    items: [
      { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
      { to: '/documents', label: 'Documents', icon: Files },
      { to: '/upload', label: 'Add knowledge', icon: UploadCloud },
      { to: '/history', label: 'Query history', icon: History },
    ],
  },
  {
    label: 'Intelligence',
    items: [
      { to: '/qa', label: 'Ask your vault', icon: MessageSquare },
      { to: '/graph', label: 'Entity atlas', icon: Box },
      { to: '/kb', label: 'Knowledge base', icon: Database },
      { to: '/inference', label: 'Reasoning lab', icon: GitBranch },
    ],
  },
  {
    label: 'System',
    items: [
      { to: '/analytics', label: 'Analytics', icon: BarChart3 },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

export function Sidebar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  const renderNav = (idPrefix: string) => (
    <nav className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-5" aria-label="Main navigation">
      {NAV_GROUPS.map((group) => (
        <section key={group.label} aria-label={group.label}>
          <div className="mb-2 px-3 text-[9px] font-bold uppercase tracking-[0.24em] text-[#747D78]">
            {group.label}
          </div>
          <div className="flex flex-col gap-1">
      {group.items.map((item) => {
        const Icon = item.icon;
        const isActive = item.end
          ? location.pathname === item.to
          : location.pathname === item.to ||
            location.pathname.startsWith(`${item.to}/`) ||
            (item.to === '/inference' && location.pathname === '/reasoning') ||
            (item.to === '/documents' && location.pathname.startsWith('/viewer'));

        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={() => setMobileOpen(false)}
            className={`relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              isActive
                ? 'text-[#071019] font-semibold'
                : 'text-[#A3A3AD] hover:bg-[#161619] hover:text-[#F5F5F5]'
            }`}
          >
            {isActive && (
              <motion.span
                layoutId={`${idPrefix}-active-pill`}
                transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                className="absolute inset-0 overflow-hidden rounded-xl bg-[#67E8F9]"
                aria-hidden="true"
              >
                <span className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-[#4D3900]" />
              </motion.span>
            )}
            <Icon className="relative z-10 h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="relative z-10 truncate">{item.label}</span>
          </NavLink>
        );
      })}
          </div>
        </section>
      ))}
    </nav>
  );

  return (
    <>
      {/* Mobile Header Toggle */}
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-[#24242A] bg-[#0B0B0D]/95 px-4 py-3 backdrop-blur lg:hidden">
        <NavLink
          to="/"
          className="flex items-center font-display text-base font-extrabold tracking-tight text-[#F5F5F5] whitespace-nowrap shrink-0"
        >
          <span className="kv-brand-mark kv-brand-mark-mobile" aria-hidden="true"><span>C</span></span>
          COG<span className="text-[#67E8F9]">NIFY</span>
        </NavLink>
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#28282F] bg-[#161619] text-[#F5F5F5]"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/75"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-50 flex w-64 flex-col border-r border-[#24242A] bg-[#0B0B0D]">
            <div className="flex items-center justify-between border-b border-[#24242A] px-5 py-4">
              <div>
                <div className="flex items-center font-display text-lg font-extrabold tracking-tight text-[#F5F5F5]">
                  <span className="kv-brand-mark" aria-hidden="true"><span>C</span></span>
                  <span>COG<span className="text-[#67E8F9]">NIFY</span></span>
                </div>
                <div className="text-[11px] text-[#A3A3AD]">
                  Turn Documents Into Discoverable Intelligence.
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close menu"
                className="rounded-lg p-1.5 text-[#A3A3AD] hover:bg-[#161619] hover:text-[#F5F5F5]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {renderNav('mobile')}
          </aside>
        </div>
      )}

      {/* Desktop Fixed Left Sidebar */}
      <aside className="kv-sidebar hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-20 lg:flex lg:w-72 lg:flex-col lg:border-r lg:border-[#24242A]">
        <div className="border-b border-[#24242A] px-5 py-5">
          <NavLink
            to="/"
            className="flex items-center font-display text-lg font-extrabold tracking-tight text-[#F5F5F5] whitespace-nowrap"
          >
            <span className="kv-brand-mark" aria-hidden="true"><span>C</span></span>
            <span>COG<span className="text-[#67E8F9]">NIFY</span></span>
          </NavLink>
          <p className="mt-2 pl-11 text-[10px] leading-snug tracking-wide text-[#A3A3AD]">
            A deterministic intelligence studio
          </p>
        </div>
        {renderNav('desktop')}
        <div className="m-3 rounded-2xl border border-[#303754] bg-[#111526] p-3.5">
          <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.17em] text-[#A3A3AD]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#34D399] shadow-[0_0_10px_rgba(52,211,153,.75)]" />
            Engine online
          </div>
          <NavLink
            to="/qa"
            className="mt-3 flex items-center justify-between rounded-xl bg-[#67E8F9] px-3 py-2.5 text-xs font-bold text-[#071019] transition-transform hover:-translate-y-0.5"
          >
            <span className="flex items-center gap-2"><Sparkles className="h-3.5 w-3.5" /> Ask your vault</span>
            <span aria-hidden="true">↗</span>
          </NavLink>
        </div>
        <div className="border-t border-[#24242A] px-5 py-3 text-[9px] font-mono uppercase tracking-[0.14em] text-[#747D78]">
          MV / Symbolic engine v1.0
        </div>
      </aside>
    </>
  );
}
