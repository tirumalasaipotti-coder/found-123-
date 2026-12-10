import { ItemStatus, MatchLabel } from '../types/models';

const STATUS_STYLES: Record<ItemStatus, string> = {
  Available: 'bg-blue-50 text-blue-700 border-blue-200',
  'Potential Match': 'bg-amber-50 text-amber-700 border-amber-200',
  'Verification Pending': 'bg-purple-50 text-purple-700 border-purple-200',
  Returned: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Closed: 'bg-slate-100 text-slate-600 border-slate-200',
};

export function StatusBadge({ status }: { status: ItemStatus }) {
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${STATUS_STYLES[status] || STATUS_STYLES.Available}`}
    >
      {status}
    </span>
  );
}

const MATCH_STYLES: Record<MatchLabel, string> = {
  'High Potential Match': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Possible Match': 'bg-amber-50 text-amber-700 border-amber-200',
  'Low Similarity': 'bg-slate-100 text-slate-600 border-slate-200',
};

export function MatchBadge({ label, score }: { label: MatchLabel; score: number }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${MATCH_STYLES[label]}`}
    >
      <span>{score}%</span>
      <span>•</span>
      <span>{label}</span>
    </span>
  );
}
