import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { AlertTriangle, Box, CheckCircle2, Eye, Loader2, MessageSquare, Trash2 } from 'lucide-react';
import type { DocumentSummary } from '../types';

interface DocumentCardProps {
  doc: DocumentSummary;
  onOpen: (id: number) => void;
  onDelete: (doc: DocumentSummary) => void;
}

export function DocumentCard({ doc, onOpen, onDelete }: DocumentCardProps) {
  const formattedDate = new Date(doc.upload_date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const statusText =
    doc.status === 'ready' ? (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#34D399]">
        <CheckCircle2 className="h-3.5 w-3.5" />
        Ready
      </span>
    ) : doc.status === 'processing' ? (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#FFC93C]">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        Processing
      </span>
    ) : (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-400">
        <AlertTriangle className="h-3.5 w-3.5" />
        Error
      </span>
    );

  return (
    <motion.article
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -2 }}
      transition={{ duration: 0.22 }}
      className="flex flex-col justify-between rounded-2xl border border-[#28282F] bg-[#161619] p-5 transition-colors hover:border-[#3A3A44]"
    >
      <div>
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-display text-base font-semibold text-[#F5F5F5] break-all">
            {doc.filename}
          </h3>
          {statusText}
        </div>

        {/* Clean unboxed metadata with typographic separators */}
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[#A3A3AD] tabular-nums">
          <span className="font-mono uppercase text-[#FFC93C]">{doc.file_type}</span>
          <span aria-hidden="true">·</span>
          <span>
            {doc.page_count} {doc.page_count === 1 ? 'page' : 'pages'}
          </span>
          <span aria-hidden="true">·</span>
          <span>{formattedDate}</span>
        </div>

        {doc.status === 'error' && doc.error_reason && (
          <p className="mt-3 text-xs text-red-400">{doc.error_reason}</p>
        )}

        <div className="mt-4 grid grid-cols-3 gap-3 border-t border-[#24242B] pt-4 text-xs tabular-nums">
          <div>
            <div className="text-[#A3A3AD]">Entities</div>
            <div className="mt-0.5 font-mono text-sm font-semibold text-[#F5F5F5]">
              {doc.entity_count}
            </div>
          </div>
          <div>
            <div className="text-[#A3A3AD]">Extracted</div>
            <div className="mt-0.5 font-mono text-sm font-semibold text-[#FFC93C]">
              {doc.extracted_fact_count}
            </div>
          </div>
          <div>
            <div className="text-[#A3A3AD]">Inferred</div>
            <div className="mt-0.5 font-mono text-sm font-semibold text-[#34D399]">
              {doc.inferred_fact_count}
            </div>
          </div>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#24242B] pt-4">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onOpen(doc.id)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#202026] px-3 py-1.5 text-xs font-medium text-[#F5F5F5] transition-colors hover:bg-[#2B2B33] whitespace-nowrap shrink-0"
          >
            <Eye className="h-3.5 w-3.5 text-[#FFC93C]" />
            Open
          </button>
          <Link
            to={`/graph?doc=${doc.id}`}
            title="Explore in 3D Knowledge Graph"
            className="inline-flex items-center gap-1 rounded-lg border border-[#2D2D36] bg-[#161619] px-2.5 py-1.5 text-xs font-medium text-[#D4D4D8] hover:border-[#FFC93C]/50 hover:text-[#FFC93C] whitespace-nowrap shrink-0"
          >
            <Box className="h-3.5 w-3.5" />
            3D
          </Link>
          <Link
            to={`/qa?docId=${doc.id}`}
            title="Ask questions about this document"
            className="inline-flex items-center gap-1 rounded-lg border border-[#2D2D36] bg-[#161619] px-2.5 py-1.5 text-xs font-medium text-[#D4D4D8] hover:border-[#2ECC71]/50 hover:text-[#34D399] whitespace-nowrap shrink-0"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            Ask
          </Link>
        </div>

        <button
          type="button"
          onClick={() => onDelete(doc)}
          aria-label={`Delete ${doc.filename}`}
          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#A3A3AD] transition-colors hover:bg-red-500/10 hover:text-red-400 whitespace-nowrap shrink-0"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Delete
        </button>
      </div>
    </motion.article>
  );
}
