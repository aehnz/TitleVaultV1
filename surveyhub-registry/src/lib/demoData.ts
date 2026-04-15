import { SubmissionPayload } from '@/types/submission';
import { RightsEvent } from '@/types/rights';
import { DocRef, DocumentsIndex } from '@/types/document';

// Helper to create DocRef from string
const docRef = (id: string, name: string, type: string = 'other'): DocRef => ({
  id,
  name,
  type: type as DocRef['type']
});

// Demo rights events for the sample submission
// These are APPROVED_BASELINE events (already approved)
const DEMO_RIGHTS_EVENTS: RightsEvent[] = [
  {
    event_id: 'evt_demo_001',
    kind: 'ADD_OWNERSHIP',
    ts: '2026-01-10T10:00:00Z',
    target: { level: 'UNIT', id: 'cmp_gf_101' },
    payload: { holder: 'did:user:ali', share: 1.0 },
    docs: [docRef('doc_sale_g101', 'Sale Deed G-101', 'sale_deed')],
    note: 'Initial ownership registration',
    created_at: '2026-01-10T10:00:00Z',
    created_by: 'surveyor@demo.gov',
    origin: 'APPROVED_BASELINE',
  },
];

// Demo documents index (central source of truth)
const DEMO_DOCUMENTS_INDEX: DocumentsIndex = {
  doc_parcel_survey: {
    id: 'doc_parcel_survey',
    name: 'Parcel Survey Report',
    type: 'survey',
    mime: 'application/pdf',
    storage: { provider: 'LOCALHOST', ref: 'local://docs/parcel_survey' },
    hash: 'hash_demo_001',
    created_at: '2026-01-01T10:00:00Z',
    created_by: 'surveyor@demo.gov',
  },
  doc_building_plan: {
    id: 'doc_building_plan',
    name: 'Approved Building Plan',
    type: 'plan',
    mime: 'application/pdf',
    storage: { provider: 'LOCALHOST', ref: 'local://docs/building_plan' },
    hash: 'hash_demo_002',
    created_at: '2026-01-01T10:00:00Z',
    created_by: 'surveyor@demo.gov',
  },
  doc_gf_plan: {
    id: 'doc_gf_plan',
    name: 'Ground Floor Plan',
    type: 'plan',
    mime: 'application/pdf',
    storage: { provider: 'LOCALHOST', ref: 'local://docs/gf_plan' },
    hash: 'hash_demo_003',
    created_at: '2026-01-01T10:00:00Z',
    created_by: 'surveyor@demo.gov',
  },
  doc_f1_plan: {
    id: 'doc_f1_plan',
    name: 'First Floor Plan',
    type: 'plan',
    mime: 'application/pdf',
    storage: { provider: 'LOCALHOST', ref: 'local://docs/f1_plan' },
    hash: 'hash_demo_004',
    created_at: '2026-01-01T10:00:00Z',
    created_by: 'surveyor@demo.gov',
  },
  doc_sale_g101: {
    id: 'doc_sale_g101',
    name: 'Sale Deed G-101',
    type: 'sale_deed',
    mime: 'application/pdf',
    storage: { provider: 'LOCALHOST', ref: 'local://docs/sale_g101' },
    hash: 'hash_demo_005',
    created_at: '2026-01-01T10:00:00Z',
    created_by: 'surveyor@demo.gov',
  },
  doc_agreement_affidavit: {
    id: 'doc_agreement_affidavit',
    name: 'Agreement Affidavit',
    type: 'affidavit',
    mime: 'application/pdf',
    storage: { provider: 'LOCALHOST', ref: '/docs/agreement_affidavit.pdf' },
    hash: 'hash_demo_006',
    created_at: '2026-01-01T10:00:00Z',
    created_by: 'surveyor@demo.gov',
  },
};

