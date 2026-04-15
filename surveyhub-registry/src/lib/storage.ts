import { SubmissionPayload, SubmissionStatus } from '@/types/submission';
import { supabase } from './supabase';

// ============================================
// AUTH
// ============================================

export interface AuthUser {
  email: string;
  name: string;
  id: string;
  role: string;
}

export const getAuthUser = (): AuthUser | null => {
  const data = localStorage.getItem('surveyor_auth_user');
  return data ? JSON.parse(data) : null;
};

export const setAuthUser = (user: AuthUser): void => {
  localStorage.setItem('surveyor_auth_user', JSON.stringify(user));
};

export const clearAuthUser = (): void => {
  localStorage.removeItem('surveyor_auth_user');
};

export const loginUser = async (email: string, password: string): Promise<AuthUser | null> => {
  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error || !data.user) {
      console.error('Login error:', error?.message);
      return null;
    }

    // Fetch profile
    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', data.user.id)
      .single();

    const authUser: AuthUser = {
      email: data.user.email!,
      name: profile?.full_name || data.user.email!,
      id: data.user.id,
      role: profile?.role || 'SURVEYOR',
    };
    return authUser;
  } catch (error) {
    console.error('Login error:', error);
    return null;
  }
};

export const signupUser = async (email: string, password: string, name: string): Promise<AuthUser | null> => {
  try {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: name,
          role: 'SURVEYOR',
        },
      },
    });
    if (error || !data.user) {
      console.error('Signup error:', error?.message);
      return null;
    }

    const authUser: AuthUser = {
      email: data.user.email!,
      name: name,
      id: data.user.id,
      role: 'SURVEYOR',
    };
    return authUser;
  } catch (error) {
    console.error('Signup error:', error);
    return null;
  }
};

// ============================================
// SUBMISSIONS — All operations via Supabase RPC
// ============================================

export const getSubmissions = async (email?: string): Promise<SubmissionPayload[]> => {
  try {
    // Get list of submission_ids with optional email filter
    let query = supabase.from('submissions').select('submission_id, status, created_by_email');

    if (email) {
      query = query.eq('created_by_email', email);
    }

    const { data: submissionRows, error } = await query;

    if (error || !submissionRows) {
      console.error('Get submissions error:', error);
      return [];
    }

    // Load each full submission via RPC
    const results: SubmissionPayload[] = [];
    for (const row of submissionRows) {
      const { data, error: rpcError } = await supabase.rpc('load_full_submission', {
        p_submission_id: row.submission_id,
      });
      if (!rpcError && data) {
        results.push(data as unknown as SubmissionPayload);
      }
    }

    return results;
  } catch (error) {
    console.error('Get submissions error:', error);
    return [];
  }
};

export const saveSubmission = async (submission: SubmissionPayload): Promise<boolean> => {
  try {
    const { data, error } = await supabase.rpc('save_full_submission', {
      payload: submission as unknown as Record<string, unknown>,
    });

    if (error) {
      console.error('Save submission error:', error);
      return false;
    }
    return true;
  } catch (error) {
    console.error('Save submission error:', error);
    return false;
  }
};

export const getSubmission = async (id: string): Promise<SubmissionPayload | null> => {
  try {
    const { data, error } = await supabase.rpc('load_full_submission', {
      p_submission_id: id,
    });

    if (error || !data) {
      console.error('Get submission error:', error);
      return null;
    }

    return data as unknown as SubmissionPayload;
  } catch (error) {
    console.error('Get submission error:', error);
    return null;
  }
};

export const deleteSubmission = async (id: string): Promise<boolean> => {
  try {
    const { error } = await supabase.rpc('delete_full_submission', {
      p_submission_id: id,
    });

    if (error) {
      console.error('Delete submission error:', error);
      return false;
    }
    return true;
  } catch (error) {
    console.error('Delete submission error:', error);
    return false;
  }
};

export const getSubmissionCounts = async () => {
  const submissions = await getSubmissions();
  return {
    drafts: submissions.filter(s => s.meta.status === 'DRAFT').length,
    submitted: submissions.filter(s => s.meta.status === 'SUBMITTED').length,
    returned: submissions.filter(s => s.meta.status === 'RETURNED').length,
    approved: submissions.filter(s => s.meta.status === 'APPROVED').length,
    errors: 0,
  };
};
