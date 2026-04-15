// ============================================
// AUDITOR SESSION HOOK
// Manages auditor authentication via Supabase Auth
// ============================================

import { useState, useCallback, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { supabase } from '@/lib/supabase';

export interface AuditorSession {
  role: 'AUDITOR';
  email: string;
  login_at: string;
  user_id: string;
}

const SESSION_KEY = 'auditor_session';

export function useAuditorSession() {
  const [session, setSession] = useState<AuditorSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const navigate = useNavigate();
  const location = useLocation();

  // Load session on mount — check Supabase first, fallback to localStorage
  useEffect(() => {
    const initSession = async () => {
      const { data: { session: supaSession } } = await supabase.auth.getSession();
      
      if (supaSession?.user) {
        // Verify role
        const { data: profile } = await supabase
          .from('profiles')
          .select('role, full_name')
          .eq('id', supaSession.user.id)
          .single();

        if (profile && (profile.role === 'AUDITOR' || profile.role === 'ADMIN')) {
          const auditorSession: AuditorSession = {
            role: 'AUDITOR',
            email: supaSession.user.email!,
            login_at: new Date().toISOString(),
            user_id: supaSession.user.id,
          };
          localStorage.setItem(SESSION_KEY, JSON.stringify(auditorSession));
          setSession(auditorSession);
        }
      } else {
        // Fallback: check localStorage
        const stored = localStorage.getItem(SESSION_KEY);
        if (stored) {
          try {
            const parsed = JSON.parse(stored) as AuditorSession;
            setSession(parsed);
          } catch {
            localStorage.removeItem(SESSION_KEY);
          }
        }
      }
      setIsLoading(false);
    };

    initSession();
  }, []);

  // Redirect if not authenticated
  useEffect(() => {
    if (!isLoading && !session && location.pathname !== '/auditor/login') {
      navigate('/auditor/login', { replace: true });
    }
  }, [isLoading, session, location.pathname, navigate]);

  const login = useCallback(async (email: string, password?: string): Promise<boolean> => {
    try {
      if (password) {
        // Full Supabase auth
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error || !data.user) {
          console.error('Auditor login failed:', error?.message);
          return false;
        }

        // Verify role
        const { data: profile } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', data.user.id)
          .single();

        if (!profile || (profile.role !== 'AUDITOR' && profile.role !== 'ADMIN')) {
          console.error('User does not have AUDITOR role');
          await supabase.auth.signOut();
          return false;
        }

        const newSession: AuditorSession = {
          role: 'AUDITOR',
          email: data.user.email!,
          login_at: new Date().toISOString(),
          user_id: data.user.id,
        };
        localStorage.setItem(SESSION_KEY, JSON.stringify(newSession));
        setSession(newSession);
        return true;
      } else {
        // Soft login (backwards compatibility — no password)
        const newSession: AuditorSession = {
          role: 'AUDITOR',
          email,
          login_at: new Date().toISOString(),
          user_id: '',
        };
        localStorage.setItem(SESSION_KEY, JSON.stringify(newSession));
        setSession(newSession);
        return true;
      }
    } catch (error) {
      console.error('Auditor login error:', error);
      return false;
    }
  }, []);

  const logout = useCallback(async () => {
    await supabase.auth.signOut();
    localStorage.removeItem(SESSION_KEY);
    setSession(null);
    navigate('/auditor/login', { replace: true });
  }, [navigate]);

  return {
    session,
    isLoading,
    isAuthenticated: !!session,
    login,
    logout,
  };
}

// Get session without hook (for components that need quick check)
export function getAuditorSession(): AuditorSession | null {
  const stored = localStorage.getItem(SESSION_KEY);
  if (!stored) return null;
  
  try {
    return JSON.parse(stored) as AuditorSession;
  } catch {
    return null;
  }
}
