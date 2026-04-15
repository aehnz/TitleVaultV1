// Canonical JSON Export - Deterministic ordering and approval consistency
// RULES 13, 14, 7: Ensure canonical JSON output

import { SubmissionPayload } from '@/types/submission';
import { RightsEvent, EventOrigin } from '@/types/rights';
import { computeClaimsFromEvents, markEventsAsBaseline } from './rightsEngine';

/**
 * Prepare submission for canonical JSON export
 * RULE 13: Deterministic ordering
 * RULE 14: Include computed claims_current
 * RULE 7: Approval consistency - no DRAFT events in APPROVED submissions
 */
export function prepareCanonicalSubmission(submission: SubmissionPayload): SubmissionPayload {
  // Deep clone to avoid mutating original
  const canonical: SubmissionPayload = JSON.parse(JSON.stringify(submission));

  // Sort rights_events by ts, then event_id
  canonical.rights_events = sortEventsByTimestamp(canonical.rights_events || []);

  // Sort topology_events by ts, then event_id
  canonical.topology_events = sortTopologyEvents(canonical.topology_events || []);

  // Sort floors by level
  canonical.floors = [...canonical.floors].sort((a, b) => a.level - b.level);

  // Sort buildings by building_id
  canonical.buildings = [...canonical.buildings].sort((a, b) => 
    a.building_id.localeCompare(b.building_id)
  );

  // Sort components by floor_id, then component_id
  canonical.components = [...canonical.components].sort((a, b) => {
    const floorCompare = a.floor_id.localeCompare(b.floor_id);
    if (floorCompare !== 0) return floorCompare;
    return a.component_id.localeCompare(b.component_id);
  });

  // Sort documents by doc_id
  canonical.documents = [...canonical.documents].sort((a, b) => 
    a.doc_id.localeCompare(b.doc_id)
  );

  // Compute claims_current as read-only snapshot
  canonical.claims_current = computeClaimsFromEvents(canonical.rights_events);

  // RULE 7: If APPROVED, ensure no DRAFT events remain
  if (canonical.meta.status === 'APPROVED') {
    canonical.rights_events = finalizeEventsForApproval(canonical.rights_events);
  }

  // Ensure all timestamps are full ISO with timezone
  canonical.rights_events = canonical.rights_events.map(e => ({
    ...e,
    ts: ensureIsoTimestamp(e.ts),
    created_at: e.created_at ? ensureIsoTimestamp(e.created_at) : undefined,
  }));

  canonical.topology_events = canonical.topology_events.map(e => ({
    ...e,
    ts: ensureIsoTimestamp(e.ts),
  }));

  // Ensure meta timestamps are ISO
  if (canonical.meta.created_at) {
    canonical.meta.created_at = ensureIsoTimestamp(canonical.meta.created_at);
  }
  if (canonical.meta.updated_at) {
    canonical.meta.updated_at = ensureIsoTimestamp(canonical.meta.updated_at);
  }

  return canonical;
}

/**
 * Sort rights events deterministically by timestamp, then event_id
 */
function sortEventsByTimestamp(events: RightsEvent[]): RightsEvent[] {
  return [...events].sort((a, b) => {
    const tsCompare = new Date(a.ts).getTime() - new Date(b.ts).getTime();
    if (tsCompare !== 0) return tsCompare;
    return a.event_id.localeCompare(b.event_id);
  });
}

/**
 * Sort topology events deterministically
 */
function sortTopologyEvents(events: any[]): any[] {
  return [...events].sort((a, b) => {
    const tsCompare = new Date(a.ts).getTime() - new Date(b.ts).getTime();
    if (tsCompare !== 0) return tsCompare;
    return a.event_id.localeCompare(b.event_id);
  });
}

/**
 * RULE 7: Finalize events for approval
 * - Remove UNDONE draft events entirely
 * - Convert remaining DRAFT events to APPROVED_BASELINE
 * - Remove draft_state field
 */
function finalizeEventsForApproval(events: RightsEvent[]): RightsEvent[] {
  return events
    // Filter out UNDONE draft events
    .filter(e => !(e.origin === 'DRAFT' && e.draft_state === 'UNDONE'))
    // Convert remaining to APPROVED_BASELINE
    .map(e => {
      if (e.origin === 'DRAFT') {
        const { draft_state, ...rest } = e;
        return {
          ...rest,
          origin: 'APPROVED_BASELINE' as EventOrigin,
        };
      }
      return e;
    });
}

/**
 * Ensure timestamp is full ISO format with timezone
 */
function ensureIsoTimestamp(ts: string): string {
  // If already a full ISO timestamp, return as-is
  if (ts.includes('T') && (ts.includes('Z') || ts.includes('+') || ts.includes('-', 10))) {
    return ts;
  }
  
  // If date-only (YYYY-MM-DD), convert to full ISO
  if (/^\d{4}-\d{2}-\d{2}$/.test(ts)) {
    return new Date(ts + 'T00:00:00.000Z').toISOString();
  }
  
  // If partial timestamp, parse and convert
  const date = new Date(ts);
  if (!isNaN(date.getTime())) {
    return date.toISOString();
  }
  
  // Fallback: return original
  return ts;
}

/**
 * Validate geometry references exist in geometry_store
 * RULE 12: Approval consistency for topology
 */
export function validateGeometryReferences(submission: SubmissionPayload): string[] {
  const errors: string[] = [];
  const store = submission.geometry_store || {};

  // Check parcel boundary
  if (submission.parcel.boundary_geom && !store[submission.parcel.boundary_geom]) {
    errors.push(`Parcel boundary geometry "${submission.parcel.boundary_geom}" not found in geometry_store`);
  }

  // Check building footprints
  for (const building of submission.buildings) {
    if (building.footprint_geom && !store[building.footprint_geom]) {
      errors.push(`Building "${building.name}" footprint geometry "${building.footprint_geom}" not found`);
    }
  }

  // Check floor outlines
  for (const floor of submission.floors) {
    if (floor.outline_geom && !store[floor.outline_geom]) {
      errors.push(`Floor "${floor.label}" outline geometry "${floor.outline_geom}" not found`);
    }
  }

  // Check component geometries
  for (const component of submission.components) {
    if (component.geom_ref && !store[component.geom_ref]) {
      errors.push(`Component "${component.label}" geometry "${component.geom_ref}" not found`);
    }
  }

  return errors;
}

/**
 * Get canonical JSON string with proper formatting
 */
export function getCanonicalJsonString(submission: SubmissionPayload): string {
  const canonical = prepareCanonicalSubmission(submission);
  return JSON.stringify(canonical, null, 2);
}
