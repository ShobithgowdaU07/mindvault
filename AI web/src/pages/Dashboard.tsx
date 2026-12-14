import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowRight,
  BarChart3,
  Box,
  Database,
  Files,
  GitBranch,
  MessageSquare,
  RefreshCw,
  Search,
  UploadCloud,
} from 'lucide-react';
import { kbApi, qaApi } from '../api/client';
import type { AnalyticsDataResponse, KBStats, QuestionHistoryItem } from '../types';
import { TopBar } from '../components/TopBar';
import { StatTile } from '../components/StatTile';
import { FactBadge } from '../components/FactBadge';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { EmptyState } from '../components/EmptyState';
import { SymbolicPipelineGraphic } from '../components/SymbolicPipelineGraphic';
import { SuggestedQuestions } from '../components/SuggestedQuestions';

export default function Dashboard() {
  const navigate = useNavigate();
  const [stats, setStats] = useState<KBStats | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsDataResponse | null>(null);
  const [recentQuestions, setRecentQuestions] = useState<QuestionHistoryItem[]>([]);
  const [quickQuery, setQuickQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [kbStats, history, analyticsRes] = await Promise.all([
        kbApi.getStats(),
        qaApi.history(),
        kbApi.getAnalytics().catch(() => null),
      ]);
      setStats(kbStats);
      setRecentQuestions(history.slice(0, 6));
      setAnalytics(analyticsRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load overview data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function handleQuickSearch(e: FormEvent) {
    e.preventDefault();
    const q = quickQuery.trim();
    if (!q) return;
    navigate(`/kb?tab=search&q=${encodeURIComponent(q)}`);
  }

  const extractedPct =
    stats && stats.total_facts > 0
      ? Math.round((stats.extracted_facts / stats.total_facts) * 100)
      : 0;
  const inferredPct = stats && stats.total_facts > 0 ? 100 - extractedPct : 0;

  return (
    <div className="min-h-screen">
      <TopBar
        title="Overview"
        subtitle="Turn Documents Into Discoverable Intelligence — deterministic symbolic extraction, 3D graph, and verified Q&A"
        action={
          <form onSubmit={handleQuickSearch} className="relative hidden sm:block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#A3A3AD]" />
            <input
              type="text"
              value={quickQuery}
              onChange={(e) => setQuickQuery(e.target.value)}
              placeholder="Search KB keywords..."
              aria-label="Quick search knowledge base"
              className="w-52 rounded-xl border border-[#28282F] bg-[#161619] py-1.5 pl-8 pr-3 text-xs text-[#F5F5F5] placeholder-[#A3A3AD] transition-all focus:w-64 focus:border-[#FFC93C] focus:outline-none"
            />
          </form>
        }
        primaryCtaLabel="Ask COGNIFY"
        primaryCtaTo="/qa"
      />

      <main className="mx-auto max-w-[82rem] space-y-8 p-6">
        {loading ? (
          <LoadingSkeleton variant="stats" />
        ) : error ? (
          <div className="rounded-2xl border border-red-500/35 bg-[#161619] p-6 text-sm text-red-400">
            <p>{error}</p>
            <button
              type="button"
              onClick={loadData}
              className="mt-3 inline-flex items-center gap-2 rounded-lg bg-[#202026] px-3.5 py-2 text-xs font-medium text-[#F5F5F5] hover:bg-[#2A2A32]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        ) : stats ? (
          <>
            <section className="kv-overview-hero relative isolate overflow-hidden border-y border-[#252B43] py-7 sm:py-9">
              <div aria-hidden="true" className="kv-hero-grid absolute inset-0 -z-10" />
              <div aria-hidden="true" className="kv-hero-orbit absolute -right-16 -top-24 h-72 w-72 rounded-full" />
              <div className="relative grid items-end gap-8 lg:grid-cols-[minmax(0,1fr)_19rem]">
                <div className="min-w-0">
                  <div className="flex items-center gap-3 text-[10px] font-bold uppercase tracking-[0.24em] text-[#67E8F9]">
                    <span className="kv-live-mark" />
                    Vault console / {stats.documents_count} sources online
                  </div>
                  <h2 className="mt-4 max-w-3xl font-display text-3xl font-bold leading-[1.05] text-[#F5F7FF] sm:text-5xl">
                    Knowledge,<br />
                    <span className="text-[#67E8F9]">traceable by design.</span>
                  </h2>
                  <p className="mt-4 max-w-xl text-sm leading-7 text-[#A3A3AD]">
                    Extract facts, inspect every deduction, and move from document to answer without losing the chain of evidence.
                  </p>
                </div>

                <div className="kv-command-panel grid grid-cols-2 gap-px overflow-hidden border border-[#252B43] bg-[#252B43]">
                  <div className="bg-[#0E1324] p-4">
                    <div className="text-[9px] font-bold uppercase tracking-[0.18em] text-[#747D78]">Coverage</div>
                    <div className="mt-2 font-mono text-2xl font-semibold text-[#F5F7FF]">{stats.entities_count}</div>
                    <div className="mt-1 text-[10px] text-[#A3A3AD]">indexed entities</div>
                  </div>
                  <div className="bg-[#0E1324] p-4">
                    <div className="text-[9px] font-bold uppercase tracking-[0.18em] text-[#747D78]">Evidence</div>
                    <div className="mt-2 font-mono text-2xl font-semibold text-[#C4B5FD]">{stats.total_facts}</div>
                    <div className="mt-1 text-[10px] text-[#A3A3AD]">linked facts</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/qa')}
                    className="col-span-2 flex items-center justify-between bg-[#67E8F9] px-4 py-3 text-xs font-bold text-[#071019] hover:bg-[#A5F3FC]"
                  >
                    <span className="flex items-center gap-2"><span className="font-mono text-[9px]">&gt;_</span> Open reasoning console</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </section>

            <section className="grid gap-px overflow-hidden border border-[#252B43] bg-[#252B43] md:grid-cols-[minmax(0,1fr)_16rem]" aria-label="Vault provenance and activity">
              <div className="bg-[#111526] p-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="text-[9px] font-bold uppercase tracking-[0.22em] text-[#747D78]">Evidence balance</div>
                    <h2 className="mt-1 font-display text-sm font-semibold text-[#F5F7FF]">Fact provenance composition</h2>
                  </div>
                  <div className="flex gap-5 font-mono text-[10px]">
                    <span className="text-[#67E8F9]">EXTRACT {extractedPct}%</span>
                    <span className="text-[#C4B5FD]">INFER {inferredPct}%</span>
                  </div>
                </div>
                <div className="mt-5 flex h-2 overflow-hidden bg-[#252B43]">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${extractedPct}%` }}
                    transition={{ duration: 0.7, ease: 'easeOut' }}
                    className="bg-[#67E8F9]"
                  />
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${inferredPct}%` }}
                    transition={{ duration: 0.7, delay: 0.12, ease: 'easeOut' }}
                    className="kv-provenance-track"
                  />
                </div>
                <div className="kv-signal-line mt-4 h-px opacity-70" />
              </div>

              <div className="flex min-h-28 items-center bg-[#0E1324] px-5 py-4">
                <div className="min-w-0">
                  <div className="text-[9px] font-bold uppercase tracking-[0.22em] text-[#747D78]">Strongest signal</div>
                  {analytics?.top_entities?.[0] ? (
                    <Link
                      to={`/graph?focus=${encodeURIComponent(analytics.top_entities[0].name)}`}
                      className="mt-2 block min-w-0"
                    >
                      <div className="truncate font-display text-sm font-semibold text-[#F5F7FF]">{analytics.top_entities[0].name}</div>
                      <div className="mt-1 font-mono text-[10px] text-[#67E8F9]">{analytics.top_entities[0].fact_count} CONNECTIONS ↗</div>
                    </Link>
                  ) : (
                    <div className="mt-2 text-xs text-[#A3A3AD]">No graph signals yet</div>
                  )}
                </div>
              </div>
            </section>

            <section className="grid grid-cols-1 gap-px overflow-hidden border border-[#252B43] bg-[#252B43] xl:grid-cols-[minmax(0,1fr)_15rem]" aria-label="Knowledge system overview">
              <div className="min-w-0 bg-[#111526] p-4 sm:p-5">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <div className="text-[9px] font-bold uppercase tracking-[0.22em] text-[#747D78]">Processing spine</div>
                    <h2 className="mt-1 font-display text-sm font-semibold text-[#F5F7FF]">Document intelligence pipeline</h2>
                  </div>
                  <span className="font-mono text-[9px] text-[#34D399]">● READY</span>
                </div>
                <SymbolicPipelineGraphic
                  documentsCount={stats.documents_count}
                  factsCount={stats.total_facts}
                  rulesCount={stats.rules_count}
                  inferredCount={stats.inferred_facts}
                />
              </div>
              <aside className="flex flex-col justify-between bg-[#0E1324] p-5">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[9px] font-bold uppercase tracking-[0.22em] text-[#747D78]">Vault state</span>
                    <span className="h-2 w-2 rounded-full bg-[#34D399] shadow-[0_0_12px_rgba(52,211,153,.75)]" />
                  </div>
                  <div className="mt-5 space-y-4">
                    <div className="flex items-end justify-between border-b border-[#252B43] pb-3">
                      <span className="text-xs text-[#A3A3AD]">Entities</span>
                      <span className="font-mono text-xl text-[#F5F7FF]">{stats.entities_count}</span>
                    </div>
                    <div className="flex items-end justify-between border-b border-[#252B43] pb-3">
                      <span className="text-xs text-[#A3A3AD]">Rules</span>
                      <span className="font-mono text-xl text-[#C4B5FD]">{stats.rules_count}</span>
                    </div>
                    <div className="flex items-end justify-between border-b border-[#252B43] pb-3">
                      <span className="text-xs text-[#A3A3AD]">Firings</span>
                      <span className="font-mono text-xl text-[#67E8F9]">{stats.rules_fired_count}</span>
                    </div>
                  </div>
                </div>
                <Link to="/methodology" className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-[#67E8F9]">
                  Engine protocol <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </aside>
            </section>

            {/* Overview Instrument Strip */}
            <section aria-label="Knowledge Base metrics">
              <div className="grid grid-cols-2 gap-px overflow-hidden border border-[#252B43] bg-[#252B43] lg:grid-cols-5">
                {[
                  { label: 'Sources', value: stats.documents_count, code: 'SRC', icon: Files },
                  { label: 'Entities', value: stats.entities_count, code: 'ENT', icon: Database },
                  { label: 'Knowledge facts', value: stats.total_facts, code: 'KBF', icon: GitBranch },
                  { label: 'Deductions', value: stats.inferred_facts, code: 'INF', icon: Box },
                  { label: 'Rule firings', value: stats.rules_fired_count, code: 'RUL', icon: MessageSquare },
                ].map((item, index) => {
                  const Icon = item.icon;
                  return (
                    <motion.div
                      key={item.code}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.28, delay: index * 0.04 }}
                      className="relative min-h-28 bg-[#111526] p-4"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[9px] text-[#747D78]">{item.code} / 0{index + 1}</span>
                        <Icon className="h-3.5 w-3.5 text-[#67E8F9]" />
                      </div>
                      <div className="mt-4 font-mono text-2xl font-semibold text-[#F5F7FF] tabular-nums">{item.value}</div>
                      <div className="mt-1 text-[10px] text-[#A3A3AD]">{item.label}</div>
                    </motion.div>
                  );
                })}
              </div>
            </section>

            {/* Provenance + Entity Distribution Row */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <motion.section
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: 0.12 }}
                className="rounded-2xl border border-[#28282F] bg-[#161619] p-5 lg:col-span-7"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-base font-semibold text-[#F5F5F5]">
                      Fact Provenance Split
                    </h2>
                    <p className="mt-0.5 text-xs text-[#A3A3AD]">
                      Direct rule-template extraction versus forward-chained deductions
                    </p>
                  </div>
                  <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
                    <span className="text-[#FFC93C]">
                      Extracted: {stats.extracted_facts} ({extractedPct}%)
                    </span>
                    <span className="text-[#34D399]">
                      Inferred: {stats.inferred_facts} ({inferredPct}%)
                    </span>
                  </div>
                </div>
                <div className="mt-4 flex h-3 w-full overflow-hidden rounded-full bg-[#24242A]">
                  {stats.total_facts > 0 && (
                    <>
                      <motion.div
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: 1 }}
                        transition={{ duration: 0.65, ease: 'easeOut' }}
                        style={{ width: `${extractedPct}%`, transformOrigin: 'left' }}
                        className="bg-[#FFC93C]"
                        title={`Extracted: ${stats.extracted_facts}`}
                      />
                      <motion.div
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: 1 }}
                        transition={{ duration: 0.65, delay: 0.1, ease: 'easeOut' }}
                        style={{ width: `${inferredPct}%`, transformOrigin: 'left' }}
                        className="bg-[#2ECC71]"
                        title={`Inferred: ${stats.inferred_facts}`}
                      />
                    </>
                  )}
                </div>

                {analytics && analytics.top_entities.length > 0 && (
                  <div className="mt-5 border-t border-[#24242A] pt-4">
                    <div className="text-xs font-medium text-[#A3A3AD]">
                      Most Connected Entities in Knowledge Graph
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {analytics.top_entities.slice(0, 6).map((ent) => (
                        <Link
                          key={`${ent.name}-${ent.document_filename}`}
                          to={`/graph?focus=${encodeURIComponent(ent.name)}`}
                          className="inline-flex items-center gap-2 rounded-lg border border-[#2D2D36] bg-[#111114] px-2.5 py-1.5 text-xs text-[#F5F5F5] hover:border-[#FFC93C]/50 hover:text-[#FFC93C]"
                        >
                          <span>{ent.name}</span>
                          <span className="font-mono text-[11px] text-[#A3A3AD] tabular-nums">
                            {ent.fact_count}
                          </span>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </motion.section>

              <section className="rounded-2xl border border-[#28282F] bg-[#161619] p-5 lg:col-span-5">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-semibold text-[#F5F5F5]">
                    Entity Categories
                  </h2>
                  <Link to="/analytics" className="text-xs font-medium text-[#FFC93C] hover:underline">
                    Full Analytics -&gt;
                  </Link>
                </div>
                <div className="mt-4 space-y-2.5">
                  {(analytics?.entities_by_type || []).slice(0, 5).map((item) => {
                    const max = Math.max(
                      1,
                      ...(analytics?.entities_by_type || []).map((x) => x.count),
                    );
                    const pct = Math.round((item.count / max) * 100);
                    return (
                      <div key={item.entity_type} className="space-y-1 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="capitalize text-[#D4D4D8]">{item.entity_type}</span>
                          <span className="font-mono text-[#F5F5F5] tabular-nums">{item.count}</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#24242A]">
                          <div
                            style={{ width: `${pct}%` }}
                            className="h-full rounded-full bg-[#FFC93C]"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>

            {/* Questions You Can Ask Quick-Launch */}
            <SuggestedQuestions
              limit={6}
              title="Questions You Can Ask"
              subtitle="Verified questions generated across your indexed documents — click any card to inspect the answer"
              onSelectQuestion={(q, item) =>
                navigate(`/qa?docId=${item.document_id}&q=${encodeURIComponent(q)}`)
              }
            />

            {/* Quick Navigation Modules */}
            <section aria-label="Workspace modules">
              <div className="flex items-end justify-between border-b border-[#252B43] pb-3">
                <div>
                  <div className="text-[9px] font-bold uppercase tracking-[0.22em] text-[#747D78]">Navigation</div>
                  <h2 className="mt-1 font-display text-lg font-semibold text-[#F5F5F5]">
                    Intelligence workspaces
                  </h2>
                </div>
                <span className="hidden font-mono text-[10px] text-[#747D78] sm:block">04 / ACTIVE MODULES</span>
              </div>
              <div className="mt-4 grid grid-cols-1 gap-px overflow-hidden border border-[#252B43] bg-[#252B43] sm:grid-cols-2 lg:grid-cols-4">
                {[
                  {
                    to: '/graph',
                    title: '3D Knowledge Graph',
                    desc: 'Interactive Three.js entity & rule graph with tree and neighborhood explorers.',
                    icon: Box,
                    color: '#FFC93C',
                  },
                  {
                    to: '/upload',
                    title: 'Upload Document',
                    desc: 'Ingest PDF, DOCX, TXT, or pasted prose with live pipeline tracking.',
                    icon: UploadCloud,
                    color: '#60A5FA',
                  },
                  {
                    to: '/inference',
                    title: 'Reasoning Lab',
                    desc: 'Inspect forward chaining, backward proof trees, and worked rule deductions.',
                    icon: GitBranch,
                    color: '#2ECC71',
                  },
                  {
                    to: '/analytics',
                    title: 'Analytics',
                    desc: 'Inspect real Knowledge Base growth, rule firings, and question coverage.',
                    icon: BarChart3,
                    color: '#FB923C',
                  },
                ].map((mod, idx) => {
                  const Icon = mod.icon;
                  return (
                    <motion.div
                      key={mod.to}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.28, delay: 0.12 + idx * 0.05 }}
                      whileHover={{ y: -2 }}
                    >
                      <Link
                        to={mod.to}
                        className="group flex h-full flex-col justify-between bg-[#111526] p-5 transition-colors hover:bg-[#171C31]"
                      >
                        <div>
                          <span
                            className="inline-flex h-10 w-10 items-center justify-center border border-[#303754] bg-[#080B14]"
                            style={{ color: mod.color }}
                          >
                            <Icon className="h-4.5 w-4.5" />
                          </span>
                          <h3 className="mt-3 font-display text-sm font-semibold text-[#F5F5F5]">
                            {mod.title}
                          </h3>
                          <p className="mt-1 text-xs leading-relaxed text-[#A3A3AD]">
                            {mod.desc}
                          </p>
                        </div>
                        <div className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-[#FFC93C] opacity-85 transition-transform group-hover:translate-x-0.5 group-hover:opacity-100">
                          Open <ArrowRight className="h-3.5 w-3.5" />
                        </div>
                      </Link>
                    </motion.div>
                  );
                })}
              </div>
            </section>

            {/* Recent Questions */}
            <section>
              <div className="flex items-end justify-between gap-4 border-b border-[#252B43] pb-3">
                <div>
                  <div className="text-[9px] font-bold uppercase tracking-[0.22em] text-[#747D78]">Activity</div>
                  <h2 className="mt-1 font-display text-lg font-semibold text-[#F5F5F5]">
                    Recent questions
                  </h2>
                </div>
                <Link
                  to="/qa"
                  className="text-xs font-medium text-[#67E8F9] hover:underline"
                >
                  Ask COGNIFY
                </Link>
              </div>

              <div className="mt-4">
                {recentQuestions.length === 0 ? (
                  <EmptyState
                    title="No questions asked yet"
                    description="Ask a natural-language question to verify extracted facts and multi-hop rule deductions."
                    actionLabel="Ask COGNIFY"
                    onAction={() => navigate('/qa')}
                  />
                ) : (
                  <div className="overflow-hidden border border-[#252B43] bg-[#111526]">
                    {recentQuestions.map((q, index) => (
                      <div
                        key={q.id}
                        className="grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-3 border-b border-[#252B43] px-4 py-4 last:border-b-0 transition-colors hover:bg-[#171C31]"
                      >
                        <div className="font-mono text-[10px] text-[#747D78]">{String(index + 1).padStart(2, '0')}</div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <FactBadge origin={q.answer_origin} compact />
                            <span className="font-mono text-xs text-[#A3A3AD]">
                              {q.classified_type}
                            </span>
                            <span className="text-sm font-medium text-[#F5F5F5]">
                              {q.question_text}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-[#A3A3AD] truncate">
                            {q.answer_text}
                          </p>
                        </div>

                        {q.answer_origin === 'inferred' ? (
                          <Link
                            to={`/inference?questionId=${q.id}`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#2ECC71]/35 bg-[#2ECC71]/10 px-3 py-1.5 text-xs font-medium text-[#34D399] hover:bg-[#2ECC71]/20 whitespace-nowrap shrink-0"
                          >
                            <GitBranch className="h-3.5 w-3.5" />
                            View Proof
                          </Link>
                        ) : (
                          <Link
                            to="/qa"
                            className="text-xs font-medium text-[#A3A3AD] hover:text-[#F5F5F5] whitespace-nowrap shrink-0"
                          >
                            Inspect in Q&amp;A
                          </Link>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </>
        ) : null}
      </main>
    </div>
  );
}
