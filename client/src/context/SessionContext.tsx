import React, { createContext, useContext, useEffect, useState } from 'react';
import { apiRequest, ensureSessionToken } from '../services/api';
import { UserProfile } from '../types/models';

interface SessionContextValue {
  uid: string | null;
  profile: UserProfile | null;
  loading: boolean;
  refreshProfile: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | undefined>(undefined);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [uid, setUid] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchProfile = async () => {
    try {
      const data = await apiRequest<{ profile: UserProfile }>('/users/me');
      setProfile(data.profile);
    } catch {
      setProfile(null);
    }
  };

  useEffect(() => {
    let active = true;
    ensureSessionToken()
      .then(async (session) => {
        if (!active) return;
        setUid(session.uid);
        await fetchProfile();
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <SessionContext.Provider
      value={{
        uid,
        profile,
        loading,
        refreshProfile: fetchProfile,
      }}
    >
      {children}
    </SessionContext.Provider>
  );
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error('useSession must be used within a SessionProvider');
  }
  return ctx;
}
