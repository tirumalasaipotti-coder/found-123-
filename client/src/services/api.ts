import { signInAnonymously } from 'firebase/auth';
import { auth, isFirebaseConfigured } from '../config/firebase';
import { handleStandaloneRequest } from './standaloneApi';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';
const TOKEN_KEY = 'findback_session_token';
const UID_KEY = 'findback_session_uid';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

let pendingSessionPromise: Promise<{ uid: string; token: string; isFirebase: boolean }> | null =
  null;

export async function ensureSessionToken(): Promise<{
  uid: string;
  token: string;
  isFirebase: boolean;
}> {
  if (isFirebaseConfigured && auth) {
    if (auth.currentUser) {
      const idToken = await auth.currentUser.getIdToken();
      return { uid: auth.currentUser.uid, token: idToken, isFirebase: true };
    }

    if (!pendingSessionPromise) {
      pendingSessionPromise = signInAnonymously(auth)
        .then(async (cred) => {
          const idToken = await cred.user.getIdToken();
          return { uid: cred.user.uid, token: idToken, isFirebase: true };
        })
        .catch(() => fallbackLocalSession())
        .finally(() => {
          pendingSessionPromise = null;
        });
    }
    return pendingSessionPromise;
  }

  return fallbackLocalSession();
}

async function fallbackLocalSession(): Promise<{
  uid: string;
  token: string;
  isFirebase: boolean;
}> {
  const existingToken = localStorage.getItem(TOKEN_KEY);
  const existingUid = localStorage.getItem(UID_KEY);
  if (existingToken && existingUid) {
    return { uid: existingUid, token: existingToken, isFirebase: false };
  }

  const res = await fetch(`${API_BASE}/session`, {
    method: 'POST',
    headers: existingToken ? { 'X-Session-Token': existingToken } : {},
  });
  if (!res.ok) {
    throw new Error('Failed to initialize session.');
  }
  const data = (await res.json()) as { uid: string; token: string };
  localStorage.setItem(TOKEN_KEY, data.token);
  localStorage.setItem(UID_KEY, data.uid);
  return { ...data, isFirebase: false };
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  if (typeof window !== 'undefined' && window.location.protocol === 'file:') {
    return handleStandaloneRequest<T>(path, options);
  }

  const session = await ensureSessionToken();
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  if (session.isFirebase) {
    headers.set('Authorization', `Bearer ${session.token}`);
  } else {
    headers.set('X-Session-Token', session.token);
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError(
      response.status,
      data.error || `Request failed with status ${response.status}`
    );
  }

  return data as T;
}
