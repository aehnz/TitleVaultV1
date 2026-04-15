/**
 * Rights Engine - Computes claims from append-only events
 * This is the core logic for the immutable rights system
 * CRITICAL: This engine enforces append-only immutability rules
 * 
 * KEY RULES:
 * - RULE 4: Auto-compute ACTIVE/ENDED for all right categories
 * - RULE 5: No auto-cascade - explicit propagation only
 * - RULE 7: Approval consistency
 * - RULE 0: APPROVED submissions are fully read-only
 */

import { DocRef } from '@/types/document';
import {
  RightsEvent,
  RightsEventKind,
  ComputedClaims,
  ComputedOwnership,
  ComputedLease,
  ComputedOccupancy,
  ComputedMortgage,
  ComputedDispute,
  ComputedEasement,
  OwnershipPayload,
  LeasePayload,
  OccupancyPayload,
  MortgagePayload,
  DisputePayload,
  EasementPayload,
  ClaimStatus,
  EventOrigin,
  TargetLevel,
} from '@/types/rights';

/**
 * Get only ACTIVE draft events (filter out UNDONE events)
 */
export function getActiveEvents(events: RightsEvent[]): RightsEvent[] {
  return events.filter(e => {
    // Approved baseline events are always included
    if (e.origin === 'APPROVED_BASELINE') return true;
    // Draft events only included if not UNDONE
    if (e.origin === 'DRAFT') {
      return e.draft_state !== 'UNDONE';
    }
    // Legacy events without origin are included
    return true;
  });
}

/**
 * Compute all claims from a list of rights events
 * This is a PURE FUNCTION - events in, claims out
 * Only processes ACTIVE events (excludes UNDONE draft events)
 */
