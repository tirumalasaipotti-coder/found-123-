import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  MapPin,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { Layout } from '../components/Layout';
import { MatchBadge } from '../components/StatusBadge';
import { useSession } from '../context/SessionContext';
import { apiRequest } from '../services/api';
import {
  MatchRecord,
  RecoveryRecord,
  VerificationRecord,
} from '../types/models';

export function VerificationPage() {
  const { matchId } = useParams<{ matchId: string }>();
  const { uid } = useSession();

  const [match, setMatch] = useState<MatchRecord | null>(null);
  const [questions, setQuestions] = useState<string[]>([]);
  const [answers, setAnswers] = useState<string[]>([]);
  const [evidence, setEvidence] = useState('');
  const [verifications, setVerifications] = useState<VerificationRecord[]>([]);
  const [recovery, setRecovery] = useState<RecoveryRecord | null>(null);

  const [handoverLocation, setHandoverLocation] = useState('');
  const [handoverNotes, setHandoverNotes] = useState('');
  const [reviewNotes, setReviewNotes] = useState('');

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadData = async () => {
    if (!matchId) return;
    setLoading(true);
    try {
      const [matchRes, verRes, recRes] = await Promise.all([
        apiRequest<{ match: MatchRecord }>(`/matches/${matchId}`),
        apiRequest<{ verifications: VerificationRecord[] }>(`/verifications/match/${matchId}`),
        apiRequest<{ recoveries: RecoveryRecord[] }>('/recoveries'),
      ]);

      setMatch(matchRes.match);
      setVerifications(verRes.verifications);
      const foundRec = recRes.recoveries.find((r) => r.matchId === matchId) || null;
      setRecovery(foundRec);
      if (foundRec?.handoverLocation) {
        setHandoverLocation(foundRec.handoverLocation);
      }

      if (
        matchRes.match.lostUserId === uid &&
        verRes.verifications.every((v) => v.status === 'rejected')
      ) {
        const qRes = await apiRequest<{ questions: string[] }>(
          `/verifications/questions/${matchId}`
        );
        setQuestions(qRes.questions);
        setAnswers(qRes.questions.map(() => ''));
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [matchId, uid]);

  const handleSubmitVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matchId) return;
    setError('');
    setSuccess('');
    setSubmitting(true);
    try {
      await apiRequest('/verifications', {
        method: 'POST',
        body: JSON.stringify({
          matchId,
          questions,
          privateAnswers: answers,
          supportingEvidence: evidence.trim() || undefined,
        }),
      });
      setSuccess('Verification submitted securely! The finder has been notified to review your response.');
      await loadData();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDecision = async (
    verificationId: string,
    decision: 'approved' | 'rejected' | 'disputed'
  ) => {
    setError('');
    setSuccess('');
    setSubmitting(true);
    try {
      await apiRequest(`/verifications/${verificationId}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision, reviewerNotes: reviewNotes }),
      });
      setSuccess(`Verification marked as ${decision}.`);
      await loadData();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleScheduleHandover = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recovery) return;
    setError('');
    setSubmitting(true);
    try {
      const res = await apiRequest<{ recovery: RecoveryRecord }>(
        `/recoveries/${recovery.recoveryId}/schedule`,
        {
          method: 'PATCH',
          body: JSON.stringify({ handoverLocation, handoverNotes }),
        }
      );
      setRecovery(res.recovery);
      setSuccess('Safe public handover location updated.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmHandover = async () => {
    if (!recovery) return;
    setError('');
    setSubmitting(true);
    try {
      const res = await apiRequest<{ recovery: RecoveryRecord }>(
        `/recoveries/${recovery.recoveryId}/confirm`,
        { method: 'POST' }
      );
      setRecovery(res.recovery);
      setSuccess(
        res.recovery.status === 'completed'
          ? 'Both parties confirmed! Item is now marked as Returned.'
          : 'Your confirmation has been recorded. Waiting for the other party.'
      );
      await loadData();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <Layout>
        <div className="py-12 text-center text-sm text-slate-500">
          Loading verification workflow...
        </div>
      </Layout>
    );
  }

  if (!match) {
    return (
      <Layout>
        <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-sm text-red-600">
          {error || 'Match not found.'}
        </div>
      </Layout>
    );
  }

  const isClaimant = uid === match.lostUserId;
  const isFinder = uid === match.foundUserId;
  const latestVerification = verifications[0];

  return (
    <Layout>
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-2xl font-bold text-slate-900">
              Ownership Verification &amp; Recovery
            </h1>
            <MatchBadge label={match.label} score={match.matchScore} />
          </div>
          <p className="text-sm text-slate-600">
            Lost: <strong>{match.lostReport?.itemName}</strong> ({match.lostReport?.location}) • Found:{' '}
            <strong>{match.foundReport?.itemName}</strong> ({match.foundReport?.location})
          </p>
        </div>

        {error && (
          <div className="flex items-start gap-2 p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="flex items-start gap-2 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
            <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
            <span>{success}</span>
          </div>
        )}

        {/* Claimant Verification Form */}
        {isClaimant &&
          (!latestVerification || latestVerification.status === 'rejected') &&
          questions.length > 0 && (
            <form
              onSubmit={handleSubmitVerification}
              className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4"
            >
              <div className="flex items-center gap-2 text-brand-700">
                <ShieldCheck className="h-5 w-5" />
                <h2 className="text-lg font-semibold text-slate-900">
                  Answer Private Verification Questions
                </h2>
              </div>
              <p className="text-sm text-slate-600">
                Your answers are kept private and only shared with the finder (or an administrator) to confirm ownership.
              </p>

              {questions.map((q, idx) => (
                <div key={idx}>
                  <label className="block text-sm font-medium text-slate-800 mb-1">
                    {idx + 1}. {q}
                  </label>
                  <textarea
                    required
                    rows={2}
                    value={answers[idx] || ''}
                    onChange={(e) => {
                      const next = [...answers];
                      next[idx] = e.target.value;
                      setAnswers(next);
                    }}
                    placeholder="Enter specific private details..."
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
                  />
                </div>
              ))}

              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1">
                  Supporting Evidence / Notes (Optional)
                </label>
                <input
                  type="text"
                  value={evidence}
                  onChange={(e) => setEvidence(e.target.value)}
                  placeholder="e.g., Purchase receipt date, IMEI last 4 digits, or photo description"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 rounded-xl bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 disabled:opacity-60"
              >
                {submitting ? 'Submitting...' : 'Submit Verification Request'}
              </button>
            </form>
          )}

        {/* Existing Verification Review */}
        {latestVerification && (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">
                Verification Submission (Attempt {latestVerification.attemptCount}/3)
              </h2>
              <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-xs font-semibold uppercase text-slate-700">
                {latestVerification.status.replace('_', ' ')}
              </span>
            </div>

            <div className="space-y-3">
              {latestVerification.questions.map((q, idx) => (
                <div key={idx} className="rounded-xl bg-slate-50 p-3.5 border border-slate-100">
                  <p className="text-xs font-semibold text-slate-700">{q}</p>
                  <p className="text-sm text-slate-900 mt-1">
                    {latestVerification.privateAnswers[idx]}
                  </p>
                </div>
              ))}
              {latestVerification.supportingEvidence && (
                <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-100">
                  <p className="text-xs font-semibold text-slate-700">Supporting Evidence</p>
                  <p className="text-sm text-slate-900 mt-1">
                    {latestVerification.supportingEvidence}
                  </p>
                </div>
              )}
            </div>

            {isFinder && latestVerification.status === 'pending_review' && (
              <div className="pt-2 border-t border-slate-200 space-y-3">
                <input
                  type="text"
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  placeholder="Optional reviewer notes..."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() =>
                      handleDecision(latestVerification.verificationId, 'approved')
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Approve Ownership</span>
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() =>
                      handleDecision(latestVerification.verificationId, 'rejected')
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 text-white text-sm font-semibold hover:bg-red-700"
                  >
                    <XCircle className="h-4 w-4" />
                    <span>Reject</span>
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() =>
                      handleDecision(latestVerification.verificationId, 'disputed')
                    }
                    className="px-4 py-2 rounded-xl border border-amber-300 bg-amber-50 text-amber-800 text-sm font-semibold hover:bg-amber-100"
                  >
                    Escalate Dispute to Admin
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Recovery Handover Workflow */}
        {recovery && (
          <div className="bg-white rounded-2xl border border-emerald-200 p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MapPin className="h-5 w-5 text-emerald-600" />
                <h2 className="text-lg font-semibold text-slate-900">
                  Safe Item Recovery Workflow
                </h2>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-semibold uppercase">
                {recovery.status.replace('_', ' ')}
              </span>
            </div>

            <div className="rounded-xl bg-blue-50 border border-blue-200 p-3.5 text-xs text-blue-900">
              <strong>Safety Instructions:</strong> Always meet in a well-lit, public location
              (e.g., campus security desk, library front desk, or police station). Never share
              home addresses unnecessarily.
            </div>

            {recovery.status !== 'completed' && (
              <form onSubmit={handleScheduleHandover} className="space-y-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Safe Public Handover Location
                  </label>
                  <input
                    type="text"
                    required
                    value={handoverLocation}
                    onChange={(e) => setHandoverLocation(e.target.value)}
                    placeholder="e.g., Main Campus Security Office, Front Desk"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Handover Time / Notes
                  </label>
                  <input
                    type="text"
                    value={handoverNotes}
                    onChange={(e) => setHandoverNotes(e.target.value)}
                    placeholder="e.g., Tomorrow at 2:00 PM"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 text-sm font-semibold hover:bg-slate-50"
                >
                  Save Handover Plan
                </button>
              </form>
            )}

            <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm text-slate-700 space-y-0.5">
                <p>
                  Finder confirmed handover:{' '}
                  <strong>{recovery.finderConfirmed ? 'Yes' : 'Pending'}</strong>
                </p>
                <p>
                  Owner confirmed receipt:{' '}
                  <strong>{recovery.claimantConfirmed ? 'Yes' : 'Pending'}</strong>
                </p>
              </div>

              {recovery.status !== 'completed' &&
                ((isFinder && !recovery.finderConfirmed) ||
                  (isClaimant && !recovery.claimantConfirmed)) && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleConfirmHandover}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700"
                  >
                    {isFinder ? 'Confirm Handover' : 'Confirm Receipt'}
                  </button>
                )}
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
