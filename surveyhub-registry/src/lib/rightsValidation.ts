// Rights Validation - Block invalid events before creation
// RULE 6: Validate rights events before they can be appended

import {
  RightsEvent,
  RightsEventKind,
  TargetLevel,
} from '@/types/rights';
import { SubmissionPayload } from '@/types/submission';
import { computeClaimsFromEvents, getActiveEvents } from './rightsEngine';

export interface RightsValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

/**
 * Validate a rights event before creation
 * RULE 6: Block invalid events
 */
export function validateRightsEvent(
  kind: RightsEventKind,
  targetLevel: TargetLevel,
  targetId: string,
  payload: Record<string, any>,
  submission: SubmissionPayload
): RightsValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // Get current effective claims
  const events = submission.rights_events || [];
  const effectiveClaims = computeClaimsFromEvents(events);

  // 6a: Check holder is not empty for ownership
  if ((kind === 'ADD_OWNERSHIP' || kind === 'TRANSFER_OWNERSHIP') && !payload.holder?.trim()) {
    errors.push('Holder is required for ownership events');
  }

  // 6b: Check previous_holder matches for TRANSFER_OWNERSHIP
  if (kind === 'TRANSFER_OWNERSHIP') {
    const targetKey = `${targetLevel}:${targetId}`;
    const currentOwnership = effectiveClaims.ownership.find(
      o => o.status === 'ACTIVE' && `${o.target.level}:${o.target.id}` === targetKey
    );
    
    if (!currentOwnership) {
      // Allow transfer if no baseline ownership - this creates initial ownership
      warnings.push('No existing ownership found for this target. Consider using ADD_OWNERSHIP instead.');
    } else if (payload.previous_holder && payload.previous_holder !== currentOwnership.holder) {
      errors.push(`Previous holder "${payload.previous_holder}" does not match current owner "${currentOwnership.holder}"`);
    }
  }

  // 6c: Validate share for ownership (0-1 range)
  if ((kind === 'ADD_OWNERSHIP' || kind === 'TRANSFER_OWNERSHIP')) {
    const share = parseFloat(payload.share);
    if (isNaN(share) || share < 0 || share > 1) {
      errors.push('Ownership share must be between 0 and 1');
    }
  }

  // 6d: Validate lease term (start < end)
  if (kind === 'ADD_LEASE') {
    if (!payload.lessor?.trim()) {
      errors.push('Lessor is required');
    }
    if (!payload.lessee?.trim()) {
      errors.push('Lessee is required');
    }
    if (payload.start_date && payload.end_date) {
      if (new Date(payload.start_date) >= new Date(payload.end_date)) {
        errors.push('Lease start date must be before end date');
      }
    }
  }

  // 6e: Validate target entity exists
  if (!validateTargetExists(targetLevel, targetId, submission)) {
    errors.push(`Target ${targetLevel}:${targetId} does not exist in submission`);
  }

  // 6f: Validate occupancy
  if (kind === 'ADD_OCCUPANCY' && !payload.occupant?.trim()) {
    errors.push('Occupant is required');
  }

  // 6g: Validate mortgage
  if (kind === 'ADD_MORTGAGE') {
    if (!payload.mortgagor?.trim()) {
      errors.push('Mortgagor (owner) is required');
    }
    if (!payload.mortgagee?.trim()) {
      errors.push('Mortgagee (lender) is required');
    }
  }

  // 6h: Validate dispute
  if (kind === 'OPEN_DISPUTE') {
    if (!payload.claimant?.trim()) {
      errors.push('Claimant is required');
    }
    if (!payload.respondent?.trim()) {
      errors.push('Respondent is required');
    }
    if (!payload.nature?.trim()) {
      errors.push('Nature of dispute is required');
    }
  }

  // 6i: Validate easement
  if (kind === 'ADD_EASEMENT') {
    if (!payload.beneficiary?.trim()) {
      errors.push('Beneficiary is required');
    }
    if (!payload.nature?.trim()) {
      errors.push('Nature of easement is required');
    }
  }

  // 6j: Check for terminating events that have nothing to terminate
  const terminatingKinds = ['END_LEASE', 'END_OCCUPANCY', 'RELEASE_MORTGAGE', 'RESOLVE_DISPUTE', 'END_EASEMENT'];
  if (terminatingKinds.includes(kind)) {
    const targetKey = `${targetLevel}:${targetId}`;
    let hasActive = false;

    switch (kind) {
      case 'END_LEASE':
        hasActive = effectiveClaims.leases.some(
          l => l.status === 'ACTIVE' && `${l.target.level}:${l.target.id}` === targetKey
        );
        break;
      case 'END_OCCUPANCY':
        hasActive = effectiveClaims.occupancies.some(
          o => o.status === 'ACTIVE' && `${o.target.level}:${o.target.id}` === targetKey
        );
        break;
      case 'RELEASE_MORTGAGE':
        hasActive = effectiveClaims.mortgages.some(
          m => m.status === 'ACTIVE' && `${m.target.level}:${m.target.id}` === targetKey
        );
        break;
      case 'RESOLVE_DISPUTE':
        hasActive = effectiveClaims.disputes.some(
          d => d.status === 'ACTIVE' && `${d.target.level}:${d.target.id}` === targetKey
        );
        break;
      case 'END_EASEMENT':
        hasActive = effectiveClaims.easements.some(
          e => e.status === 'ACTIVE' && `${e.target.level}:${e.target.id}` === targetKey
        );
        break;
    }

    if (!hasActive) {
      warnings.push(`No active ${kind.replace('END_', '').replace('RELEASE_', '').replace('RESOLVE_', '').toLowerCase()} found to terminate on this target`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

/**
 * Check if a target entity exists in the submission
 */
function validateTargetExists(
  level: TargetLevel,
  id: string,
  submission: SubmissionPayload
): boolean {
  switch (level) {
    case 'PARCEL':
      return submission.parcel.parcel_id === id;
    case 'BUILDING':
      return submission.buildings.some(b => b.building_id === id);
    case 'FLOOR':
      return submission.floors.some(f => f.floor_id === id);
    case 'UNIT':
    case 'COMMON_AREA':
      return submission.components.some(c => c.component_id === id);
    default:
      return false;
  }
}

/**
 * Validate ownership shares for a target sum to 1.0 (or 100%)
 * Returns warnings if shares don't add up correctly
 */
export function validateOwnershipShares(
  targetLevel: TargetLevel,
  targetId: string,
  submission: SubmissionPayload
): { valid: boolean; totalShare: number } {
  const events = submission.rights_events || [];
  const claims = computeClaimsFromEvents(events);
  
  const targetKey = `${targetLevel}:${targetId}`;
  const activeOwnerships = claims.ownership.filter(
    o => o.status === 'ACTIVE' && `${o.target.level}:${o.target.id}` === targetKey
  );

  const totalShare = activeOwnerships.reduce((sum, o) => sum + o.share, 0);
  
  // Allow for floating point tolerance
  const valid = Math.abs(totalShare - 1.0) < 0.001;
  
  return { valid, totalShare };
}
