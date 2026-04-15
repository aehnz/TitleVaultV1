import { SubmissionPayload, ChangeKind, TopologyEvent } from '@/types/submission';
import { RightsEvent } from '@/types/rights';

export type DetectedChangeKind = ChangeKind | 'RIGHTS_CHANGE' | 'LEASE_CHANGE' | 'MORTGAGE_CHANGE' | 
  'DISPUTE_CHANGE' | 'TOPOLOGY_CHANGE' | 'MULTI_CHANGE' | 'OTHER_CHANGES' | 'SPLIT_COMPONENTS';

export interface ChangeDetectionResult {
  primaryKind: DetectedChangeKind;
  detectedKinds: DetectedChangeKind[];
  autoSummary: string;
}

// Topology event kinds and their mapping to change kinds
const TOPOLOGY_KIND_MAP: Record<string, DetectedChangeKind> = {
  'ADD_FLOOR': 'ADD_FLOOR',
  'UPDATE_FLOOR_GEOMETRY': 'GEOMETRY_CORRECTION',
  'UPDATE_COMPONENT_GEOMETRY': 'GEOMETRY_CORRECTION',
  'GEOMETRY_CORRECTION': 'GEOMETRY_CORRECTION',
  'DEMOLISH_FLOOR': 'DEACTIVATE_COMPONENT',
  'DEACTIVATE_COMPONENT': 'DEACTIVATE_COMPONENT',
  'MERGE_COMPONENTS': 'MERGE_COMPONENTS',
  'SPLIT_COMPONENT': 'SPLIT_COMPONENTS',
  'ADD_COMPONENT': 'ADD_FLOOR', // Treat as structural addition
  'ADD_COMMON_AREA': 'ADD_FLOOR',
};

// Rights event kinds and their mapping
const RIGHTS_KIND_MAP: Record<string, DetectedChangeKind> = {
  'TRANSFER_OWNERSHIP': 'RIGHTS_CHANGE',
  'ADD_OWNERSHIP': 'RIGHTS_CHANGE',
  'ADD_LEASE': 'LEASE_CHANGE',
  'END_LEASE': 'LEASE_CHANGE',
  'ADD_MORTGAGE': 'MORTGAGE_CHANGE',
  'RELEASE_MORTGAGE': 'MORTGAGE_CHANGE',
  'OPEN_DISPUTE': 'DISPUTE_CHANGE',
  'RESOLVE_DISPUTE': 'DISPUTE_CHANGE',
  'ADD_OCCUPANCY': 'RIGHTS_CHANGE',
  'ADD_EASEMENT': 'RIGHTS_CHANGE',
};

/**
 * Find new topology events added in the draft (compared to parent)
 */
function getNewTopologyEvents(
  draftEvents: TopologyEvent[],
  parentEvents: TopologyEvent[]
): TopologyEvent[] {
  const parentEventIds = new Set(parentEvents.map(e => e.event_id));
  return draftEvents.filter(e => !parentEventIds.has(e.event_id));
}

/**
 * Find new rights events added in the draft
 */
function getNewRightsEvents(
  draftEvents: RightsEvent[],
  parentEvents: RightsEvent[]
): RightsEvent[] {
  const parentEventIds = new Set(parentEvents.map(e => e.event_id));
  return draftEvents.filter(e => 
    !parentEventIds.has(e.event_id) && 
    e.origin === 'DRAFT' && 
    e.draft_state !== 'UNDONE'
  );
}

/**
 * Generate auto-summary for topology events
 */
