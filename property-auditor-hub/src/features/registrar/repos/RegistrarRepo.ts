import { RegistrarRecord, RegistrarDecision } from '../types';
import { SubmissionRepo } from '../../auditor/repos/SubmissionRepo';
import { supabase } from '@/lib/supabase';

export const RegistrarRepo = {
  /**
   * Save a registrar record and update submission status
   */
  async saveRecord(record: RegistrarRecord): Promise<void> {
    try {
      // Get current user for registrar_id
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      // Store the registrar record
      const { error: recordError } = await supabase
        .from('registrar_records')
        .upsert({
          record_id: record.record_id,
          submission_id: record.submission_id,
          parent_submission_id: record.parent_submission_id,
          registrar_id: user.id,
          registrar_email: user.email || record.registrar_id,
          decided_at: record.decided_at,
          decision: record.decision,
          reasons: record.reasons,
          notes: record.notes,
          chain_anchor: record.chain_anchor,
        }, { onConflict: 'submission_id' });

      if (recordError) {
        console.error('Failed to save registrar record:', recordError);
        throw recordError;
      }

      // If approved, also save chain anchor to dedicated table
      if (record.decision === 'APPROVED_FINAL' && record.chain_anchor) {
        const anchor = record.chain_anchor;
        await supabase
          .from('chain_anchors')
          .upsert({
            submission_id: record.submission_id,
            tx_hash: anchor.tx_hash,
            bundle_hash: anchor.bundle_hash,
            submission_hash: anchor.submission_hash,
            audit_hash: anchor.audit_hash,
            parent_hash: anchor.parent_hash,
            network: anchor.network || 'DEMO',
            anchored_at: anchor.anchored_at,
          }, { onConflict: 'submission_id' });
      }

      // Determine new status and lock state based on decision
      let newStatus: 'APPROVED' | 'RETURNED' | 'AUDIT_FAILED';
      let locked: boolean;
      let returnComment: string | undefined;

      switch (record.decision) {
        case 'APPROVED_FINAL':
          newStatus = 'APPROVED';
          locked = true;
          break;
        case 'RETURNED':
          newStatus = 'RETURNED';
          locked = false;
          returnComment = record.notes?.public || 'Returned for revision';
          break;
        case 'REJECTED_FINAL':
          newStatus = 'AUDIT_FAILED';
          locked = true;
          break;
        default:
          return;
      }

      // Update the submission status
      await SubmissionRepo.updateStatus(record.submission_id, newStatus, locked, returnComment);
    } catch (error) {
      console.error('Failed to save record:', error);
      throw error;
    }
  },

  /**
   * Get registrar record for a submission
   */
  async getBySubmissionId(submissionId: string): Promise<RegistrarRecord | null> {
    try {
      const { data, error } = await supabase
        .from('registrar_records')
        .select('*')
        .eq('submission_id', submissionId)
        .single();

      if (error || !data) return null;

      return {
        record_id: data.record_id,
        submission_id: data.submission_id,
        parent_submission_id: data.parent_submission_id,
        registrar_id: data.registrar_email,
        decided_at: data.decided_at,
        decision: data.decision as RegistrarDecision,
        reasons: data.reasons,
        notes: data.notes,
        chain_anchor: data.chain_anchor,
      };
    } catch (error) {
      console.error('Failed to get record:', error);
      return null;
    }
  },

  /**
   * Get all registrar records
   */
  async getAll(): Promise<RegistrarRecord[]> {
    try {
      const { data, error } = await supabase
        .from('registrar_records')
        .select('*')
        .order('decided_at', { ascending: false });

      if (error || !data) return [];

      return data.map(row => ({
        record_id: row.record_id,
        submission_id: row.submission_id,
        parent_submission_id: row.parent_submission_id,
        registrar_id: row.registrar_email,
        decided_at: row.decided_at,
        decision: row.decision as RegistrarDecision,
        reasons: row.reasons,
        notes: row.notes,
        chain_anchor: row.chain_anchor,
      }));
    } catch (error) {
      console.error('Failed to get all records:', error);
      return [];
    }
  },

  /**
   * Check if a submission has been processed by registrar
   */
  async hasRecord(submissionId: string): Promise<boolean> {
    const record = await this.getBySubmissionId(submissionId);
    return record !== null;
  },

  /**
   * Clear all records (for testing)
   */
  async clearAll(): Promise<void> {
    console.warn('clearAll is a no-op with Supabase backend');
  },
};
