// ============================================
// REGISTRAR SESSION HOOK
// Manages registrar authentication via Supabase Auth
// ============================================

import { useState, useCallback, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { RegistrarSession } from '../types';
import { supabase } from '@/lib/supabase';

interface ExtendedRegistrarSession extends RegistrarSession {
  user_id: string;
}

const SESSION_KEY = 'registrar_session';

export function useRegistrarSession() {
  const [session, setSession] = useState<ExtendedRegistrarSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const navigate = useNavigate();
  const location = useLocation();

  // Load session on mount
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

        if (profile && (profile.role === 'REGISTRAR' || profile.role === 'ADMIN')) {
          const registrarSession: ExtendedRegistrarSession = {
            role: 'REGISTRAR',
            email: supaSession.user.email!,
            login_at: new Date().toISOString(),
            user_id: supaSession.user.id,
          };
          localStorage.setItem(SESSION_KEY, JSON.stringify(registrarSession));
          setSession(registrarSession);
        }
      } else {
        // Fallback: check localStorage
        const stored = localStorage.getItem(SESSION_KEY);
        if (stored) {
          try {
            const parsed = JSON.parse(stored) as ExtendedRegistrarSession;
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
    if (!isLoading && !session && location.pathname !== '/registrar/login') {
      navigate('/registrar/login', { replace: true });
    }
  }, [isLoading, session, location.pathname, navigate]);

  const login = useCallback(async (email: string, password?: string): Promise<boolean> => {
    try {
      if (password) {
        // Full Supabase auth
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error || !data.user) {
          console.error('Registrar login failed:', error?.message);
          return false;
        }

        // Verify role
        const { data: profile } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', data.user.id)
          .single();

        if (!profile || (profile.role !== 'REGISTRAR' && profile.role !== 'ADMIN')) {
          console.error('User does not have REGISTRAR role');
          await supabase.auth.signOut();
          return false;
        }

        const newSession: ExtendedRegistrarSession = {
          role: 'REGISTRAR',
          email: data.user.email!,
          login_at: new Date().toISOString(),
          user_id: data.user.id,
        };
        localStorage.setItem(SESSION_KEY, JSON.stringify(newSession));
        setSession(newSession);
        return true;
      } else {
        // Soft login (backwards compatibility)
        const newSession: ExtendedRegistrarSession = {
          role: 'REGISTRAR',
          email,
          login_at: new Date().toISOString(),
          user_id: '',
        };
        localStorage.setItem(SESSION_KEY, JSON.stringify(newSession));
        setSession(newSession);
        return true;
      }
    } catch (error) {
      console.error('Registrar login error:', error);
      return false;
    }
  }, []);

  const logout = useCallback(async () => {
    await supabase.auth.signOut();
    localStorage.removeItem(SESSION_KEY);
    setSession(null);
    navigate('/registrar/login', { replace: true });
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
export function getRegistrarSession(): ExtendedRegistrarSession | null {
  const stored = localStorage.getItem(SESSION_KEY);
  if (!stored) return null;
  
  try {
    return JSON.parse(stored) as ExtendedRegistrarSession;
  } catch {
    return null;
  }
}
