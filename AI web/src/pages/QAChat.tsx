import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Box, ChevronDown, ChevronUp, Loader2, Send, Trash2 } from 'lucide-react';
import { documentsApi, qaApi } from '../api/client';
import { useAppStore } from '../store/AppContext';
import type { AskQuestionResponse, DocumentSummary } from '../types';
import { TopBar } from '../components/TopBar';
import { ChatBubble } from '../components/ChatBubble';
import { EmptyState } from '../components/EmptyState';
import { SuggestedQuestions } from '../components/SuggestedQuestions';

export default function QAChat() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { addToast } = useAppStore();

  const paramDocId = searchParams.get('docId');
  const paramQuestion = searchParams.get('q');

  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [scopeDocId, setScopeDocId] = useState<string>(paramDocId || 'all');
  const [questionInput, setQuestionInput] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [messages, setMessages] = useState<AskQuestionResponse[]>([]);
  const [showPatterns, setShowPatterns] = useState(false);
  const autoAskedKeyRef = useRef<string | null>(null);

  const loadDocs = useCallback(async () => {
    try {
      const list = await documentsApi.list();
      setDocuments(list);
    } catch {
      // Handled by interceptor
    }
  }, []);

  useEffect(() => {
    loadDocs();
  }, [loadDocs]);

  const submitQuestion = useCallback(
    async (text: string, overrideDocId?: string) => {
      const trimmed = text.trim();
      if (trimmed.length < 2) {
        setValidationError('Enter a question (at least 2 characters) before sending.');
        return;
      }
      setValidationError(null);
      setSubmitting(true);

      try {
        const effectiveScope = overrideDocId ?? scopeDocId;
        const docId = effectiveScope === 'all' ? null : Number(effectiveScope);
        const response = await qaApi.ask(trimmed, docId);
        setMessages((prev) => [...prev, response]);
        setQuestionInput('');
      } catch {
        // Interceptor displays toast
      } finally {
        setSubmitting(false);
      }
    },
    [scopeDocId],
  );

  // Auto-submit when navigated from a Suggested Question or 3D Graph entity link (?q=...)
  useEffect(() => {
    if (paramDocId && paramDocId !== scopeDocId) {
      setScopeDocId(paramDocId);
    }
    if (!paramQuestion) return;
    const key = `${paramDocId || 'all'}::${paramQuestion}`;
    if (autoAskedKeyRef.current === key) return;
    autoAskedKeyRef.current = key;
    submitQuestion(paramQuestion, paramDocId || 'all');
    const next = new URLSearchParams(searchParams);
    next.delete('q');
    setSearchParams(next, { replace: true });
  }, [paramDocId, paramQuestion, scopeDocId, searchParams, setSearchParams, submitQuestion]);

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    submitQuestion(questionInput);
  }

  function handleClearConversation() {
    setMessages([]);
    addToast('info', 'Cleared active Q&A conversation.');
  }

  const numericScope = scopeDocId === 'all' ? null : Number(scopeDocId);

  return (
    <div className="flex min-h-screen flex-col">
      <TopBar
        title="Ask COGNIFY"
        subtitle="Deterministic question answering with extracted citations and backward-chaining proof traces"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Document scope"
              value={scopeDocId}
              onChange={(e) => setScopeDocId(e.target.value)}
              className="rounded-xl border border-[#28282F] bg-[#161619] px-3 py-2 text-xs font-medium text-[#F5F5F5] focus:border-[#FFC93C] focus:outline-none"
            >
              <option value="all">All Documents</option>
              {documents.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.filename}
                </option>
              ))}
            </select>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleClearConversation}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#28282F] bg-[#161619] px-3 py-2 text-xs font-medium text-[#A3A3AD] hover:text-[#F5F5F5]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear Thread
              </button>
            )}
          </div>
        }
        primaryCtaLabel="3D Graph"
        primaryCtaTo={numericScope ? `/graph?doc=${numericScope}` : '/graph'}
      />

      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-between gap-6 p-6 pb-8">
        <div className="space-y-6 pb-4">
          {/* Dynamic Rule-Based Suggested Questions */}
          <SuggestedQuestions
            documentId={numericScope}
            disabled={submitting}
            onSelectQuestion={(q) => submitQuestion(q)}
          />

          {/* Supported Question Templates Reference */}
          <div className="rounded-2xl border border-[#28282F] bg-[#161619] px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-[#A3A3AD]">
                Supported deterministic templates (zero LLMs, zero RAG)
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => navigate(numericScope ? `/graph?doc=${numericScope}` : '/graph')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#34D399] hover:underline"
                >
                  <Box className="h-3.5 w-3.5" />
                  Inspect Graph
                </button>
                <button
                  type="button"
                  onClick={() => setShowPatterns((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#FFC93C] hover:underline"
                >
                  Supported question types
                  {showPatterns ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            {showPatterns && (
              <div className="mt-3 grid grid-cols-1 gap-2 border-t border-[#24242B] pt-3 text-xs text-[#A3A3AD] sm:grid-cols-2">
                <div>
                  <span className="font-mono text-[#FFC93C]">Definition / Reverse:</span> Who is [Entity]? / Who studies [Subject]?
                </div>
                <div>
                  <span className="font-mono text-[#FFC93C]">Location / Containment:</span> Where is [Entity] located? / Is [X] in [Z]?
                </div>
                <div>
                  <span className="font-mono text-[#FFC93C]">Attributes / Years:</span> Which university does [X] attend? / Which year is [X] in?
                </div>
                <div>
                  <span className="font-mono text-[#FFC93C]">Summary / Causal:</span> What information is available about [Entity]? / Why did [X] happen?
                </div>
              </div>
            )}
          </div>

          {/* Conversation Thread */}
          {messages.length === 0 ? (
            <EmptyState
              title="Ask a question against the Knowledge Base"
              description="Click any suggested question above or type your own query below to receive a citation-grounded answer or deductive proof."
            />
          ) : (
            <div className="space-y-6 pb-6">
              {messages.map((m) => (
                <ChatBubble
                  key={m.question_id}
                  item={m}
                  onInspectTrace={(qid) => navigate(`/inference?questionId=${qid}`)}
                />
              ))}
            </div>
          )}
        </div>

        {/* Bottom Question Form Dock */}
        <div className="sticky bottom-0 z-10 -mx-2 bg-[#0B0B0D]/95 px-2 pt-2 pb-4 backdrop-blur-sm">
          <form
            onSubmit={handleFormSubmit}
            className="rounded-2xl border border-[#2F2F38] bg-[#161619] p-3"
          >
            <div className="flex items-center gap-3">
              <input
                type="text"
                value={questionInput}
                onChange={(e) => {
                  setQuestionInput(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                placeholder="Ask a question (e.g., Is Eiffel Tower located in Europe?)"
                aria-label="Ask a question"
                className="flex-1 bg-transparent px-3 py-2 text-sm text-[#F5F5F5] placeholder-[#A3A3AD] focus:outline-none"
              />
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-xl bg-[#FFC93C] px-4 py-2.5 text-xs font-semibold text-[#0D0D0D] transition-colors hover:bg-[#FFD60A] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Reasoning...
                  </>
                ) : (
                  <>
                    <Send className="h-3.5 w-3.5" />
                    Ask Question
                  </>
                )}
              </button>
            </div>
            {validationError && (
              <p role="alert" className="mt-2 px-3 text-xs text-red-400">
                {validationError}
              </p>
            )}
          </form>
        </div>
      </main>
    </div>
  );
}
