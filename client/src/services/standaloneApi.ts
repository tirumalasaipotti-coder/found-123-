import { ItemReport, NotificationRecord, UserProfile } from '../types/models';

const STORE_KEY = 'findback_standalone_store_v1';

interface StandaloneStore {
  profile: UserProfile;
  reports: ItemReport[];
  notifications: NotificationRecord[];
}

function loadStore(): StandaloneStore {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return JSON.parse(raw) as StandaloneStore;
  } catch {
    // ignore parse error
  }
  const initial: StandaloneStore = {
    profile: {
      uid: 'local-user',
      name: 'Guest User',
      email: '',
      phone: '',
      role: 'user',
      createdAt: new Date().toISOString(),
    },
    reports: [],
    notifications: [],
  };
  localStorage.setItem(STORE_KEY, JSON.stringify(initial));
  return initial;
}

function saveStore(store: StandaloneStore): void {
  localStorage.setItem(STORE_KEY, JSON.stringify(store));
}

export async function handleStandaloneRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const body = options.body ? JSON.parse(String(options.body)) : {};
  const store = loadStore();

  if (path === '/users/me') {
    return { profile: store.profile } as T;
  }

  if (path === '/users/profile' && method === 'POST') {
    store.profile = {
      ...store.profile,
      name: body.name || store.profile.name,
      email: body.email ?? store.profile.email,
      phone: body.phone ?? store.profile.phone,
      updatedAt: new Date().toISOString(),
    };
    saveStore(store);
    return { profile: store.profile } as T;
  }

  if (path === '/users/dashboard') {
    const lost = store.reports.filter((r) => r.type === 'lost');
    const found = store.reports.filter((r) => r.type === 'found');
    return {
      stats: {
        totalLost: lost.length,
        totalFound: found.length,
        possibleMatches: 0,
        recoveredItems: store.reports.filter((r) => r.status === 'Returned').length,
        unreadNotifications: store.notifications.filter((n) => !n.read).length,
      },
      recentReports: [...store.reports].reverse().slice(0, 6),
      recentMatches: [],
    } as T;
  }

  if (path === '/uploads' && method === 'POST') {
    return { imageUrl: `data:${body.mimeType || 'image/jpeg'};base64,${String(body.imageBase64 || '').replace(/^data:image\/\w+;base64,/, '')}` } as T;
  }

  if (path === '/reports' && method === 'POST') {
    const report: ItemReport = {
      reportId: crypto.randomUUID(),
      type: body.type,
      userId: store.profile.uid,
      itemName: body.itemName,
      category: body.category,
      description: body.description,
      imageUrl: body.imageUrl || '',
      characteristics: body.characteristics || '',
      privateDetails: body.privateDetails,
      color: body.color,
      brand: body.brand,
      date: body.date,
      time: body.time || '',
      location: body.location,
      coordinates: body.coordinates ?? null,
      contactPreference: body.contactPreference || { method: 'in_app', allowShareAfterVerification: true },
      status: 'Available',
      createdAt: new Date().toISOString(),
    };
    store.reports.push(report);
    saveStore(store);
    return { report, matchesFound: 0, matches: [] } as T;
  }

  if (path === '/reports/mine') {
    return {
      lostItems: store.reports.filter((r) => r.type === 'lost').reverse(),
      foundItems: store.reports.filter((r) => r.type === 'found').reverse(),
    } as T;
  }

  if (path.startsWith('/reports?') || path === '/reports') {
    const qs = new URLSearchParams(path.split('?')[1] || '');
    const type = qs.get('type') || 'all';
    const category = qs.get('category') || 'All';
    const status = qs.get('status') || 'All';
    const q = (qs.get('query') || '').toLowerCase();

    let items = [...store.reports].reverse();
    if (type !== 'all') items = items.filter((i) => i.type === type);
    if (category !== 'All') items = items.filter((i) => i.category === category);
    if (status !== 'All') items = items.filter((i) => i.status === status);
    if (q) {
      items = items.filter((i) =>
        `${i.itemName} ${i.description} ${i.location} ${i.category}`.toLowerCase().includes(q)
      );
    }
    return { items, pagination: { page: 1, limit: 50, total: items.length, totalPages: 1 } } as T;
  }

  if (path.startsWith('/reports/') && method === 'DELETE') {
    const reportId = path.split('/').pop();
    store.reports = store.reports.filter((r) => r.reportId !== reportId);
    saveStore(store);
    return { success: true } as T;
  }

  if (path === '/matches') return { matches: [] } as T;
  if (path === '/notifications') return { notifications: store.notifications } as T;
  if (path === '/recoveries') return { recoveries: [] } as T;

  return {} as T;
}
