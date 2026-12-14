import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { Box, CheckCircle2, FileText, Loader2, Type, UploadCloud } from 'lucide-react';
import { documentsApi } from '../api/client';
import { useAppStore } from '../store/AppContext';
import type {
  DocumentSummary,
  IngestionStageKey,
  SuggestedQuestionItem,
} from '../types';
import { TopBar } from '../components/TopBar';
import { SuggestedQuestions } from '../components/SuggestedQuestions';

const ALLOWED_EXTENSIONS = ['.pdf', '.docx', '.txt'];
const MAX_BYTES = 20 * 1024 * 1024;

type IngestionMode = 'file' | 'paste';

const PIPELINE_STEPS: { key: IngestionStageKey; label: string }[] = [
  { key: 'received', label: 'Document Received' },
  { key: 'text_extraction', label: 'Text Extraction' },
  { key: 'fact_identification', label: 'Fact Identification' },
  { key: 'entity_identification', label: 'Entity Identification' },
  { key: 'relationship_construction', label: 'Relationship Graph' },
  { key: 'kb_storage', label: 'KB Storage' },
  { key: 'question_suggestion_generation', label: 'Question Suggestions' },
  { key: 'ready', label: 'Ready' },
];

const QUICK_SAMPLE_STUDENT = `Ravi is a student.
Ravi studies Artificial Intelligence.
Ravi attends ABC University.
ABC University is located in Bangalore.
Ravi is in his second year.`;

const QUICK_SAMPLE_ADA = `Ada Lovelace is a mathematician.
Ada Lovelace was born in 1815 in London.
London is the capital of the United Kingdom.
The United Kingdom is located in Europe.
Ada Lovelace invented the first computer algorithm.`;

