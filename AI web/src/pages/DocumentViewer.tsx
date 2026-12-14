import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Box, ChevronLeft, ChevronRight, FileText, RefreshCw } from 'lucide-react';
import { documentsApi, kbApi } from '../api/client';
import type {
  DocumentSummary,
  EnrichedFact,
  EntityWithFrame,
  TextSegmentWithFacts,
} from '../types';
import { TopBar } from '../components/TopBar';
import { FactBadge } from '../components/FactBadge';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { EmptyState } from '../components/EmptyState';
import { SuggestedQuestions } from '../components/SuggestedQuestions';

export default function DocumentViewer() {
  const { id } = useParams<{ id?: string }>();
  const navigate = useNavigate();

  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [activeDocId, setActiveDocId] = useState<number | null>(id ? Number(id) : null);
  const [activeDoc, setActiveDoc] = useState<DocumentSummary | null>(null);
  const [segments, setSegments] = useState<TextSegmentWithFacts[]>([]);
  const [entities, setEntities] = useState<EntityWithFrame[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [selectedSegment, setSelectedSegment] = useState<TextSegmentWithFacts | null>(null);
  const [selectedFact, setSelectedFact] = useState<EnrichedFact | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDocumentList = useCallback(async () => {
    const list = await documentsApi.list();
    setDocuments(list);
    if (!id && list.length > 0 && !activeDocId) {
      setActiveDocId(list[0].id);
    }
  }, [id, activeDocId]);

  const loadDocumentData = useCallback(async (docId: number, pageNum: number) => {
    setLoading(true);
    setError(null);
    try {
      const [segRes, entRes] = await Promise.all([
        documentsApi.getSegments(docId, pageNum, 50),
        kbApi.listEntities(docId),
      ]);
      setActiveDoc(segRes.document);
      setSegments(segRes.items);
      setTotalPages(segRes.total_pages);
      setEntities(entRes);

      const firstWithFact = segRes.items.find((s) => s.facts.length > 0) || null;
      setSelectedSegment(firstWithFact);
      setSelectedFact(firstWithFact?.facts[0] || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load document text.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDocumentList().catch(() => {});
  }, [loadDocumentList]);

  useEffect(() => {
    if (id) {
      setActiveDocId(Number(id));
      setPage(1);
    }
  }, [id]);

  useEffect(() => {
    if (activeDocId) {
      loadDocumentData(activeDocId, page);
    } else if (documents.length === 0) {
      setLoading(false);
    }
  }, [activeDocId, page, documents.length, loadDocumentData]);

  const groupedByPage = segments.reduce<Record<number, TextSegmentWithFacts[]>>(
    (acc, seg) => {
      acc[seg.page_number] = acc[seg.page_number] || [];
      acc[seg.page_number].push(seg);
      return acc;
    },
    {},
  );

  const relatedEntityFrame = selectedFact
    ? entities.find(
        (e) =>
          e.name.toLowerCase() === selectedFact.subject_name.toLowerCase(),
      ) || null
    : null;

  return (
    <div className="min-h-screen">
      <TopBar
        title="Document Viewer"
        subtitle="Inspect segmented sentences, extracted triples, entity frames, and grounded question suggestions"
        action={
          documents.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Select document to view"
                value={activeDocId || ''}
                onChange={(e) => {
                  const nextId = Number(e.target.value);
                  setActiveDocId(nextId);
                  setPage(1);
                  navigate(`/viewer/${nextId}`);
                }}
                className="rounded-xl border border-[#2A2A2A] bg-[#1A1A1A] px-3 py-2 text-xs font-medium text-[#F5F5F5] focus:border-[#FFC93C] focus:outline-none"
              >
                {documents.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.filename}
                  </option>
                ))}
              </select>
              {activeDocId && (
                <Link
                  to={`/graph?doc=${activeDocId}`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#FFC93C]/40 bg-[#FFC93C]/12 px-3 py-2 text-xs font-semibold text-[#FFC93C] hover:bg-[#FFC93C]/20 whitespace-nowrap"
                >
                  <Box className="h-3.5 w-3.5" />
                  Explore in 3D Graph
                </Link>
              )}
            </div>
          ) : null
        }
      />

      <main className="mx-auto max-w-6xl space-y-6 p-6">
        {loading ? (
          <LoadingSkeleton rows={5} variant="table" />
        ) : error ? (
          <div className="rounded-xl border border-red-500/35 bg-[#1A1A1A] p-6 text-sm text-red-400">
            <p>{error}</p>
            <button
              type="button"
              onClick={() => activeDocId && loadDocumentData(activeDocId, page)}
              className="mt-3 inline-flex items-center gap-2 rounded-lg bg-[#222222] px-3.5 py-2 text-xs font-medium text-[#F5F5F5]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        ) : !activeDoc ? (
          <EmptyState
            title="No document selected"
            description="Upload a document first to inspect its segmented sentences and extracted facts."
            actionLabel="Upload Document"
            onAction={() => navigate('/upload')}
          />
        ) : (
          <>
            <SuggestedQuestions
              documentId={activeDoc.id}
              title="Questions You Can Ask"
              subtitle={`Suggested queries verified against ${activeDoc.filename}`}
              compact
              onSelectQuestion={(q) =>
                navigate(`/qa?docId=${activeDoc.id}&q=${encodeURIComponent(q)}`)
              }
            />

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Left Column: Annotated Document Text */}
              <section className="space-y-4 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#2A2A2A] bg-[#1A1A1A] px-5 py-3.5">
                  <div className="text-xs text-[#A3A3A3] tabular-nums">
                    <span className="font-semibold text-[#F5F5F5]">{activeDoc.filename}</span>
                    {' · '}
                    <span className="uppercase">{activeDoc.file_type}</span>
                    {' · '}
                    <span>{segments.length} segments shown</span>
                  </div>

                  {totalPages > 1 && (
                    <div className="flex items-center gap-2 text-xs tabular-nums">
                      <button
                        type="button"
                        disabled={page <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        aria-label="Previous segment page"
                        className="rounded-lg border border-[#303030] bg-[#222222] p-1.5 text-[#F5F5F5] disabled:opacity-40"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <span className="text-[#A3A3A3]">
                        {page} / {totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={page >= totalPages}
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        aria-label="Next segment page"
                        className="rounded-lg border border-[#303030] bg-[#222222] p-1.5 text-[#F5F5F5] disabled:opacity-40"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>

                {Object.entries(groupedByPage).map(([pageNum, segs]) => (
                  <div
                    key={pageNum}
                    className="rounded-2xl border border-[#2A2A2A] bg-[#1A1A1A] p-6"
                  >
                    <div className="mb-4 flex items-center justify-between border-b border-[#242424] pb-2.5 text-xs font-mono text-[#A3A3A3]">
                      <span>Page {pageNum}</span>
                      <span className="tabular-nums">
                        {segs.filter((s) => s.facts.length > 0).length} fact-bearing sentences
                      </span>
                    </div>

                    <div className="space-y-3 text-sm leading-relaxed text-[#F5F5F5]">
                      {segs.map((seg) => {
                        const hasFacts = seg.facts.length > 0;
                        const isSelected = selectedSegment?.id === seg.id;

                        if (!hasFacts) {
                          return (
                            <p key={seg.id} className="text-[#A3A3A3]">
                              {seg.text}
                            </p>
                          );
                        }

                        return (
                          <button
                            key={seg.id}
                            type="button"
                            onClick={() => {
                              setSelectedSegment(seg);
                              setSelectedFact(seg.facts[0]);
                            }}
                            className={`block w-full rounded-lg px-3 py-2 text-left transition-colors ${
                              isSelected
                                ? 'border border-[#FFC93C] bg-[#FFC93C]/15 text-[#F5F5F5]'
                                : 'border border-transparent bg-[#FFC93C]/7 text-[#F5F5F5] hover:border-[#FFC93C]/40 hover:bg-[#FFC93C]/12'
                            }`}
                          >
                            <span>{seg.text}</span>
                            <span className="ml-2 font-mono text-[11px] text-[#FFC93C]">
                              [{seg.facts.length} {seg.facts.length === 1 ? 'triple' : 'triples'}]
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </section>

              {/* Right Column: Fact Triple & Entity Frame Inspector */}
              <aside className="lg:col-span-5">
                <div className="sticky top-24 space-y-4">
                  <div className="rounded-2xl border border-[#2A2A2A] bg-[#1A1A1A] p-5">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-display text-sm font-semibold text-[#F5F5F5]">
                        Extracted Fact Inspector
                      </h2>
                      {selectedFact && <FactBadge origin={selectedFact.origin} compact />}
                    </div>

                    {selectedSegment && selectedSegment.facts.length > 0 ? (
                      <div className="mt-4 space-y-4">
                        <div className="rounded-lg bg-[#141414] p-3 text-xs text-[#A3A3A3]">
                          <div className="flex items-center gap-1.5 font-mono text-[#FFC93C]">
                            <FileText className="h-3.5 w-3.5" />
                            Page {selectedSegment.page_number} · Paragraph{' '}
                            {selectedSegment.paragraph_index + 1}
                          </div>
                          <p className="mt-1.5 text-[#F5F5F5] italic">
                            &ldquo;{selectedSegment.text}&rdquo;
                          </p>
                        </div>

                        <div className="space-y-2">
                          {selectedSegment.facts.map((fact) => (
                            <button
                              key={fact.id}
                              type="button"
                              onClick={() => setSelectedFact(fact)}
                              className={`w-full rounded-xl border p-3 text-left transition-colors ${
                                selectedFact?.id === fact.id
                                  ? 'border-[#FFC93C] bg-[#222222]'
                                  : 'border-[#2A2A2A] bg-[#161616] hover:border-[#3A3A3A]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-xs text-[#F5F5F5] break-words">
                                  ({fact.subject_name}, {fact.predicate}, {fact.object_name})
                                </span>
                                <FactBadge origin={fact.origin} compact />
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <p className="mt-3 text-xs text-[#A3A3A3]">
                        Click any highlighted sentence on the left to view its extracted triples.
                      </p>
                    )}
                  </div>

                  {/* Entity Frame Card */}
                  {relatedEntityFrame && (
                    <div className="rounded-2xl border border-[#2A2A2A] bg-[#1A1A1A] p-5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display text-sm font-semibold text-[#F5F5F5]">
                          Entity Frame: {relatedEntityFrame.name}
                        </h3>
                        <Link
                          to={`/graph?focus=${encodeURIComponent(relatedEntityFrame.name)}&doc=${activeDoc.id}`}
                          className="font-mono text-xs text-[#FFC93C] hover:underline"
                        >
                          Focus in 3D -&gt;
                        </Link>
                      </div>

                      <dl className="mt-4 space-y-2.5 text-xs">
                        {Object.entries(relatedEntityFrame.frame).map(([slot, values]) => (
                          <div
                            key={slot}
                            className="flex items-start justify-between gap-3 border-b border-[#242424] pb-2 last:border-b-0 last:pb-0"
                          >
                            <dt className="font-mono text-[#A3A3AD] shrink-0">{slot}</dt>
                            <dd className="text-right font-medium text-[#F5F5F5]">
                              {values.join(', ')}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  )}
                </div>
              </aside>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
