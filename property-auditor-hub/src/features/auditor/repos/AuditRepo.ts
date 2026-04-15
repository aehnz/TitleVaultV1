import { AuditReport, AuditDecision, SubmissionStatus } from '../types';
import { SubmissionRepo } from './SubmissionRepo';
import { supabase } from '@/lib/supabase';

export const AuditRepo = {
  /**
   * Save an audit decision and update submission status
   */
  async saveDecision(
    submissionId: string,
    auditReport: AuditReport,
    decision: AuditDecision
  ): Promise<void> {
    try {
      // Get current user for auditor_id
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      // Store the audit report
      const { error: reportError } = await supabase
        .from('audit_reports')
        .upsert({
          audit_id: auditReport.audit_id,
          submission_id: auditReport.submission_id,
          parent_submission_id: auditReport.parent_submission_id,
          auditor_id: user.id,
          auditor_email: user.email || auditReport.auditor_id,
          audited_at: auditReport.audited_at,
          decision: auditReport.decision,
          change_kind_detected: auditReport.change_kind_detected,
          summary: auditReport.summary,
          checks: auditReport.checks,
          reasons: auditReport.reasons,
          notes: auditReport.notes,
          integrity: auditReport.integrity,
          fix_hints: auditReport.fix_hints,
        }, { onConflict: 'submission_id' });

      if (reportError) {
        console.error('Failed to save audit report:', reportError);
        throw reportError;
      }

      // Determine new status and lock state based on decision
      let newStatus: SubmissionStatus;
      let locked: boolean;

      switch (decision) {
        case 'PASS':
          newStatus = 'AUDIT_PASSED';
          locked = true;
          break;
        case 'RETURNED':
          newStatus = 'RETURNED';
          locked = false;
          break;
        case 'FAIL':
          newStatus = 'AUDIT_FAILED';
          locked = true;
          break;
        default:
          return;
      }

      // Update the submission status
      await SubmissionRepo.updateStatus(
        submissionId,
        newStatus,
        locked,
        decision === 'RETURNED' ? auditReport.notes.public : undefined
      );
    } catch (error) {
      console.error('Failed to save decision:', error);
      throw error;
    }
  },

  /**
   * Get audit report for a submission
   */
  async getBySubmissionId(submissionId: string): Promise<AuditReport | null> {
    try {
      const { data, error } = await supabase
        .from('audit_reports')
        .select('*')
        .eq('submission_id', submissionId)
        .single();

      if (error || !data) return null;

      // Map DB row to AuditReport interface
      return {
        audit_id: data.audit_id,
        submission_id: data.submission_id,
        parent_submission_id: data.parent_submission_id,
        auditor_id: data.auditor_email,
        audited_at: data.audited_at,
        decision: data.decision as AuditDecision,
        change_kind_detected: data.change_kind_detected,
        summary: data.summary,
        checks: data.checks,
        reasons: data.reasons,
        notes: data.notes,
        integrity: data.integrity,
        fix_hints: data.fix_hints,
      };
    } catch (error) {
      console.error('Failed to get report:', error);
      return null;
    }
  },

  /**
   * Get all audit reports
   */
  async getAll(): Promise<AuditReport[]> {
    try {
      const { data, error } = await supabase
        .from('audit_reports')
        .select('*')
        .order('audited_at', { ascending: false });

      if (error || !data) return [];

      return data.map(row => ({
        audit_id: row.audit_id,
        submission_id: row.submission_id,
        parent_submission_id: row.parent_submission_id,
        auditor_id: row.auditor_email,
        audited_at: row.audited_at,
        decision: row.decision as AuditDecision,
        change_kind_detected: row.change_kind_detected,
        summary: row.summary,
        checks: row.checks,
        reasons: row.reasons,
        notes: row.notes,
        integrity: row.integrity,
        fix_hints: row.fix_hints,
      }));
    } catch (error) {
      console.error('Failed to get all reports:', error);
      return [];
    }
  },

  /**
   * Clear all reports (for testing)
   */
  async clearAll(): Promise<void> {
    console.warn('clearAll is a no-op with Supabase backend');
  },
};
