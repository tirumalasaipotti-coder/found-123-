import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CheckCircle2, Trash2 } from 'lucide-react';
import { Layout } from '../components/Layout';
import { MatchBadge, StatusBadge } from '../components/StatusBadge';
import { apiRequest } from '../services/api';
import { ItemReport, MatchRecord, NotificationRecord } from '../types/models';

type Tab = 'lost' | 'found' | 'matches' | 'pending' | 'recovered' | 'notifications';

export function HistoryPage() {
  const location = useLocation();
  const banner = (location.state as { banner?: string } | null)?.banner;

  const [tab, setTab] = useState<Tab>('lost');
  const [lostItems, setLostItems] = useState<ItemReport[]>([]);
  const [foundItems, setFoundItems] = useState<ItemReport[]>([]);
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [reportsRes, matchesRes, notifRes] = await Promise.all([
        apiRequest<{ lostItems: ItemReport[]; foundItems: ItemReport[] }>('/reports/mine'),
        apiRequest<{ matches: MatchRecord[] }>('/matches'),
        apiRequest<{ notifications: NotificationRecord[] }>('/notifications'),
      ]);
      setLostItems(reportsRes.lostItems);
      setFoundItems(reportsRes.foundItems);
      setMatches(matchesRes.matches);
      setNotifications(notifRes.notifications);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleWithdraw = async (type: 'lost' | 'found', reportId: string) => {
    await apiRequest(`/reports/${type}/${reportId}`, { method: 'DELETE' });
    await loadAll();
  };

  const pendingItems = [...lostItems, ...foundItems].filter(
    (r) => r.status === 'Verification Pending'
  );
  const recoveredItems = [...lostItems, ...foundItems].filter(
    (r) => r.status === 'Returned'
  );

  const tabs: { id: Tab; label: string; count: number }[] = [
    { id: 'lost', label: 'My Lost Items', count: lostItems.length },
    { id: 'found', label: 'My Found Items', count: foundItems.length },
    { id: 'matches', label: 'Previous Matches', count: matches.length },
    { id: 'pending', label: 'Pending Verification', count: pendingItems.length },
    { id: 'recovered', label: 'Recovered Items', count: recoveredItems.length },
    { id: 'notifications', label: 'Notifications', count: notifications.length },
  ];

  const renderReportList = (items: ItemReport[], allowWithdraw = false) =>
    items.length === 0 ? (
      <p className="text-sm text-slate-500 py-6 text-center">No items in this section.</p>
    ) : (
      <div className="divide-y divide-slate-100">
        {items.map((item) => (
          <div key={item.reportId} className="py-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-semibold text-slate-900">{item.itemName}</p>
              <p className="text-xs text-slate-500">
                {item.category} • {item.location} • {item.date}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge status={item.status} />
              {allowWithdraw && item.status !== 'Returned' && (
                <button
                  type="button"
                  onClick={() => handleWithdraw(item.type, item.reportId)}
                  aria-label={`Withdraw ${item.itemName}`}
                  className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    );

  return (
    <Layout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My History &amp; Activity</h1>
          <p className="text-sm text-slate-600 mt-1">
            All records retrieved securely for your account.
          </p>
        </div>

        {banner && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{banner}</span>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                tab === t.id
                  ? 'bg-brand-600 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {t.label} ({t.count})
            </button>
          ))}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          {loading ? (
            <p className="text-sm text-slate-500 py-6 text-center">Loading history...</p>
          ) : tab === 'lost' ? (
            renderReportList(lostItems, true)
          ) : tab === 'found' ? (
            renderReportList(foundItems, true)
          ) : tab === 'pending' ? (
            renderReportList(pendingItems, false)
          ) : tab === 'recovered' ? (
            renderReportList(recoveredItems, false)
          ) : tab === 'matches' ? (
            matches.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">No matches recorded.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {matches.map((m) => (
                  <div key={m.matchId} className="py-4 flex items-center justify-between gap-3">
                    <div>
                      <MatchBadge label={m.label} score={m.matchScore} />
                      <p className="text-xs text-slate-500 mt-1">
                        {m.lostReport?.itemName} ↔ {m.foundReport?.itemName}
                      </p>
                    </div>
                    <Link
                      to={`/verifications/${m.matchId}`}
                      className="px-3 py-1.5 rounded-lg bg-brand-50 text-brand-700 text-xs font-semibold"
                    >
                      Open
                    </Link>
                  </div>
                ))}
              </div>
            )
          ) : notifications.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">No notifications.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {notifications.map((n) => (
                <div key={n.notificationId} className="py-3">
                  <p className="font-semibold text-sm text-slate-900">{n.title}</p>
                  <p className="text-xs text-slate-600">{n.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
