import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { AuthUser, getAuthUser, setAuthUser, clearAuthUser, loginUser, signupUser } from '@/lib/storage';
import { supabase } from '@/lib/supabase';
import { useNavigate } from 'react-router-dom';

interface AuthContextType {
  user: AuthUser | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<boolean>;
  signup: (email: string, password: string, name: string) => Promise<boolean>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Check for existing Supabase session first
    const initAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user) {
        // Fetch profile for full user info
        const { data: profile } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', session.user.id)
          .single();

        const authUser: AuthUser = {
          email: session.user.email!,
          name: profile?.full_name || session.user.email!,
          id: session.user.id,
          role: profile?.role || 'SURVEYOR',
        };
        setAuthUser(authUser);
        setUser(authUser);
      } else {
        // Fallback: check localStorage
        const storedUser = getAuthUser();
        setUser(storedUser);
      }
      setIsLoading(false);
    };

    initAuth();

    // Listen for auth state changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (event === 'SIGNED_OUT') {
          clearAuthUser();
          setUser(null);
        } else if (session?.user && event === 'SIGNED_IN') {
          const { data: profile } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', session.user.id)
            .single();

          const authUser: AuthUser = {
            email: session.user.email!,
            name: profile?.full_name || session.user.email!,
            id: session.user.id,
            role: profile?.role || 'SURVEYOR',
          };
          setAuthUser(authUser);
          setUser(authUser);
        }
      }
    );

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const login = async (email: string, password: string): Promise<boolean> => {
    const validUser = await loginUser(email, password);
    if (validUser) {
      setAuthUser(validUser);
      setUser(validUser);
      return true;
    }
    return false;
  };

  const signup = async (email: string, password: string, name: string): Promise<boolean> => {
    const newUser = await signupUser(email, password, name);
    if (newUser) {
      setAuthUser(newUser);
      setUser(newUser);
      return true;
    }
    return false;
  };

  const logout = async () => {
    await supabase.auth.signOut();
    clearAuthUser();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, isLoading, login, signup, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const RequireAuth: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { user, isLoading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!isLoading && !user) {
      navigate('/login');
    }
  }, [user, isLoading, navigate]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-pulse text-muted-foreground">Loading...</div>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  return <>{children}</>;
};