export function computeClaimsFromEvents(events: RightsEvent[]): ComputedClaims {
  // Filter to only active events
  const activeEvents = getActiveEvents(events);
  
  // Sort events by timestamp
  const sortedEvents = [...activeEvents].sort((a, b) => 
    new Date(a.ts).getTime() - new Date(b.ts).getTime()
  );

  const ownership: ComputedOwnership[] = [];
  const leases: ComputedLease[] = [];
  const occupancies: ComputedOccupancy[] = [];
  const mortgages: ComputedMortgage[] = [];
  const disputes: ComputedDispute[] = [];
  const easements: ComputedEasement[] = [];

  for (const event of sortedEvents) {
    switch (event.kind) {
      case 'ADD_OWNERSHIP': {
        const payload = event.payload as OwnershipPayload;
        // Check if adding ownership for the same target - end any prior ACTIVE ownerships
        // This enforces: only one ACTIVE ownership per target at any time
        const targetKey = `${event.target.level}:${event.target.id}`;
        ownership.forEach(o => {
          if (o.status === 'ACTIVE' && `${o.target.level}:${o.target.id}` === targetKey) {
            // Mark as superseded (ended by the new ownership)
            o.status = 'ENDED';
            o.end_date = event.ts.split('T')[0];
            o.end_event_id = event.event_id;
          }
        });
        ownership.push({
          id: `own_${event.event_id}`,
          target: event.target,
          holder: payload.holder,
          share: payload.share,
          status: 'ACTIVE',
          start_date: event.ts.split('T')[0],
          source_event_id: event.event_id,
        });
        break;
      }

      case 'TRANSFER_OWNERSHIP': {
        const payload = event.payload as OwnershipPayload;
        // CRITICAL: End ALL prior active ownerships for this target (only one ACTIVE allowed per target)
        const targetKey = `${event.target.level}:${event.target.id}`;
        ownership.forEach(o => {
          if (o.status === 'ACTIVE' && `${o.target.level}:${o.target.id}` === targetKey) {
            o.status = 'TRANSFERRED';
            o.end_date = event.ts.split('T')[0];
            o.end_event_id = event.event_id;
          }
        });
        // Add new ownership - this becomes the only ACTIVE ownership for this target
        ownership.push({
          id: `own_${event.event_id}`,
          target: event.target,
          holder: payload.holder,
          share: payload.share,
          status: 'ACTIVE',
          start_date: event.ts.split('T')[0],
          source_event_id: event.event_id,
        });
        break;
      }

      case 'ADD_LEASE': {
        const payload = event.payload as LeasePayload;
        // RULE 4: Auto-end any prior active lease for same target
        const targetKey = `${event.target.level}:${event.target.id}`;
        leases.forEach(l => {
          if (l.status === 'ACTIVE' && `${l.target.level}:${l.target.id}` === targetKey) {
            l.status = 'ENDED';
            l.end_date = event.ts.split('T')[0];
            l.end_event_id = event.event_id;
          }
        });
        leases.push({
          id: `lease_${event.event_id}`,
          target: event.target,
          lessor: payload.lessor,
          lessee: payload.lessee,
          rent_amount: payload.rent_amount,
          status: 'ACTIVE',
          start_date: payload.start_date || event.ts.split('T')[0],
          end_date: payload.end_date,
          source_event_id: event.event_id,
        });
        break;
      }

      case 'END_LEASE': {
        const targetKey = `${event.target.level}:${event.target.id}`;
        // End ALL active leases for this target
        leases.forEach(l => {
          if (l.status === 'ACTIVE' && `${l.target.level}:${l.target.id}` === targetKey) {
            l.status = 'ENDED';
            l.end_date = event.ts.split('T')[0];
            l.end_event_id = event.event_id;
          }
        });
        break;
      }

      case 'ADD_OCCUPANCY': {
        const payload = event.payload as OccupancyPayload;
        // RULE 4: Auto-end any prior active occupancy for same target
        const targetKey = `${event.target.level}:${event.target.id}`;
        occupancies.forEach(o => {
          if (o.status === 'ACTIVE' && `${o.target.level}:${o.target.id}` === targetKey) {
            o.status = 'ENDED';
            o.end_date = event.ts.split('T')[0];
            o.end_event_id = event.event_id;
          }
        });
        occupancies.push({
          id: `occ_${event.event_id}`,
          target: event.target,
          occupant: payload.occupant,
          purpose: payload.purpose,
          status: 'ACTIVE',
          start_date: event.ts.split('T')[0],
          source_event_id: event.event_id,
        });
        break;
      }

      case 'END_OCCUPANCY': {
        const targetKey = `${event.target.level}:${event.target.id}`;
        // End ALL active occupancies for this target
        occupancies.forEach(o => {
          if (o.status === 'ACTIVE' && `${o.target.level}:${o.target.id}` === targetKey) {
            o.status = 'ENDED';
            o.end_date = event.ts.split('T')[0];
            o.end_event_id = event.event_id;
          }
        });
        break;
      }

      case 'ADD_MORTGAGE': {
        const payload = event.payload as MortgagePayload;
        // RULE 4: Auto-end any prior active mortgage for same target (replacement mortgage)
        const targetKey = `${event.target.level}:${event.target.id}`;
        mortgages.forEach(m => {
          if (m.status === 'ACTIVE' && `${m.target.level}:${m.target.id}` === targetKey) {
            m.status = 'RELEASED';
            m.end_date = event.ts.split('T')[0];
            m.end_event_id = event.event_id;
          }
        });
        mortgages.push({
          id: `mort_${event.event_id}`,
          target: event.target,
          mortgagor: payload.mortgagor,
          mortgagee: payload.mortgagee,
          principal: payload.principal,
          registration_no: payload.registration_no,
          status: 'ACTIVE',
          start_date: event.ts.split('T')[0],
          source_event_id: event.event_id,
        });
        break;
      }

      case 'RELEASE_MORTGAGE': {
        const targetKey = `${event.target.level}:${event.target.id}`;
        // Release ALL active mortgages for this target
        mortgages.forEach(m => {
          if (m.status === 'ACTIVE' && `${m.target.level}:${m.target.id}` === targetKey) {
            m.status = 'RELEASED';
            m.end_date = event.ts.split('T')[0];
            m.end_event_id = event.event_id;
          }
        });
        break;
      }

      case 'OPEN_DISPUTE': {
        const payload = event.payload as DisputePayload;
        disputes.push({
          id: `disp_${event.event_id}`,
          target: event.target,
          claimant: payload.claimant,
          respondent: payload.respondent,
          case_no: payload.case_no,
          nature: payload.nature,
          status: 'ACTIVE',
          start_date: event.ts.split('T')[0],
          source_event_id: event.event_id,
        });
        break;
      }

      case 'RESOLVE_DISPUTE': {
        const payload = event.payload as DisputePayload;
        const targetKey = `${event.target.level}:${event.target.id}`;
        const activeDispute = disputes.find(
          d => d.status === 'ACTIVE' && `${d.target.level}:${d.target.id}` === targetKey
        );
        if (activeDispute) {
          activeDispute.status = 'RESOLVED';
          activeDispute.end_date = event.ts.split('T')[0];
          activeDispute.resolution = payload.resolution;
          activeDispute.end_event_id = event.event_id;
        }
        break;
      }

      case 'ADD_EASEMENT': {
        const payload = event.payload as EasementPayload;
        // RULE 4: Auto-end any prior easement of same nature for same target (replacement)
        const targetKey = `${event.target.level}:${event.target.id}`;
        easements.forEach(e => {
          if (e.status === 'ACTIVE' && `${e.target.level}:${e.target.id}` === targetKey && e.nature === payload.nature) {
            e.status = 'ENDED';
            e.end_date = event.ts.split('T')[0];
            e.end_event_id = event.event_id;
          }
        });
        easements.push({
          id: `ease_${event.event_id}`,
          target: event.target,
          beneficiary: payload.beneficiary,
          nature: payload.nature,
          status: 'ACTIVE',
          start_date: event.ts.split('T')[0],
          source_event_id: event.event_id,
        });
        break;
      }

      case 'END_EASEMENT': {
        const targetKey = `${event.target.level}:${event.target.id}`;
        // End ALL active easements for this target
        easements.forEach(e => {
          if (e.status === 'ACTIVE' && `${e.target.level}:${e.target.id}` === targetKey) {
            e.status = 'ENDED';
            e.end_date = event.ts.split('T')[0];
            e.end_event_id = event.event_id;
          }
        });
        break;
      }
    }
  }

  return { ownership, leases, occupancies, mortgages, disputes, easements };
}