export const DEMO_SUBMISSION: SubmissionPayload = {
  meta: {
    submission_id: "sub_demo_001",
    status: "APPROVED",
    created_by: "surveyor@demo.gov",
    schema_version: "v1",
    created_at: "2026-01-01T10:00:00Z",
    updated_at: "2026-01-20T15:30:00Z"
  },
  parcel: {
    parcel_id: "prc_demo_001",
    name: "Utara Parcel Demo",
    ref_frame: { type: "local_planar", units: "m" },
    anchors: [
      { id: "A1", wgs84: [23.0225, 72.5712], local_xy: [0, 0] },
      { id: "A2", wgs84: [23.02265, 72.57195], local_xy: [90, 8] },
      { id: "A3", wgs84: [23.02185, 72.57145], local_xy: [12, 105] }
    ],
    boundary_geom: "geom_parcel_v1",
    docs: [
      docRef("doc_parcel_survey", "Parcel Survey Report", "survey"),
      docRef("doc_agreement_affidavit", "Agreement Affidavit", "affidavit")
    ]
  },
  buildings: [
    {
      building_id: "bld_demo_001",
      parcel_id: "prc_demo_001",
      name: "Utara Mall",
      footprint_geom: "geom_bld_fp_v1",
      docs: [docRef("doc_building_plan", "Approved Building Plan", "plan")]
    }
  ],
  floors: [
    {
      floor_id: "fl_0",
      building_id: "bld_demo_001",
      level: 0,
      label: "Ground",
      outline_geom: "geom_fl_0_v1",
      active: { from: "2026-01-01", to: null },
      docs: [docRef("doc_gf_plan", "Ground Floor Plan", "plan")]
    },
    {
      floor_id: "fl_1",
      building_id: "bld_demo_001",
      level: 1,
      label: "First",
      outline_geom: "geom_fl_1_v1",
      active: { from: "2026-01-01", to: null },
      docs: [docRef("doc_f1_plan", "First Floor Plan", "plan")]
    }
  ],
  components: [
    {
      component_id: "cmp_gf_101",
      floor_id: "fl_0",
      label: "Shop G-101",
      type: "shop",
      geom_ref: "geom_cmp_gf_101_v1",
      active: { from: "2026-01-01", to: null },
      docs: [docRef("doc_sale_g101", "Sale Deed G-101", "sale_deed")]
    }
  ],
  claims: [], // DEPRECATED - use rights_events
  rights_events: DEMO_RIGHTS_EVENTS,
  topology_events: [],
  geometry_store: {
    "geom_parcel_v1": { polygon: [[0, 0], [95, 10], [90, 110], [10, 100], [0, 0]] },
    "geom_bld_fp_v1": { polygon: [[10, 10], [85, 15], [80, 95], [15, 90], [10, 10]] },
    "geom_fl_0_v1": { polygon: [[12, 12], [83, 18], [78, 88], [18, 85], [12, 12]] },
    "geom_fl_1_v1": { polygon: [[14, 14], [82, 20], [76, 86], [20, 84], [14, 14]] },
    "geom_cmp_gf_101_v1": { polygon: [[18, 20], [38, 22], [36, 40], [20, 38], [18, 20]] }
  },
  documents: [
    { doc_id: "doc_parcel_survey", type: "survey", title: "Parcel Survey Report", hash: "hash_demo_001" },
    { doc_id: "doc_building_plan", type: "plan", title: "Approved Building Plan", hash: "hash_demo_002" },
    { doc_id: "doc_gf_plan", type: "plan", title: "Ground Floor Plan", hash: "hash_demo_003" },
    { doc_id: "doc_f1_plan", type: "plan", title: "First Floor Plan", hash: "hash_demo_004" },
    { doc_id: "doc_sale_g101", type: "sale_deed", title: "Sale Deed G-101", hash: "hash_demo_005" },
    { doc_id: "doc_agreement_affidavit", type: "affidavit", title: "Agreement Affidavit", hash: "hash_demo_006" }
  ],
  documents_index: DEMO_DOCUMENTS_INDEX,
};

export const createEmptySubmission = (userId: string): SubmissionPayload => {
  const id = `sub_${Date.now()}`;
  
  return {
    meta: {
      submission_id: id,
      status: 'DRAFT',
      created_by: userId,
      schema_version: 'v1',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    },
    parcel: {
      parcel_id: `prc_${Date.now()}`,
      name: '',
      ref_frame: { type: 'local_planar', units: 'm' },
      anchors: [],
      boundary_geom: '',
      docs: []
    },
    buildings: [],
    floors: [],
    components: [],
    claims: [],
    rights_events: [],
    topology_events: [],
    geometry_store: {},
    documents: []
  };
};