function summarizeTopologyEvents(events: TopologyEvent[], submission: SubmissionPayload): string[] {
  const summaries: string[] = [];
  
  for (const event of events) {
    const target = event.target;
    const payload = event.payload;
    
    switch (event.kind) {
      case 'ADD_FLOOR': {
        const building = submission.buildings.find(b => b.building_id === payload?.building_id);
        summaries.push(`Added Floor ${payload?.floor_id || target?.id} (Level ${payload?.level}) to Building ${building?.name || payload?.building_id}.`);
        break;
      }
      case 'ADD_COMPONENT': {
        const floor = submission.floors.find(f => f.floor_id === payload?.floor_id);
        summaries.push(`Added Component ${payload?.component_id || target?.id} (${payload?.type}) on Floor ${floor?.label || payload?.floor_id}.`);
        break;
      }
      case 'UPDATE_FLOOR_GEOMETRY':
      case 'UPDATE_COMPONENT_GEOMETRY':
      case 'GEOMETRY_CORRECTION': {
        summaries.push(`Corrected geometry of ${target?.kind || 'entity'} ${target?.id}.`);
        break;
      }
      case 'DEACTIVATE_COMPONENT': {
        summaries.push(`Deactivated component ${target?.id || payload?.component_id}.`);
        break;
      }
      case 'DEMOLISH_FLOOR': {
        summaries.push(`Demolished floor ${target?.id || payload?.floor_id}.`);
        break;
      }
      case 'MERGE_COMPONENTS': {
        const inputs = event.inputs?.join(', ') || 'multiple components';
        summaries.push(`Merged ${inputs} into ${event.output}.`);
        break;
      }
      case 'SPLIT_COMPONENT': {
        summaries.push(`Split component ${target?.id} into new units.`);
        break;
      }
      default:
        summaries.push(`Topology change: ${event.kind} on ${target?.id || 'unknown'}.`);
    }
  }
  
  return summaries;
}

/**
 * Generate auto-summary for rights events
 */
function summarizeRightsEvents(events: RightsEvent[]): string[] {
  const summaries: string[] = [];
  
  for (const event of events) {
    const targetId = event.target.id;
    // Type-safe access to payload properties
    const payload = event.payload;
    const holder = 
      ('holder' in payload ? payload.holder : '') || 
      ('mortgagor' in payload ? payload.mortgagor : '') || 
      ('claimant' in payload ? payload.claimant : '') || 
      'unknown';
    
    switch (event.kind) {
      case 'TRANSFER_OWNERSHIP':
      case 'ADD_OWNERSHIP':
        summaries.push(`${event.kind === 'TRANSFER_OWNERSHIP' ? 'Transferred' : 'Added'} ownership of ${targetId} to ${holder}.`);
        break;
      case 'ADD_LEASE': {
        const lessee = 'lessee' in payload ? payload.lessee : holder;
        summaries.push(`Added lease on ${targetId} to ${lessee}.`);
        break;
      }
      case 'END_LEASE':
        summaries.push(`Ended lease on ${targetId}.`);
        break;
      case 'ADD_MORTGAGE': {
        const mortgagee = 'mortgagee' in payload ? payload.mortgagee : holder;
        summaries.push(`Added mortgage on ${targetId} by ${mortgagee}.`);
        break;
      }
      case 'RELEASE_MORTGAGE':
        summaries.push(`Released mortgage on ${targetId}.`);
        break;
      case 'OPEN_DISPUTE': {
        const claimant = 'claimant' in payload ? payload.claimant : 'unknown';
        summaries.push(`Opened dispute on ${targetId} by ${claimant}.`);
        break;
      }
      case 'RESOLVE_DISPUTE':
        summaries.push(`Resolved dispute on ${targetId}.`);
        break;
      default:
        summaries.push(`Rights change: ${event.kind} on ${targetId}.`);
    }
  }
  
  return summaries;
}

/**
 * Detect change kind from draft submission compared to parent
 */
