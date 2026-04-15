import { Submission, InboxItem } from '../types';
import { supabase } from '@/lib/supabase';

export const SubmissionRepo = {
  /**
   * Get all submissions in the audit queue (status = SUBMITTED)
   */
  async getQueue(): Promise<InboxItem[]> {
    try {
      const { data: rows, error } = await supabase
        .from('submissions')
        .select('submission_id')
        .eq('status', 'SUBMITTED');

      if (error || !rows) return [];

      const results: InboxItem[] = [];
      for (const row of rows) {
        const { data, error: rpcError } = await supabase.rpc('load_full_submission', {
          p_submission_id: row.submission_id,
        });
        if (rpcError || !data) continue;

        const s = data as unknown as Submission;
        results.push({
          submission_id: s.meta.submission_id,
          parcel_id: s.parcel.parcel_id,
          parcel_name: s.parcel.name,
          status: s.meta.status,
          change_kind: s.meta.change_kind,
          submitted_by: s.meta.created_by,
          submitted_at: s.meta.created_at,
          revision_number: s.meta.revision_number,
          event_counts: {
            topology: s.topology_events?.length || 0,
            rights: s.rights_events?.length || 0,
          },
        });
      }
      return results;
    } catch (error) {
      console.error('Failed to get queue:', error);
      return [];
    }
  },

  /**
   * Get submissions by status (for registrar inbox)
   */
  async listByStatus(statuses: string[]): Promise<Submission[]> {
    try {
      const { data: rows, error } = await supabase
        .from('submissions')
        .select('submission_id')
        .in('status', statuses);

      if (error || !rows) return [];

      const results: Submission[] = [];
      for (const row of rows) {
        const { data, error: rpcError } = await supabase.rpc('load_full_submission', {
          p_submission_id: row.submission_id,
        });
        if (!rpcError && data) {
          results.push(data as unknown as Submission);
        }
      }
      return results;
    } catch (error) {
      console.error('Failed to list by status:', error);
      return [];
    }
  },

  /**
   * Get a submission by ID
   */
  async getById(id: string): Promise<Submission | null> {
    try {
      const { data, error } = await supabase.rpc('load_full_submission', {
        p_submission_id: id,
      });

      if (error || !data) return null;
      return data as unknown as Submission;
    } catch (error) {
      console.error('Failed to get by id:', error);
      return null;
    }
  },

  /**
   * Get the parent submission of a revision
   */
  async getParent(submission: Submission): Promise<Submission | null> {
    if (!submission.meta.parent_submission_id) {
      return null;
    }
    return this.getById(submission.meta.parent_submission_id);
  },

  /**
   * Update a submission's status and lock state
   */
  async updateStatus(
    submissionId: string,
    status: Submission['meta']['status'],
    locked: boolean,
    returnComment?: string
  ): Promise<void> {
    try {
      const updateData: Record<string, unknown> = {
        status,
        locked,
        updated_at: new Date().toISOString(),
      };

      if (returnComment !== undefined) {
        updateData.return_comment = returnComment;
      }

      // Also update audit_trail
      const { data: currentSub } = await supabase
        .from('submissions')
        .select('status, audit_trail')
        .eq('submission_id', submissionId)
        .single();

      if (currentSub) {
        const trail = (currentSub.audit_trail as any[]) || [];
        trail.push({
          from: currentSub.status,
          to: status,
          ts: new Date().toISOString(),
          note: returnComment || null,
        });
        updateData.audit_trail = trail;
      }

      const { error } = await supabase
        .from('submissions')
        .update(updateData)
        .eq('submission_id', submissionId);

      if (error) throw error;
    } catch (error) {
      console.error('Failed to update status:', error);
      throw error;
    }
  },

  /**
   * Reset demo data (no-op in Supabase)
   */
  async resetDemo(): Promise<void> {
    console.warn('resetDemo is a no-op with Supabase backend');
  },
};
