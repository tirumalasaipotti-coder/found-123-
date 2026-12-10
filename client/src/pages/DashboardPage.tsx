import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Bell,
  CheckCircle2,
  PackageCheck,
  PlusCircle,
  Search,
  Sparkles,
} from 'lucide-react';
import { Layout } from '../components/Layout';
import { MatchBadge, StatusBadge } from '../components/StatusBadge';
import { useSession } from '../context/SessionContext';
import { apiRequest } from '../services/api';
import { ItemReport, MatchRecord } from '../types/models';

interface DashboardData {
  stats: {
    totalLost: number;
    totalFound: number;
    possibleMatches: number;
    recoveredItems: number;
    unreadNotifications: number;
  };
  recentReports: ItemReport[];
  recentMatches: MatchRecord[];
}

export function DashboardPage() {
  const { profile } = useSession();
  const location = useLocation();
  const banner = (location.state as { banner?: string } | null)?.banner;

  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<DashboardData>('/users/dashboard')
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const isFirstTime =
    !loading &&
    data &&
    data.stats.totalLost === 0 &&
    data.stats.totalFound === 0;

  return (
    <Layout>
      <div className="space-y-6">
        {banner && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{banner}</span>
          </div>
        )}

        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Welcome{profile?.name && profile.name !== 'Guest User' ? `, ${profile.name}` : ' to FindBack AI'}!
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Report lost or found belongings, run Gemini AI object identification, and track matches &amp; recoveries.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/report-lost"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700"
            >
              <PlusCircle className="h-4 w-4" />
              <span>Report Lost Item</span>
            </Link>
            <Link
              to="/report-found"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-800 text-sm font-semibold hover:bg-slate-50"
            >
              <PlusCircle className="h-4 w-4 text-brand-600" />
              <span>Report Found Item</span>
            </Link>
          </div>
        </div>

        {/* Statistics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              label: 'Lost Items Reported',
              value: data?.stats.totalLost ?? 0,
              color: 'text-blue-600 bg-blue-50',
              icon: Search,
            },
            {
              label: 'Found Items Reported',
              value: data?.stats.totalFound ?? 0,
              color: 'text-indigo-600 bg-indigo-50',
              icon: PlusCircle,
            },
            {
              label: 'AI Possible Matches',
              value: data?.stats.possibleMatches ?? 0,
              color: 'text-amber-600 bg-amber-50',
              icon: Sparkles,
            },
            {
              label: 'Recovered Items',
              value: data?.stats.recoveredItems ?? 0,
              color: 'text-emerald-600 bg-emerald-50',
              icon: PackageCheck,
            },
          ].map((stat) => {
            const Icon = stat.icon;
            return (
              <div
                key={stat.label}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex items-center justify-between"
              >
                <div>
                  <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">
                    {stat.label}
                  </p>
                  <p className="text-2xl font-bold text-slate-900 mt-1">
                    {loading ? '—' : stat.value}
                  </p>
                </div>
                <div className={`h-10 w-10 rounded-xl flex items-center justify-center ${stat.color}`}>
                  <Icon className="h-5 w-5" />
                </div>
              </div>
            );
          })}
        </div>

        {isFirstTime && (
          <div className="bg-brand-50 border border-brand-200 rounded-2xl p-6 space-y-3">
            <h2 className="text-lg font-bold text-brand-900">
              Getting Started with FindBack AI
            </h2>
            <p className="text-sm text-brand-800">
              You haven&apos;t submitted any reports yet. Here&apos;s how to get started:
            </p>
            <ul className="text-sm text-brand-800 list-disc list-inside space-y-1">
              <li>Click <strong>Report Lost Item</strong> if you misplaced a belonging.</li>
              <li>Click <strong>Report Found Item</strong> if you discovered someone else&apos;s item.</li>
              <li>Use your camera or gallery to let <strong>Gemini AI</strong> auto-fill item details.</li>
              <li>Check <strong>AI Possible Matches</strong> and complete private ownership verification to recover items safely.</li>
            </ul>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Recent Reports */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">My Previous Reports</h2>
              <Link to="/history" className="text-sm font-medium text-brand-600 hover:underline">
                View all
              </Link>
            </div>

            {loading ? (
              <p className="text-sm text-slate-500">Loading reports...</p>
            ) : !data?.recentReports.length ? (
              <p className="text-sm text-slate-500 py-4">No reports submitted yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.recentReports.map((rep) => (
                  <div key={rep.reportId} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 truncate">
                        <span className="uppercase text-xs font-bold text-brand-600 mr-2">
                          [{rep.type}]
                        </span>
                        {rep.itemName}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {rep.category} • {rep.location} • {rep.date}
                      </p>
                    </div>
                    <StatusBadge status={rep.status} />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Recent AI Matches */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">AI Possible Matches</h2>
              <Link to="/matches" className="text-sm font-medium text-brand-600 hover:underline">
                View all
              </Link>
            </div>

            {loading ? (
              <p className="text-sm text-slate-500">Loading matches...</p>
            ) : !data?.recentMatches.length ? (
              <p className="text-sm text-slate-500 py-4">
                No AI matches detected yet. Matches appear automatically when similar items are reported.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.recentMatches.map((m) => (
                  <div key={m.matchId} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <MatchBadge label={m.label} score={m.matchScore} />
                      <p className="text-xs text-slate-600 mt-1 truncate">
                        {m.matchReasons?.slice(0, 2).join(' • ') || 'Potential match'}
                      </p>
                    </div>
                    <Link
                      to={`/verifications/${m.matchId}`}
                      className="px-3 py-1.5 rounded-lg bg-brand-50 text-brand-700 text-xs font-semibold hover:bg-brand-100 shrink-0"
                    >
                      Review
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Quick Links */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Link
            to="/search"
            className="bg-white rounded-2xl border border-slate-200 p-4 hover:border-brand-300 flex items-center gap-3 shadow-sm"
          >
            <Search className="h-5 w-5 text-brand-600" />
            <div>
              <p className="font-semibold text-sm text-slate-900">Search Items</p>
              <p className="text-xs text-slate-500">Browse lost &amp; found listings</p>
            </div>
          </Link>
          <Link
            to="/notifications"
            className="bg-white rounded-2xl border border-slate-200 p-4 hover:border-brand-300 flex items-center gap-3 shadow-sm"
          >
            <Bell className="h-5 w-5 text-brand-600" />
            <div>
              <p className="font-semibold text-sm text-slate-900">Notifications</p>
              <p className="text-xs text-slate-500">
                {data?.stats.unreadNotifications || 0} unread alerts
              </p>
            </div>
          </Link>
          <Link
            to="/profile"
            className="bg-white rounded-2xl border border-slate-200 p-4 hover:border-brand-300 flex items-center gap-3 shadow-sm"
          >
            <PackageCheck className="h-5 w-5 text-brand-600" />
            <div>
              <p className="font-semibold text-sm text-slate-900">My Profile &amp; Settings</p>
              <p className="text-xs text-slate-500">Update contact preferences</p>
            </div>
          </Link>
        </div>
      </div>
    </Layout>
  );
}
