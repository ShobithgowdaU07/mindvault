import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { Box, Check, Copy, GitBranch } from 'lucide-react';
import type { AskQuestionResponse } from '../types';
import { FactBadge } from './FactBadge';
import { EvidencePanel } from './EvidencePanel';

interface ChatBubbleProps {
  item: AskQuestionResponse;
  onInspectTrace?: (questionId: number) => void;
}

export function ChatBubble({ item, onInspectTrace }: ChatBubbleProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(item.answer_text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures in restricted environments
    }
  }

  const primaryEntity = item.matched_entities[0] || item.evidence[0]?.subject || null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-3"
    >
      {/* User Question */}
      <div className="flex justify-end">
        <div className="max-w-2xl rounded-2xl border border-[#32323A] bg-[#202026] px-4 py-3 text-sm text-[#F5F5F5]">
          {item.question_text}
        </div>
      </div>

      {/* System Answer */}
      <div className="flex justify-start">
        <div className="w-full max-w-3xl rounded-2xl border border-[#28282F] bg-[#161619] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 text-xs text-[#A3A3AD]">
              <FactBadge origin={item.answer_origin} />
              <span className="font-mono text-[#F5F5F5]">{item.classified_type}</span>
              {item.matched_entities.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Entities: {item.matched_entities.join(', ')}</span>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                aria-label="Copy answer"
                className="inline-flex items-center gap-1 rounded-lg border border-[#2D2D36] bg-[#202026] px-2.5 py-1.5 text-xs font-medium text-[#D4D4D8] transition-colors hover:bg-[#2A2A32]"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[#34D399]" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>

              {primaryEntity && (
                <Link
                  to={`/graph?focus=${encodeURIComponent(primaryEntity)}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#FFC93C]/35 bg-[#FFC93C]/10 px-2.5 py-1.5 text-xs font-medium text-[#FFC93C] transition-colors hover:bg-[#FFC93C]/20 whitespace-nowrap shrink-0"
                >
                  <Box className="h-3.5 w-3.5" />
                  Explore in 3D Graph
                </Link>
              )}

              {onInspectTrace && item.answer_origin === 'inferred' && (
                <button
                  type="button"
                  onClick={() => onInspectTrace(item.question_id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#2ECC71]/35 bg-[#2ECC71]/10 px-3 py-1.5 text-xs font-medium text-[#34D399] transition-colors hover:bg-[#2ECC71]/20 whitespace-nowrap shrink-0"
                >
                  <GitBranch className="h-3.5 w-3.5" />
                  Inspect Proof Tree
                </button>
              )}
            </div>
          </div>

          <p className="mt-3 whitespace-pre-wrap text-base leading-relaxed text-[#F5F5F5]">
            {item.answer_text}
          </p>

          <EvidencePanel
            evidence={item.evidence}
            proofTrace={item.proof_trace}
            defaultOpen={item.answer_origin === 'inferred'}
          />
        </div>
      </div>
    </motion.div>
  );
}
