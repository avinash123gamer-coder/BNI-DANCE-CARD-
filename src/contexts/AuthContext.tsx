import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { createClient, isSupabaseConfigured } from '../../lib/supabase/client.js';
import {
  isMockMode,
  mockGetCurrentMember,
  mockLogin,
  mockLogout,
  mockSignup,
  mockUpdateProfile,
} from '../lib/mockMode.ts';
import {
  ensureOwnProfile,
  formatSupabaseError,
  updateOwnProfile,
} from '../lib/supabaseService.ts';
import { apiFetch } from '../lib/api.ts';
import type { MemberProfile } from '../shared/types.ts';

export interface AppConfig {
  rootDomain: string;
  priceInr: number;
  razorpayKeyId: string | null;
  razorpayConfigured: boolean;
  emailConfigured: boolean;
}

export interface SignupResult {
  member: MemberProfile | null;
  confirmationRequired: boolean;
}

interface AuthContextValue {
  member: MemberProfile | null;
  loading: boolean;
  mockMode: boolean;
  config: AppConfig;
  isPasswordRecovery: boolean;
  refreshMember: () => Promise<MemberProfile | null>;
  loginWithPassword: (email: string, password: string) => Promise<MemberProfile>;
  signupWithPassword: (input: {
    fullName: string;
    email: string;
    mobile: string;
    password: string;
  }) => Promise<SignupResult>;
  logout: () => Promise<void>;
  updateProfile: (input: { fullName?: string; mobile?: string }) => Promise<MemberProfile>;
}

const DEFAULT_CONFIG: AppConfig = {
  rootDomain: 'dancecard.pixelkey.com',
  priceInr: 499,
  razorpayKeyId: null,
  razorpayConfigured: false,
  emailConfigured: false,
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const mockMode = isMockMode();
  const [member, setMember] = useState<MemberProfile | null>(() =>
    mockMode ? mockGetCurrentMember() : null,
  );
  const [loading, setLoading] = useState(!mockMode);
  const [config, setConfig] = useState<AppConfig>(DEFAULT_CONFIG);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);

  const refreshMember = useCallback(async (): Promise<MemberProfile | null> => {
    if (mockMode) {
      const current = mockGetCurrentMember();
      setMember(current);
      return current;
    }
    if (!isSupabaseConfigured()) {
      setMember(null);
      return null;
    }
    try {
      const supabase = createClient();
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData.user) {
        setMember(null);
        return null;
      }
      const profile = await ensureOwnProfile(userData.user);
      setMember(profile);
      return profile;
    } catch {
      setMember(null);
      return null;
    }
  }, [mockMode]);

  useEffect(() => {
    let active = true;
    let initialResolved = false;

    apiFetch<AppConfig>('/api/config', {}, { requireAuth: false })
      .then((cfg) => {
        if (active) setConfig(cfg);
      })
      .catch(() => {
        // Keep safe defaults
      });

    if (mockMode) {
      setMember(mockGetCurrentMember());
      setLoading(false);
      return () => {
        active = false;
      };
    }

    if (!isSupabaseConfigured()) {
      setLoading(false);
      return () => {
        active = false;
      };
    }

    const supabase = createClient();

    async function hydrateUser() {
      try {
        const { data, error } = await supabase.auth.getUser();
        if (!active) return;
        if (error || !data.user) {
          setMember(null);
        } else {
          const profile = await ensureOwnProfile(data.user);
          if (active) setMember(profile);
        }
      } catch {
        if (active) setMember(null);
      } finally {
        initialResolved = true;
        if (active) setLoading(false);
      }
    }

    const { data: listener } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!active) return;

      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
      }

      if (event === 'SIGNED_OUT') {
        setMember(null);
        setLoading(false);
        return;
      }

      if (event === 'INITIAL_SESSION' && !initialResolved) {
        return;
      }

      if (!session?.user) {
        setMember(null);
        setLoading(false);
        return;
      }

      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        try {
          const profile = await ensureOwnProfile(session.user);
          if (active) setMember(profile);
        } catch {
          if (active) setMember(null);
        } finally {
          if (active) setLoading(false);
        }
      }
    });

    void hydrateUser();

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [mockMode]);

  const loginWithPassword = useCallback(
    async (email: string, password: string): Promise<MemberProfile> => {
      if (mockMode) {
        const demoMember = mockLogin(email, password);
        setMember(demoMember);
        return demoMember;
      }
      const supabase = createClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error || !data.user) {
        throw new Error(formatSupabaseError(error, 'Invalid email or password.'));
      }
      const profile = await ensureOwnProfile(data.user);
      setMember(profile);
      return profile;
    },
    [mockMode],
  );

  const signupWithPassword = useCallback(
    async (input: {
      fullName: string;
      email: string;
      mobile: string;
      password: string;
    }): Promise<SignupResult> => {
      if (mockMode) {
        const demoMember = mockSignup(input);
        setMember(demoMember);
        return {
          member: demoMember,
          confirmationRequired: false,
        };
      }
      const supabase = createClient();
      const { data, error } = await supabase.auth.signUp({
        email: input.email.trim(),
        password: input.password,
        options: {
          data: {
            full_name: input.fullName.trim(),
            mobile: input.mobile.trim(),
          },
          emailRedirectTo: `${window.location.origin}/auth/callback?next=/dashboard`,
        },
      });
      if (error) {
        throw new Error(formatSupabaseError(error, 'Unable to create your account.'));
      }

      if (!data.session || !data.user) {
        return {
          member: null,
          confirmationRequired: true,
        };
      }

      const profile = await ensureOwnProfile(data.user);
      const updated =
        profile.mobile !== input.mobile.trim() || profile.fullName !== input.fullName.trim()
          ? await updateOwnProfile(data.user.id, {
              fullName: input.fullName.trim(),
              mobile: input.mobile.trim(),
            }).catch(() => profile)
          : profile;

      setMember(updated);
      return {
        member: updated,
        confirmationRequired: false,
      };
    },
    [mockMode],
  );

  const logout = useCallback(async () => {
    if (mockMode) {
      mockLogout();
      setIsPasswordRecovery(false);
      setMember(null);
      return;
    }
    if (isSupabaseConfigured()) {
      const supabase = createClient();
      await supabase.auth.signOut({ scope: 'local' });
    }
    try {
      await fetch('/auth/logout', { method: 'POST', credentials: 'same-origin' });
    } catch {
      // ignore network error during cookie cleanup
    }
    setIsPasswordRecovery(false);
    setMember(null);
  }, [mockMode]);

  const updateProfile = useCallback(
    async (input: { fullName?: string; mobile?: string }): Promise<MemberProfile> => {
      if (!member) {
        throw new Error('Please sign in to update your profile.');
      }
      const updated = mockMode
        ? mockUpdateProfile(member.id, input)
        : await updateOwnProfile(member.id, input);
      setMember(updated);
      return updated;
    },
    [member, mockMode],
  );

  return (
    <AuthContext.Provider
      value={{
        member,
        loading,
        mockMode,
        config,
        isPasswordRecovery,
        refreshMember,
        loginWithPassword,
        signupWithPassword,
        logout,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
