import { useEffect, useState } from 'react';
import { ShieldCheck, Flag, Trash2, CheckCircle2, XCircle } from 'lucide-react';
import { Layout } from '../components/Layout';
import { StatusBadge } from '../components/StatusBadge';
import { apiRequest } from '../services/api';
import { ItemReport, VerificationRecord } from '../types/models';

interface AdminStats {
  totalUsers: number;
  totalLostReports: number;
  totalFoundReports: number;
  totalMatches: number;
  completedRecoveries: number;
  disputedMatches: number;
}

export function AdminDashboardPage() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [reports, setReports] = useState<ItemReport[]>([]);
  const [disputes, setDisputes] = useState<VerificationRecord[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);

  const loadAdminData = async () => {
    setLoading(true);
    try {
      const [statsRes, reportsRes, disputesRes] = await Promise.all([
        apiRequest<{ stats: AdminStats }>('/admin/stats'),
        apiRequest<{ reports: ItemReport[] }>('/admin/reports'),
        apiRequest<{ disputes: VerificationRecord[] }>('/admin/disputes'),
      ]);
      setStats(statsRes.stats);
      setReports(reportsRes.reports);
      setDisputes(disputesRes.disputes);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdminData();
  }, []);

  const handleFlag = async (rep: ItemReport) => {
    await apiRequest(`/admin/reports/${rep.type}/${rep.reportId}/flag`, {
      method: 'PATCH',
      body: JSON.stringify({
        flagged: !rep.flagged,
        flagReason: rep.flagged ? '' : 'Flagged by administrator for review',
      }),
    });
    await loadAdminData();
  };

  const handleDelete = async (rep: ItemReport) => {
    await apiRequest(`/admin/reports/${rep.type}/${rep.reportId}`, {
      method: 'DELETE',
    });
    await loadAdminData();
  };

  const handleResolveDispute = async (
    verificationId: string,
    resolution: 'approved' | 'rejected'
  ) => {
    await apiRequest(`/admin/disputes/${verificationId}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ resolution }),
    });
    await loadAdminData();
  };

  const filteredReports = reports.filter((r) =>
    `${r.itemName} ${r.category} ${r.location} ${r.type}`
      .toLowerCase()
      .includes(query.toLowerCase())
  );

  return (
    <Layout>
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <ShieldCheck className="h-7 w-7 text-brand-600" />
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Administrator Dashboard</h1>
            <p className="text-sm text-slate-600">
              Platform moderation, disputed ownership resolution, and audit-logged actions.
            </p>
          </div>
        </div>

        {stats && (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Users', value: stats.totalUsers },
              { label: 'Lost Reports', value: stats.totalLostReports },
              { label: 'Found Reports', value: stats.totalFoundReports },
              { label: 'Matches', value: stats.totalMatches },
              { label: 'Recoveries', value: stats.completedRecoveries },
              { label: 'Disputes', value: stats.disputedMatches },
            ].map((s) => (
              <div
                key={s.label}
                className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm"
              >
                <p className="text-xs text-slate-500 font-medium">{s.label}</p>
                <p className="text-xl font-bold text-slate-900 mt-1">{s.value}</p>
              </div>
            ))}
          </div>
        )}

        {/* Disputed Verifications */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
          <h2 className="text-lg font-semibold text-slate-900">Disputed Verifications</h2>
          {disputes.length === 0 ? (
            <p className="text-sm text-slate-500">No disputed verifications pending.</p>
          ) : (
            <div className="space-y-3">
              {disputes.map((d) => (
                <div
                  key={d.verificationId}
                  className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="text-sm">
                    <p className="font-semibold text-slate-900">
                      Match ID: {d.matchId}
                    </p>
                    <p className="text-xs text-slate-600">
                      Answers: {d.privateAnswers.join(' | ')}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleResolveDispute(d.verificationId, 'approved')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => handleResolveDispute(d.verificationId, 'rejected')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* All Reports Moderation */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-slate-900">All Reports</h2>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter reports..."
              className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm w-full sm:w-64"
            />
          </div>

          {loading ? (
            <p className="text-sm text-slate-500">Loading reports...</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredReports.map((rep) => (
                <div
                  key={rep.reportId}
                  className="py-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <p className="font-semibold text-sm text-slate-900">
                      <span className="uppercase text-xs font-bold text-brand-600 mr-2">
                        [{rep.type}]
                      </span>
                      {rep.itemName}
                      {rep.flagged && (
                        <span className="ml-2 px-2 py-0.5 rounded bg-red-100 text-red-700 text-[10px] font-bold">
                          FLAGGED
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-slate-500">
                      {rep.category} • {rep.location} • {rep.date}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <StatusBadge status={rep.status} />
                    <button
                      type="button"
                      onClick={() => handleFlag(rep)}
                      className="p-1.5 rounded-lg border border-slate-200 text-amber-600 hover:bg-amber-50"
                      title={rep.flagged ? 'Unflag report' : 'Flag report'}
                    >
                      <Flag className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(rep)}
                      className="p-1.5 rounded-lg border border-slate-200 text-red-600 hover:bg-red-50"
                      title="Delete report"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