function makeJobId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `kv_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export default function Upload() {
  const navigate = useNavigate();
  const { addToast } = useAppStore();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const pollingActiveRef = useRef(false);

  const [mode, setMode] = useState<IngestionMode>('file');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [pasteTitle, setPasteTitle] = useState('');
  const [pasteText, setPasteText] = useState('');
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState<'idle' | IngestionStageKey>('idle');
  const [stageMessage, setStageMessage] = useState('');
  const [completedStages, setCompletedStages] = useState<IngestionStageKey[]>([]);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [resultDoc, setResultDoc] = useState<DocumentSummary | null>(null);
  const [suggestedQuestions, setSuggestedQuestions] = useState<SuggestedQuestionItem[]>([]);
  const [forwardStats, setForwardStats] = useState<{
    passes: number;
    inferred_count: number;
    fixpoint_reached: boolean;
  } | null>(null);

  function stopPolling() {
    pollingActiveRef.current = false;
    if (pollTimerRef.current !== null) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }

  useEffect(() => stopPolling, []);

  function startJobPolling(jobId: string) {
    stopPolling();
    pollingActiveRef.current = true;
    const poll = async () => {
      if (!pollingActiveRef.current) return;
      try {
        const status = await documentsApi.getJobStatus(jobId);
        if (!pollingActiveRef.current) return;
        setStage(status.stage);
        setProgress((prev) => Math.max(prev, status.progress));
        setStageMessage(status.message);
        setCompletedStages(status.completed_stages || []);
        if (status.stage === 'ready' || status.stage === 'error') {
          pollingActiveRef.current = false;
          pollTimerRef.current = null;
          return;
        }
      } catch {
        // The job may not be registered until the upload finishes.
      }
      if (pollingActiveRef.current) {
        pollTimerRef.current = window.setTimeout(poll, 500);
      }
    };
    pollTimerRef.current = window.setTimeout(poll, 500);
  }

  function validateAndSelectFile(file: File | null) {
    setValidationError(null);
    setResultDoc(null);
    setSuggestedQuestions([]);
    setForwardStats(null);
    setStage('idle');
    setCompletedStages([]);
    setStageMessage('');

    if (!file) {
      setSelectedFile(null);
      return;
    }

    const lower = file.name.toLowerCase();
    const validExt = ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
    if (!validExt) {
      setValidationError('Unsupported file format. Select a PDF, DOCX, or TXT file.');
      setSelectedFile(null);
      return;
    }

    if (file.size > MAX_BYTES) {
      setValidationError('File exceeds the 20 MB maximum size limit.');
      setSelectedFile(null);
      return;
    }

    if (file.size === 0) {
      setValidationError('File is empty (0 bytes).');
      setSelectedFile(null);
      return;
    }

    setSelectedFile(file);
  }

  async function handleUpload() {
    if (!selectedFile) {
      setValidationError('Please select a PDF, DOCX, or TXT file before uploading.');
      return;
    }

    const jobId = makeJobId();
    setValidationError(null);
    setResultDoc(null);
    setSuggestedQuestions([]);
    setProgress(5);
    setStage('received');
    setStageMessage('Uploading document to COGNIFY...');
    setCompletedStages([]);
    startJobPolling(jobId);

    try {
      const response = await documentsApi.upload(
        selectedFile,
        (pct) => setProgress((prev) => Math.max(prev, Math.min(20, Math.round(pct * 0.2)))),
        jobId,
      );
      stopPolling();
      setProgress(100);
      setStage('ready');
      setCompletedStages(PIPELINE_STEPS.map((s) => s.key));
      setStageMessage('Document indexed and verified question suggestions ready.');
      setResultDoc(response.document);
      setForwardStats(response.forward_chaining);
      setSuggestedQuestions(response.suggested_questions || []);
      addToast(
        'success',
        `Ingested ${response.document.filename}: ${response.document.extracted_fact_count} extracted, ${response.document.inferred_fact_count} inferred facts.`,
      );
    } catch (err) {
      stopPolling();
      setStage('error');
      setValidationError(err instanceof Error ? err.message : 'Document ingestion failed.');
    }
  }

  async function handlePasteIngest() {
    const cleanTitle = pasteTitle.trim();
    const cleanText = pasteText.trim();

    if (!cleanTitle) {
      setValidationError('Enter a document title before ingesting text.');
      return;
    }
    if (cleanText.length < 5) {
      setValidationError('Enter at least one declarative sentence to extract facts.');
      return;
    }

    const jobId = makeJobId();
    setValidationError(null);
    setResultDoc(null);
    setSuggestedQuestions([]);
    setProgress(8);
    setStage('received');
    setStageMessage('Submitting declarative sentences to pipeline...');
    setCompletedStages([]);
    startJobPolling(jobId);

    try {
      const response = await documentsApi.ingestText(
        { title: cleanTitle, text: cleanText },
        jobId,
      );
      stopPolling();
      setProgress(100);
      setStage('ready');
      setCompletedStages(PIPELINE_STEPS.map((s) => s.key));
      setStageMessage('Document indexed and verified question suggestions ready.');
      setResultDoc(response.document);
      setForwardStats(response.forward_chaining);
      setSuggestedQuestions(response.suggested_questions || []);
      addToast(
        'success',
        `Ingested ${response.document.filename}: ${response.document.extracted_fact_count} extracted, ${response.document.inferred_fact_count} inferred facts.`,
      );
    } catch (err) {
      stopPolling();
      setStage('error');
      setValidationError(err instanceof Error ? err.message : 'Text ingestion failed.');
    }
  }

  const activeStageIdx = PIPELINE_STEPS.findIndex((s) => s.key === stage);
  const busy = stage !== 'idle' && stage !== 'ready' && stage !== 'error';

  return (
    <div className="min-h-screen">
      <TopBar
        title="Upload & Ingest Knowledge"
        subtitle="Real-time deterministic ingestion into triples, entity frames, 3D graph links, and verified question suggestions"
        primaryCtaLabel="Document Library"
        primaryCtaTo="/documents"
      />

      <main className="mx-auto max-w-4xl space-y-6 p-6">
        {/* Mode Switcher */}
        <div className="inline-flex items-center gap-1 rounded-xl border border-[#28282F] bg-[#161619] p-1">
          <button
            type="button"
            onClick={() => {
              setMode('file');
              setValidationError(null);
            }}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
              mode === 'file'
                ? 'bg-[#FFC93C] text-[#0D0D0D]'
                : 'text-[#A3A3AD] hover:text-[#F5F5F5]'
            }`}
          >
            <UploadCloud className="h-3.5 w-3.5" />
            Upload File (PDF / DOCX / TXT)
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('paste');
              setValidationError(null);
            }}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
              mode === 'paste'
                ? 'bg-[#FFC93C] text-[#0D0D0D]'
                : 'text-[#A3A3AD] hover:text-[#F5F5F5]'
            }`}
          >
            <Type className="h-3.5 w-3.5" />
            Paste Sentences Directly
          </button>
        </div>

        {/* Input Panel */}
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="rounded-2xl border border-[#28282F] bg-[#161619] p-6"
        >
          {mode === 'file' ? (
            <>
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  const file = e.dataTransfer.files?.[0] || null;
                  validateAndSelectFile(file);
                }}
                className={`kv-grid-bg flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors ${
                  dragging
                    ? 'border-[#FFC93C] bg-[#FFC93C]/8'
                    : 'border-[#33333C] bg-[#111114] hover:border-[#4A4A56]'
                }`}
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#303038] bg-[#1E1E24] text-[#FFC93C]">
                  <UploadCloud className="h-6 w-6" />
                </div>
                <h2 className="mt-4 font-display text-base font-semibold text-[#F5F5F5]">
                  Drop your PDF, DOCX, or TXT document here
                </h2>
                <p className="mt-1 text-xs text-[#A3A3AD]">
                  Maximum file size 20 MB · Rule-based extraction &amp; question generation run automatically
                </p>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.docx,.txt,application/pdf,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  onChange={(e) => validateAndSelectFile(e.target.files?.[0] || null)}
                  aria-label="Choose document file"
                  className="sr-only"
                  id="document-upload-input"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-5 rounded-xl border border-[#383842] bg-[#202026] px-4 py-2 text-xs font-semibold text-[#F5F5F5] transition-colors hover:bg-[#2A2A32]"
                >
                  Choose File
                </button>
              </div>

              {selectedFile && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#2D2D35] bg-[#111114] px-4 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <FileText className="h-5 w-5 shrink-0 text-[#FFC93C]" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#F5F5F5] truncate">
                        {selectedFile.name}
                      </div>
                      <div className="text-xs text-[#A3A3AD] tabular-nums">
                        {(selectedFile.size / 1024).toFixed(1)} KB
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleUpload}
                    disabled={busy}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#FFC93C] px-4 py-2 text-xs font-semibold text-[#0D0D0D] transition-colors hover:bg-[#FFD60A] disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {busy ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Processing...
                      </>
                    ) : (
                      'Ingest & Extract Facts'
                    )}
                  </button>
                </div>
              )}

              {!selectedFile && (
                <div className="mt-4 flex justify-end">
                  <button
                    type="button"
                    onClick={handleUpload}
                    className="rounded-xl bg-[#FFC93C] px-4 py-2 text-xs font-semibold text-[#0D0D0D] transition-colors hover:bg-[#FFD60A]"
                  >
                    Ingest &amp; Extract Facts
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#F5F5F5]">
                    Direct Knowledge Paste
                  </h2>
                  <p className="mt-0.5 text-xs text-[#A3A3AD]">
                    Write clear declarative sentences (e.g. &ldquo;Ravi studies Artificial Intelligence.&rdquo;) to extract triples and suggest questions.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPasteTitle('student_profile');
                      setPasteText(QUICK_SAMPLE_STUDENT);
                      setValidationError(null);
                    }}
                    className="rounded-lg border border-[#303038] bg-[#202026] px-3 py-1.5 text-xs font-medium text-[#FFC93C] hover:bg-[#282830]"
                  >
                    Load Student Sample
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPasteTitle('ada_lovelace_notes');
                      setPasteText(QUICK_SAMPLE_ADA);
                      setValidationError(null);
                    }}
                    className="rounded-lg border border-[#303038] bg-[#202026] px-3 py-1.5 text-xs font-medium text-[#34D399] hover:bg-[#282830]"
                  >
                    Load Ada Lovelace Sample
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="paste-title-input"
                  className="mb-1.5 block text-xs font-medium text-[#A3A3AD]"
                >
                  Document Title
                </label>
                <input
                  id="paste-title-input"
                  type="text"
                  value={pasteTitle}
                  onChange={(e) => {
                    setPasteTitle(e.target.value);
                    if (validationError) setValidationError(null);
                  }}
                  placeholder="e.g., student_profile"
                  className="w-full rounded-xl border border-[#2D2D35] bg-[#111114] px-3.5 py-2 text-sm text-[#F5F5F5] placeholder-[#6E6E78] focus:border-[#FFC93C] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="paste-text-area"
                  className="mb-1.5 block text-xs font-medium text-[#A3A3AD]"
                >
                  Declarative Sentences
                </label>
                <textarea
                  id="paste-text-area"
                  rows={6}
                  value={pasteText}
                  onChange={(e) => {
                    setPasteText(e.target.value);
                    if (validationError) setValidationError(null);
                  }}
                  placeholder="Ravi is a student.&#10;Ravi studies Artificial Intelligence.&#10;Ravi attends ABC University."
                  className="w-full rounded-xl border border-[#2D2D35] bg-[#111114] p-3.5 font-mono text-xs leading-relaxed text-[#F5F5F5] placeholder-[#6E6E78] focus:border-[#FFC93C] focus:outline-none"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handlePasteIngest}
                  disabled={busy}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#FFC93C] px-4 py-2 text-xs font-semibold text-[#0D0D0D] transition-colors hover:bg-[#FFD60A] disabled:opacity-50"
                >
                  {busy ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Extracting Triples...
                    </>
                  ) : (
                    'Ingest Pasted Text'
                  )}
                </button>
              </div>
            </div>
          )}

          {validationError && (
            <p role="alert" className="mt-3 text-xs font-medium text-red-400">
              {validationError}
            </p>
          )}
        </motion.section>

        {/* Real-Time Backend Processing Pipeline Status */}
        {stage !== 'idle' && (
          <section className="rounded-2xl border border-[#28282F] bg-[#161619] p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#A3A3AD] tabular-nums">
              <div>
                <span className="font-semibold text-[#F5F5F5]">Ingestion Pipeline</span>
                {stageMessage && (
                  <span className="ml-2 text-[#A3A3AD]">· {stageMessage}</span>
                )}
              </div>
              <span className="font-mono text-[#FFC93C]">Progress {progress}%</span>
            </div>

            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#24242A]">
              <div
                style={{ width: `${progress}%` }}
                className="h-full bg-[#FFC93C] transition-all duration-200"
              />
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {PIPELINE_STEPS.map((step, idx) => {
                const completed =
                  stage === 'ready' ||
                  completedStages.includes(step.key) ||
                  (activeStageIdx > idx && stage !== 'error');
                const active = stage === step.key && stage !== 'ready';
                return (
                  <div
                    key={step.key}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
                      completed
                        ? 'border-[#2ECC71]/40 bg-[#2ECC71]/10 text-[#34D399]'
                        : active
                          ? 'border-[#FFC93C]/50 bg-[#FFC93C]/10 text-[#FFC93C]'
                          : 'border-[#26262E] bg-[#111114] text-[#A3A3AD]'
                    }`}
                  >
                    {completed ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    ) : active ? (
                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                    ) : (
                      <span className="h-1.5 w-1.5 rounded-full bg-[#404048]" />
                    )}
                    <span className="truncate">{step.label}</span>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Result Summary */}
        {resultDoc && (
          <>
            <motion.section
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-2xl border border-[#2ECC71]/35 bg-[#161619] p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#F5F5F5]">
                    Ingestion Complete: {resultDoc.filename}
                  </h2>
                  <p className="mt-1 text-xs text-[#A3A3AD] tabular-nums">
                    {resultDoc.page_count} pages · {resultDoc.segment_count} segments ·{' '}
                    {resultDoc.entity_count} entities · {resultDoc.extracted_fact_count} extracted facts ·{' '}
                    {resultDoc.inferred_fact_count} inferred facts
                    {forwardStats
                      ? ` (Forward chaining reached fixpoint in ${forwardStats.passes} passes)`
                      : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => navigate(`/viewer/${resultDoc.id}`)}
                    className="rounded-xl border border-[#35353E] bg-[#202026] px-4 py-2 text-xs font-semibold text-[#F5F5F5] hover:bg-[#2A2A32] whitespace-nowrap"
                  >
                    Open Document Viewer
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(`/graph?doc=${resultDoc.id}`)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#FFC93C]/40 bg-[#FFC93C]/10 px-4 py-2 text-xs font-semibold text-[#FFC93C] hover:bg-[#FFC93C]/20 whitespace-nowrap"
                  >
                    <Box className="h-3.5 w-3.5" />
                    Explore in 3D Graph
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(`/qa?docId=${resultDoc.id}`)}
                    className="rounded-xl bg-[#FFC93C] px-4 py-2 text-xs font-semibold text-[#0D0D0D] hover:bg-[#FFD60A] whitespace-nowrap"
                  >
                    Ask Questions
                  </button>
                </div>
              </div>
            </motion.section>

            <SuggestedQuestions
              documentId={resultDoc.id}
              initialQuestions={suggestedQuestions.length > 0 ? suggestedQuestions : undefined}
              title="Questions You Can Ask"
              subtitle={`Verified questions grounded in ${resultDoc.filename} — click any question to ask immediately`}
              onSelectQuestion={(q) =>
                navigate(`/qa?docId=${resultDoc.id}&q=${encodeURIComponent(q)}`)
              }
            />
          </>
        )}
      </main>
    </div>
  );
}
