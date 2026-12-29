import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { PublicTopBar, PublicLegalFooter } from '@/components/public-chrome';
import { PRIVACY_CONTENT, CURRENT_POLICY_VERSION } from '@/lib/policies';
import { LEGAL_PROSE, LEGAL_QUOTE_VIOLET } from '@/lib/legal/legalProse';

export const dynamic = 'force-dynamic';

// Public route: legal pages must be reachable logged-out on every hostname (M12.8).
export default async function PrivacyPage() {
  const session = await getServerSession(authOptions);
  return (
    <div className="min-h-screen bg-fel-bg pb-20">
      {session ? null : <PublicTopBar />}
      <main className="mx-auto max-w-[700px] px-4 py-8">
        <div className="fel-panel rounded-xl p-6">
          {/* TW-DEAD-CLASSES: the prose-* classes compiled to nothing (no typography plugin); lib/legal/legalProse.ts */}
          <div className={`${LEGAL_PROSE} ${LEGAL_QUOTE_VIOLET}`}>
            <div dangerouslySetInnerHTML={{ __html: simpleMarkdown(PRIVACY_CONTENT) }} />
          </div>
          <div className="mt-4 text-center text-[12px] text-fel-white-50">
            Policy version: {CURRENT_POLICY_VERSION}
          </div>
        </div>
      </main>
      {session ? null : <PublicLegalFooter />}
    </div>
  );
}

function simpleMarkdown(md: string): string {
  return md
    .replace(/^### (.+)$/gm, '<h3>$1</h3>')
    .replace(/^## (.+)$/gm, '<h2>$1</h2>')
    .replace(/^# (.+)$/gm, '<h1>$1</h1>')
    .replace(/^> (.+)$/gm, '<blockquote><p>$1</p></blockquote>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/_(.+?)_/g, '<em>$1</em>')
    .replace(/^- (.+)$/gm, '<li>$1</li>')
    .replace(/(<li>.*<\/li>)/s, '<ul>$1</ul>')
    .replace(/\n\n/g, '</p><p>')
    .replace(/^(?!<)(.+)$/gm, '<p>$1</p>')
    .replace(/<p><\/p>/g, '')
    .replace(/<p>(<h[123]>)/g, '$1')
    .replace(/(<\/h[123]>)<\/p>/g, '$1')
    .replace(/<p>(<blockquote>)/g, '$1')
    .replace(/(<\/blockquote>)<\/p>/g, '$1')
    .replace(/<p>(<ul>)/g, '$1')
    .replace(/(<\/ul>)<\/p>/g, '$1');
}