/**
 * Compute baseline claims from APPROVED_BASELINE events only
 */
export function computeBaselineClaims(events: RightsEvent[]): ComputedClaims {
  const baselineEvents = events.filter(e => e.origin === 'APPROVED_BASELINE');
  return computeClaimsFromEvents(baselineEvents);
}

/**
 * Get all active claims (status === 'ACTIVE')
 */
export function getActiveClaims(claims: ComputedClaims): ComputedClaims {
  return {
    ownership: claims.ownership.filter(c => c.status === 'ACTIVE'),
    leases: claims.leases.filter(c => c.status === 'ACTIVE'),
    occupancies: claims.occupancies.filter(c => c.status === 'ACTIVE'),
    mortgages: claims.mortgages.filter(c => c.status === 'ACTIVE'),
    disputes: claims.disputes.filter(c => c.status === 'ACTIVE'),
    easements: claims.easements.filter(c => c.status === 'ACTIVE'),
  };
}

/**
 * Get claim count summary
 */
export function getClaimCounts(claims: ComputedClaims): Record<string, { active: number; total: number }> {
  return {
    ownership: {
      active: claims.ownership.filter(c => c.status === 'ACTIVE').length,
      total: claims.ownership.length,
    },
    leases: {
      active: claims.leases.filter(c => c.status === 'ACTIVE').length,
      total: claims.leases.length,
    },
    occupancies: {
      active: claims.occupancies.filter(c => c.status === 'ACTIVE').length,
      total: claims.occupancies.length,
    },
    mortgages: {
      active: claims.mortgages.filter(c => c.status === 'ACTIVE').length,
      total: claims.mortgages.length,
    },
    disputes: {
      active: claims.disputes.filter(c => c.status === 'ACTIVE').length,
      total: claims.disputes.length,
    },
    easements: {
      active: claims.easements.filter(c => c.status === 'ACTIVE').length,
      total: claims.easements.length,
    },
  };
}

