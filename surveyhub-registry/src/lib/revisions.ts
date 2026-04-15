import { SubmissionPayload, ChangeKind, Floor } from '@/types/submission';
import { v4 as uuidv4 } from 'uuid';

/**
 * Check if a submission is locked (read-only)
 */
export const isSubmissionLocked = (submission: SubmissionPayload): boolean => {
  // Explicit lock flag takes priority
  if (submission.meta.locked === true) return true;

  // APPROVED is always locked. 
  // SUBMITTED is now editable by the creator UNLESS explicitly locked.
  return submission.meta.status === 'APPROVED';
};

/**
 * Check if a submission can be edited
 */
export const isSubmissionEditable = (submission: SubmissionPayload): boolean => {
  if (submission.meta.locked === true) return false;

  // DRAFT, RETURNED, and SUBMITTED (unless locked) are editable
  return ['DRAFT', 'RETURNED', 'SUBMITTED'].includes(submission.meta.status);
};

/**
 * Create a new revision from an approved submission
 */
export const createRevisionFromApproved = (
  parentSubmission: SubmissionPayload,
  changeKind: ChangeKind,
  changeNote: string,
  userId: string
): SubmissionPayload => {
  // Validate parent is approved
  if (parentSubmission.meta.status !== 'APPROVED') {
    throw new Error('Can only create revisions from approved submissions');
  }

  const now = new Date().toISOString();
  const newId = `sub_rev_${Date.now()}_${uuidv4().slice(0, 8)}`;

  // Deep clone the entire payload
  const revision: SubmissionPayload = JSON.parse(JSON.stringify(parentSubmission));

  // Update meta for the new revision
  revision.meta = {
    ...revision.meta,
    submission_id: newId,
    status: 'DRAFT',
    parent_submission_id: parentSubmission.meta.submission_id,
    change_kind: changeKind,
    change_note: changeNote,
    revision_number: (parentSubmission.meta.revision_number ?? 1) + 1,
    locked: false,
    created_at: now,
    updated_at: now,
    created_by: userId,
    return_comment: undefined, // Clear any previous return comments
  };

  return revision;
};

/**
 * Walk up the parent chain to find the original base submission ID
 */
export const getBaseSubmissionId = (
  submission: SubmissionPayload,
  allSubmissions: SubmissionPayload[]
): string => {
  let current = submission;
  let iterations = 0;
  const maxIterations = 100; // Prevent infinite loops

  while (current.meta.parent_submission_id && iterations < maxIterations) {
    const parent = allSubmissions.find(
      s => s.meta.submission_id === current.meta.parent_submission_id
    );
    if (!parent) break;
    current = parent;
    iterations++;
  }

  return current.meta.submission_id;
};

/**
 * Find all submissions in a revision chain (base + all descendants)
 * Sorted by revision_number
 */
export const findRevisionChain = (
  baseSubmissionId: string,
  allSubmissions: SubmissionPayload[]
): SubmissionPayload[] => {
  // First, find the actual base submission (walk up if needed)
  const baseSubmission = allSubmissions.find(s => s.meta.submission_id === baseSubmissionId);
  if (!baseSubmission) return [];

  const actualBaseId = getBaseSubmissionId(baseSubmission, allSubmissions);

  // Now collect all submissions that are either the base or have the base in their parent chain
  const chain: SubmissionPayload[] = [];

  for (const sub of allSubmissions) {
    const subBaseId = getBaseSubmissionId(sub, allSubmissions);
    if (subBaseId === actualBaseId) {
      chain.push(sub);
    }
  }

  // Sort by revision number
  return chain.sort((a, b) =>
    (a.meta.revision_number ?? 1) - (b.meta.revision_number ?? 1)
  );
};

/**
 * Generate a unique floor ID without collisions
 */
export const generateUniqueFloorId = (
  level: number,
  existingFloors: Floor[]
): string => {
  const prefix = level < 0 ? `fl_b${Math.abs(level)}` : `fl_${level}`;

  // Check if base ID is free
  if (!existingFloors.some(f => f.floor_id === prefix)) {
    return prefix;
  }

  // Find next available suffix
  let counter = 1;
  while (existingFloors.some(f => f.floor_id === `${prefix}_${counter}`)) {
    counter++;
    if (counter > 1000) {
      // Fallback to timestamp-based ID
      return `fl_${level}_${Date.now()}`;
    }
  }

  return `${prefix}_${counter}`;
};

/**
 * Generate a unique geometry ID
 */
export const generateUniqueGeomId = (
  prefix: string,
  existingGeomStore: Record<string, any>
): string => {
  const baseId = `geom_${prefix}_${Date.now()}`;

  if (!existingGeomStore[baseId]) {
    return baseId;
  }

  let counter = 1;
  while (existingGeomStore[`${baseId}_${counter}`]) {
    counter++;
  }

  return `${baseId}_${counter}`;
};

/**
 * Get parent submission info for display
 */
export const getParentSubmissionInfo = (
  submission: SubmissionPayload,
  allSubmissions: SubmissionPayload[]
): { name: string; id: string } | null => {
  if (!submission.meta.parent_submission_id) return null;

  const parent = allSubmissions.find(
    s => s.meta.submission_id === submission.meta.parent_submission_id
  );

  if (!parent) {
    return {
      id: submission.meta.parent_submission_id,
      name: 'Unknown (may be deleted)'
    };
  }

  return {
    id: parent.meta.submission_id,
    name: parent.parcel.name || 'Untitled'
  };
};
