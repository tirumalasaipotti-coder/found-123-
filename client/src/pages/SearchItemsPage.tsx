import React, { useEffect, useState } from 'react';
import { Search, MapPin, Calendar } from 'lucide-react';
import { Layout } from '../components/Layout';
import { StatusBadge } from '../components/StatusBadge';
import { apiRequest } from '../services/api';
import { ITEM_CATEGORIES, ITEM_STATUSES, ItemReport } from '../types/models';

export function SearchItemsPage() {
  const [items, setItems] = useState<ItemReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [type, setType] = useState<'all' | 'lost' | 'found'>('all');
  const [category, setCategory] = useState('All');
  const [status, setStatus] = useState('All');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const fetchItems = async (targetPage = page) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        type,
        category,
        status,
        query,
        page: String(targetPage),
        limit: '9',
      });
      const data = await apiRequest<{
        items: ItemReport[];
        pagination: { page: number; totalPages: number };
      }>(`/reports?${params.toString()}`);
      setItems(data.items);
      setPage(data.pagination.page);
      setTotalPages(data.pagination.totalPages);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchItems(1);
  }, [type, category, status]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchItems(1);
  };

  return (
    <Layout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Search Lost &amp; Found Items</h1>
          <p className="text-sm text-slate-600 mt-1">
            Browse public listings. Sensitive verification details are always kept hidden.
          </p>
        </div>

        <form
          onSubmit={handleSearchSubmit}
          className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3"
        >
          <div className="lg:col-span-2 relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by item name, description, or location..."
              className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
            />
          </div>

          <select
            aria-label="Filter by report type"
            value={type}
            onChange={(e) => setType(e.target.value as 'all' | 'lost' | 'found')}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            <option value="all">All Types</option>
            <option value="lost">Lost Only</option>
            <option value="found">Found Only</option>
          </select>

          <select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            <option value="All">All Categories</option>
            {ITEM_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <div className="flex gap-2">
            <select
              aria-label="Filter by status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="All">All Statuses</option>
              {ITEM_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700"
            >
              Search
            </button>
          </div>
        </form>

        {loading ? (
          <div className="py-12 text-center text-sm text-slate-500">Searching items...</div>
        ) : items.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
            No items matched your filters.
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {items.map((item) => (
                <article
                  key={item.reportId}
                  className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm flex flex-col"
                >
                  {item.imageUrl ? (
                    <img
                      src={item.imageUrl}
                      alt={item.itemName}
                      className="h-44 w-full object-cover bg-slate-100"
                    />
                  ) : (
                    <div className="h-44 w-full bg-slate-100 flex items-center justify-center text-xs text-slate-400">
                      No image provided
                    </div>
                  )}
                  <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-xs font-bold uppercase px-2 py-0.5 rounded ${
                            item.type === 'lost'
                              ? 'bg-red-50 text-red-700'
                              : 'bg-teal-50 text-teal-700'
                          }`}
                        >
                          {item.type}
                        </span>
                        <StatusBadge status={item.status} />
                      </div>
                      <h2 className="font-semibold text-slate-900 text-lg">{item.itemName}</h2>
                      <p className="text-xs font-medium text-brand-700">{item.category}</p>
                      <p className="text-sm text-slate-600 line-clamp-2">{item.description}</p>
                    </div>

                    <div className="pt-2 border-t border-slate-100 text-xs text-slate-500 space-y-1">
                      <p className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-slate-400" />
                        <span className="truncate">{item.location}</span>
                      </p>
                      <p className="flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-slate-400" />
                        <span>{item.date}</span>
                      </p>
                    </div>
                  </div>
                </article>
              ))}
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-2 pt-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => fetchItems(page - 1)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm disabled:opacity-50"
                >
                  Previous
                </button>
                <span className="text-sm text-slate-600">
                  Page {page} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => fetchItems(page + 1)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </Layout>
  );
}
