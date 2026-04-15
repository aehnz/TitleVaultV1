import { TransparencyBundle } from '../types';
import { supabase } from '@/lib/supabase';

export const TransparencyRepo = {
  /**
   * Save a transparency bundle
   */
  async saveBundle(submissionId: string, bundle: TransparencyBundle): Promise<void> {
    try {
      const { error } = await supabase
        .from('transparency_bundles')
        .upsert({
          submission_id: submissionId,
          bundle_data: bundle,
          created_at: new Date().toISOString(),
        }, { onConflict: 'submission_id' });

      if (error) {
        console.error('Failed to save bundle:', error);
        throw error;
      }
    } catch (error) {
      console.error('Failed to save bundle:', error);
      throw error;
    }
  },

  /**
   * Get transparency bundle for a submission
   */
  async getBySubmissionId(submissionId: string): Promise<TransparencyBundle | null> {
    try {
      const { data, error } = await supabase
        .from('transparency_bundles')
        .select('bundle_data')
        .eq('submission_id', submissionId)
        .single();

      if (error || !data) return null;
      return data.bundle_data as unknown as TransparencyBundle;
    } catch (error) {
      console.error('Failed to get bundle:', error);
      return null;
    }
  },

  /**
   * Get all transparency bundles
   */
  async getAll(): Promise<TransparencyBundle[]> {
    try {
      const { data, error } = await supabase
        .from('transparency_bundles')
        .select('bundle_data')
        .order('created_at', { ascending: false });

      if (error || !data) return [];
      return data.map(row => row.bundle_data as unknown as TransparencyBundle);
    } catch (error) {
      console.error('Failed to get all bundles:', error);
      return [];
    }
  },

  /**
   * Clear all bundles (for testing)
   */
  async clearAll(): Promise<void> {
    console.warn('clearAll is a no-op with Supabase backend');
  },
};
