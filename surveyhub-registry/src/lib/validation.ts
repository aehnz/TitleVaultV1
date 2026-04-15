import { SubmissionPayload, ValidationResult } from '@/types/submission';

export const validateSubmission = (submission: SubmissionPayload): ValidationResult => {
  const critical: string[] = [];
  const warnings: string[] = [];

  // Critical validations (block submit)
  
  // Check anchors
  if (submission.parcel.anchors.length < 3) {
    critical.push('Parcel requires at least 3 geo anchors');
  }

  // Check parcel boundary
  if (!submission.parcel.boundary_geom || !submission.geometry_store[submission.parcel.boundary_geom]) {
    critical.push('Parcel boundary geometry is missing');
  }

  // Check buildings
  for (const building of submission.buildings) {
    if (!building.footprint_geom || !submission.geometry_store[building.footprint_geom]) {
      critical.push(`Building "${building.name}" is missing footprint geometry`);
    }
  }

  // Check floors
  for (const floor of submission.floors) {
    if (!floor.outline_geom || !submission.geometry_store[floor.outline_geom]) {
      critical.push(`Floor "${floor.label}" is missing outline geometry`);
    }
  }

  // Check components
  for (const component of submission.components) {
    if (!component.geom_ref || !submission.geometry_store[component.geom_ref]) {
      critical.push(`Component "${component.label}" is missing geometry`);
    }
  }

  // Check required documents for certain claims
  for (const claim of submission.claims) {
    if (['OWNERSHIP', 'LEASE', 'DISPUTE'].includes(claim.kind) && claim.docs.length === 0) {
      critical.push(`Claim "${claim.claim_id}" of type ${claim.kind} requires supporting documents`);
    }
  }

  // Warnings (don't block, but notify)
  
  // Check for empty parcel name
  if (!submission.parcel.name.trim()) {
    warnings.push('Parcel name is empty');
  }

  // Check for buildings without floors
  for (const building of submission.buildings) {
    const hasFloors = submission.floors.some(f => f.building_id === building.building_id);
    if (!hasFloors) {
      warnings.push(`Building "${building.name}" has no floors defined`);
    }
  }

  // Check for floors without components
  for (const floor of submission.floors) {
    const hasComponents = submission.components.some(c => c.floor_id === floor.floor_id);
    if (!hasComponents) {
      warnings.push(`Floor "${floor.label}" has no components defined`);
    }
  }

  return {
    valid: critical.length === 0,
    critical,
    warnings
  };
};

export const parsePolygon = (input: string): [number, number][] | null => {
  try {
    const parsed = JSON.parse(input);
    if (Array.isArray(parsed) && parsed.every(p => Array.isArray(p) && p.length === 2)) {
      return parsed as [number, number][];
    }
    return null;
  } catch {
    return null;
  }
};

export const formatPolygon = (polygon: [number, number][]): string => {
  return JSON.stringify(polygon);
};
