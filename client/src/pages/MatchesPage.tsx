import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CheckCircle2, Sparkles, ArrowRight, AlertCircle } from 'lucide-react';
import { Layout } from '../components/Layout';
import { MatchBadge } from '../components/StatusBadge';
import { apiRequest } from '../services/api';
import { MatchRecord } from '../types/models';

export function MatchesPage() {
  const location = useLocation();
  const banner = (location.state as { banner?: string } | null)?.banner;
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest<{ matches: MatchRecord[] }>('/matches')
      .then((res) => setMatches(res.matches))
      .catch((err) => setError((err as Error).message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <Layout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">AI Matching Results</h1>
          <p className="text-sm text-slate-600 mt-1">
            Matches are scored 0–100 based on image, semantic description, category, date, and location proximity.
            A high similarity score does not prove ownership — verification is always required.
          </p>
        </div>

        {banner && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{banner}</span>
          </div>
        )}

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm text-red-700 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="py-12 text-center text-sm text-slate-500">Loading AI matches...</div>
        ) : matches.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
            <Sparkles className="h-8 w-8 text-brand-500 mx-auto" />
            <p className="font-semibold text-slate-900">No potential matches yet</p>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              When someone reports a matching lost or found item, our AI matching engine will score it and notify you here.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {matches.map((match) => (
              <div
                key={match.matchId}
                className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <MatchBadge label={match.label} score={match.matchScore} />
                  <span className="text-xs font-medium uppercase tracking-wide px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">
                    Status: {match.status.replace('_', ' ')}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-xl bg-slate-50 p-4 border border-slate-100 space-y-1">
                    <p className="text-xs font-bold uppercase text-red-700">Lost Report</p>
                    <p className="font-semibold text-slate-900">
                      {match.lostReport?.itemName || match.lostReportId}
                    </p>
                    <p className="text-xs text-slate-600">
                      Location: {match.lostReport?.location || 'N/A'} • Date:{' '}
                      {match.lostReport?.date || 'N/A'}
                    </p>
                  </div>

                  <div className="rounded-xl bg-slate-50 p-4 border border-slate-100 space-y-1">
                    <p className="text-xs font-bold uppercase text-teal-700">Found Report</p>
                    <p className="font-semibold text-slate-900">
                      {match.foundReport?.itemName || match.foundReportId}
                    </p>
                    <p className="text-xs text-slate-600">
                      Location: {match.foundReport?.location || 'N/A'} • Date:{' '}
                      {match.foundReport?.date || 'N/A'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="font-medium text-slate-800 mb-1">Similar Characteristics</p>
                    <ul className="list-disc list-inside text-slate-600 space-y-0.5 text-xs">
                      {match.matchReasons.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>
                  {match.differences?.length > 0 && (
                    <div>
                      <p className="font-medium text-slate-800 mb-1">Differences Noted</p>
                      <ul className="list-disc list-inside text-slate-600 space-y-0.5 text-xs">
                        {match.differences.map((d, i) => (
                          <li key={i}>{d}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                <div className="flex justify-end">
                  <Link
                    to={`/verifications/${match.matchId}`}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700"
                  >
                    <span>Open Verification &amp; Recovery</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Layout>
  );
}