export function detectChangeKind(
  draft: SubmissionPayload | null,
  parent: SubmissionPayload | null
): ChangeDetectionResult {
  // Guard against null submissions
  if (!draft) {
    return {
      primaryKind: 'OTHER_CHANGES',
      detectedKinds: [],
      autoSummary: 'Auto-summary:\n- No changes detected yet. Add topology or rights events to generate summary.\n\nSurveyor notes:\n(You can edit or add more context here.)',
    };
  }

  const detectedKinds: Set<DetectedChangeKind> = new Set();
  const topologySummaries: string[] = [];
  const rightsSummaries: string[] = [];
  
  // Get new events (compare to parent if available)
  const newTopologyEvents = parent 
    ? getNewTopologyEvents(draft.topology_events || [], parent.topology_events || [])
    : draft.topology_events || [];
    
  const newRightsEvents = parent
    ? getNewRightsEvents(draft.rights_events || [], parent.rights_events || [])
    : (draft.rights_events || []).filter(e => e.origin === 'DRAFT' && e.draft_state !== 'UNDONE');

  // Detect topology-driven changes (highest priority)
  for (const event of newTopologyEvents) {
    const mappedKind = TOPOLOGY_KIND_MAP[event.kind];
    if (mappedKind) {
      detectedKinds.add(mappedKind);
    } else {
      detectedKinds.add('TOPOLOGY_CHANGE');
    }
  }
  
  // Generate topology summaries
  if (newTopologyEvents.length > 0) {
    topologySummaries.push(...summarizeTopologyEvents(newTopologyEvents, draft));
  }
  
  // Detect rights-only changes (if no topology changes)
  for (const event of newRightsEvents) {
    const mappedKind = RIGHTS_KIND_MAP[event.kind];
    if (mappedKind) {
      detectedKinds.add(mappedKind);
    } else {
      detectedKinds.add('RIGHTS_CHANGE');
    }
  }
  
  // Generate rights summaries
  if (newRightsEvents.length > 0) {
    rightsSummaries.push(...summarizeRightsEvents(newRightsEvents));
  }
  
  // Determine primary kind
  let primaryKind: DetectedChangeKind = 'OTHER_CHANGES';
  const kindsArray = Array.from(detectedKinds);
  
  if (kindsArray.length === 0) {
    primaryKind = 'OTHER_CHANGES';
  } else if (kindsArray.length === 1) {
    primaryKind = kindsArray[0];
  } else {
    // Multiple change types
    primaryKind = 'MULTI_CHANGE';
  }
  
  // Build auto-summary
  const summaryLines: string[] = [];
  
  if (topologySummaries.length > 0) {
    summaryLines.push('- Topology:');
    topologySummaries.forEach(s => summaryLines.push(`  • ${s}`));
  }
  
  if (rightsSummaries.length > 0) {
    summaryLines.push('- Rights:');
    rightsSummaries.forEach(s => summaryLines.push(`  • ${s}`));
  }
  
  if (summaryLines.length === 0) {
    summaryLines.push('- No changes detected yet. Add topology or rights events to generate summary.');
  }
  
  const autoSummary = `Auto-summary:\n${summaryLines.join('\n')}\n\nSurveyor notes:\n(You can edit or add more context here.)`;
  
  return {
    primaryKind,
    detectedKinds: kindsArray,
    autoSummary,
  };
}

/**
 * Convert detected change kind to canonical ChangeKind for storage
 */
export function toCanonicalChangeKind(detected: DetectedChangeKind): ChangeKind {
  switch (detected) {
    case 'ADD_FLOOR':
      return 'ADD_FLOOR';
    case 'GEOMETRY_CORRECTION':
      return 'GEOMETRY_CORRECTION';
    case 'DEACTIVATE_COMPONENT':
      return 'DEACTIVATE_COMPONENT';
    case 'MERGE_COMPONENTS':
      return 'MERGE_COMPONENTS';
    case 'SPLIT_COMPONENTS':
    case 'RIGHTS_CHANGE':
    case 'LEASE_CHANGE':
    case 'MORTGAGE_CHANGE':
    case 'DISPUTE_CHANGE':
    case 'TOPOLOGY_CHANGE':
    case 'MULTI_CHANGE':
    case 'OTHER_CHANGES':
    default:
      return 'MISC';
  }
}

/**
 * Get human-readable label for change kind
 */
export function getChangeKindLabel(kind: DetectedChangeKind): string {
  const labels: Record<DetectedChangeKind, string> = {
    'ADD_FLOOR': 'Add Floor',
    'GEOMETRY_CORRECTION': 'Geometry Correction',
    'DEACTIVATE_COMPONENT': 'Deactivate Component',
    'MERGE_COMPONENTS': 'Merge Components',
    'SPLIT_COMPONENTS': 'Split Component',
    'RIGHTS_CHANGE': 'Rights Change',
    'LEASE_CHANGE': 'Lease Change',
    'MORTGAGE_CHANGE': 'Mortgage Change',
    'DISPUTE_CHANGE': 'Dispute Change',
    'TOPOLOGY_CHANGE': 'Topology Change',
    'MULTI_CHANGE': 'Multiple Changes',
    'OTHER_CHANGES': 'Other Changes',
    'MISC': 'Other Changes',
  };
  return labels[kind] || 'Unknown';
}