/**
 * Create a unique event ID
 */
export function createEventId(): string {
  return `evt_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
}

/**
 * Create a rights event with proper structure
 * New events are always DRAFT origin with ACTIVE state
 */
export function createRightsEvent(
  kind: RightsEventKind,
  targetLevel: string,
  targetId: string,
  payload: Record<string, any>,
  docs: DocRef[] = [],
  note?: string,
  createdBy?: string
): RightsEvent {
  const now = new Date().toISOString();
  return {
    event_id: createEventId(),
    kind,
    ts: now,
    target: {
      level: targetLevel as any,
      id: targetId,
    },
    payload: payload as any,
    docs,
    note,
    created_at: now,
    created_by: createdBy,
    origin: 'DRAFT',
    draft_state: 'ACTIVE',
  };
}

/**
 * Mark events as APPROVED_BASELINE (called when submission is approved)
 */
export function markEventsAsBaseline(events: RightsEvent[]): RightsEvent[] {
  return events.map(e => ({
    ...e,
    origin: 'APPROVED_BASELINE' as EventOrigin,
    draft_state: undefined,
  }));
}

/**
 * Undo a draft event (sets draft_state to UNDONE)
 * CRITICAL: Only DRAFT origin events can be undone
 */
export function undoEvent(events: RightsEvent[], eventId: string): RightsEvent[] {
  return events.map(e => {
    if (e.event_id === eventId && e.origin === 'DRAFT') {
      return { ...e, draft_state: 'UNDONE' as const };
    }
    return e;
  });
}

/**
 * Restore an undone draft event (sets draft_state to ACTIVE)
 */
export function restoreEvent(events: RightsEvent[], eventId: string): RightsEvent[] {
  return events.map(e => {
    if (e.event_id === eventId && e.origin === 'DRAFT' && e.draft_state === 'UNDONE') {
      return { ...e, draft_state: 'ACTIVE' as const };
    }
    return e;
  });
}

/**
 * Get draft events only
 */
export function getDraftEvents(events: RightsEvent[]): RightsEvent[] {
  return events.filter(e => e.origin === 'DRAFT');
}

/**
 * Get baseline events only
 */
export function getBaselineEvents(events: RightsEvent[]): RightsEvent[] {
  return events.filter(e => e.origin === 'APPROVED_BASELINE');
}

/**
 * Check if a submission allows undo/restore operations
 */
export function canModifyDraftEvents(submissionStatus: string): boolean {
  return submissionStatus === 'DRAFT' || submissionStatus === 'RETURNED';
}

/**
 * Get status badge color
 */
export function getClaimStatusColor(status: ClaimStatus): string {
  switch (status) {
    case 'ACTIVE': return 'hsl(145, 65%, 40%)';      // Green
    case 'ENDED': return 'hsl(0, 0%, 60%)';          // Gray
    case 'TRANSFERRED': return 'hsl(200, 70%, 50%)'; // Blue
    case 'RESOLVED': return 'hsl(280, 50%, 50%)';    // Purple
    case 'RELEASED': return 'hsl(45, 90%, 50%)';     // Yellow
    default: return 'hsl(0, 0%, 60%)';
  }
}

/**
 * Format target for display
 */
export function formatTarget(target: { level: string; id: string }): string {
  return `${target.level.toLowerCase()}: ${target.id}`;
}

/**
 * Check if there are any changes from baseline
 */
export function hasChangesFromBaseline(events: RightsEvent[]): boolean {
  return events.some(e => e.origin === 'DRAFT' && e.draft_state === 'ACTIVE');
}

/**
 * Get count of active draft changes
 */
export function getActiveDraftCount(events: RightsEvent[]): number {
  return events.filter(e => e.origin === 'DRAFT' && e.draft_state === 'ACTIVE').length;
}

/**
 * Get count of undone draft changes
 */
export function getUndoneDraftCount(events: RightsEvent[]): number {
  return events.filter(e => e.origin === 'DRAFT' && e.draft_state === 'UNDONE').length;
}
