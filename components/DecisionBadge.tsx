'use client';

interface DecisionBadgeProps {
  decision: string;
  reasoning?: string;
  humanReviewRequired?: boolean;
  size?: 'sm' | 'lg';
}

export default function DecisionBadge({
  decision,
  reasoning,
  humanReviewRequired,
  size = 'lg',
}: DecisionBadgeProps) {
  const badges: Record<string, { class: string; icon: string; label: string }> = {
    ALLOW: {
      class: 'decision-allow',
      icon: '✓',
      label: 'ALLOWED',
    },
    EDIT: {
      class: 'decision-edit',
      icon: '✎',
      label: 'EDITED',
    },
    BLOCK: {
      class: 'decision-block',
      icon: '✕',
      label: 'BLOCKED',
    },
    ESCALATE: {
      class: 'decision-escalate',
      icon: '⚡',
      label: 'ESCALATED',
    },
  };

  const badge = badges[decision] || badges.BLOCK;

  if (size === 'sm') {
    return (
      <span
        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold text-white ${badge.class}`}
      >
        <span>{badge.icon}</span>
        {badge.label}
      </span>
    );
  }

  return (
    <div className="flex flex-col items-center gap-3">
      <div
        className={`inline-flex items-center gap-2 px-6 py-3 rounded-2xl text-lg font-bold text-white ${badge.class}`}
      >
        <span className="text-xl">{badge.icon}</span>
        {badge.label}
      </div>
      {humanReviewRequired && (
        <div className="flex items-center gap-1.5 text-xs text-orange-400">
          <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
          </svg>
          Human review required
        </div>
      )}
      {reasoning && (
        <p className="text-xs text-gray-400 text-center max-w-md">{reasoning}</p>
      )}
    </div>
  );
}
