'use client';

import { Info } from 'lucide-react';

/**
 * EU AI Act transparency disclosure. Rendered on AI-generated content surfaces:
 * - Coach chat assistant responses
 * - Studio builder/architect outputs
 */
export function AiDisclosure({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-fel-wash-5 px-2 py-0.5 text-[12px] font-mono uppercase tracking-wider text-fel-white-50 border border-fel-wire-5">
        <Info className="h-2.5 w-2.5" />
        AI-generated
      </span>
    );
  }
  return (
    <div className="flex items-start gap-2 rounded-lg border border-fel-wire-5 bg-white/[0.03] px-3 py-2 text-[12px] text-fel-white-50 leading-relaxed">
      <Info className="mt-0.5 h-3 w-3 shrink-0 text-fel-white-50" />
      <span>
        <strong className="font-semibold text-fel-white-50">AI-generated guidance</strong> — responses are produced by a language model and may be inaccurate. Always verify with a qualified professional before acting on training or health advice.
      </span>
    </div>
  );
}
