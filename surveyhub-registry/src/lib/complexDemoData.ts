import { SubmissionPayload } from '@/types/submission';
import { RightsEvent } from '@/types/rights';
import { DocRef } from '@/types/document';

// Helper to create DocRef from string
const docRef = (id: string, name: string, type: string = 'other'): DocRef => ({
  id,
  name,
  type: type as DocRef['type']
});

// Complex rights events for the demo - all APPROVED_BASELINE
const COMPLEX_RIGHTS_EVENTS: RightsEvent[] = [
  { event_id: 'evt_c_001', kind: 'ADD_OWNERSHIP', ts: '2025-12-15T10:00:00Z', target: { level: 'UNIT', id: 'cmp_a_g_101' }, payload: { holder: 'did:user:metro_retail_corp', share: 1.0 }, docs: [docRef('doc_sale_101', 'Sale Deed 101', 'sale_deed')], created_by: 'senior.surveyor@demo.gov', origin: 'APPROVED_BASELINE' },
  { event_id: 'evt_c_002', kind: 'ADD_OWNERSHIP', ts: '2025-12-15T10:00:00Z', target: { level: 'UNIT', id: 'cmp_a_g_102' }, payload: { holder: 'did:user:fashion_hub', share: 1.0 }, docs: [docRef('doc_sale_102', 'Sale Deed 102', 'sale_deed')], created_by: 'senior.surveyor@demo.gov', origin: 'APPROVED_BASELINE' },
  { event_id: 'evt_c_003', kind: 'ADD_LEASE', ts: '2026-01-01T10:00:00Z', target: { level: 'UNIT', id: 'cmp_a_g_103' }, payload: { lessor: 'did:user:landlord', lessee: 'did:user:food_chain', start_date: '2026-01-01', end_date: '2029-01-01' }, docs: [docRef('doc_lease_103', 'Lease Agreement 103', 'lease')], created_by: 'senior.surveyor@demo.gov', origin: 'APPROVED_BASELINE' },
  { event_id: 'evt_c_004', kind: 'OPEN_DISPUTE', ts: '2026-01-10T10:00:00Z', target: { level: 'UNIT', id: 'cmp_a_g_104' }, payload: { claimant: 'did:user:party_a', respondent: 'did:user:party_b', nature: 'Ownership dispute' }, docs: [docRef('doc_dispute_104', 'Dispute Filing 104', 'court_order')], created_by: 'senior.surveyor@demo.gov', origin: 'APPROVED_BASELINE' },
];

/**
 * Complex building structure for UI testing
 */
export const COMPLEX_DEMO_SUBMISSION: SubmissionPayload = {
  meta: {
    submission_id: "sub_complex_001",
    status: "APPROVED",
    created_by: "senior.surveyor@demo.gov",
    schema_version: "v1",
    created_at: "2025-12-01T09:00:00Z",
    updated_at: "2026-01-15T14:30:00Z"
  },
  parcel: {
    parcel_id: "prc_complex_001",
    name: "Metropolitan Business Complex",
    ref_frame: { type: "local_planar", units: "m" },
    anchors: [
      { id: "A1", wgs84: [23.0225, 72.5710], local_xy: [0, 0] },
      { id: "A2", wgs84: [23.0240, 72.5710], local_xy: [200, 0] },
      { id: "A3", wgs84: [23.0240, 72.5730], local_xy: [200, 220] },
      { id: "A4", wgs84: [23.0225, 72.5730], local_xy: [0, 220] }
    ],
    boundary_geom: "geom_parcel_boundary",
    docs: [
      docRef("doc_master_plan", "Master Development Plan", "plan"),
      docRef("doc_env_clearance", "Environmental Clearance Certificate", "certificate")
    ]
  },
  buildings: [
    {
      building_id: "bld_tower_a",
      parcel_id: "prc_complex_001",
      name: "Tower A - Commercial Hub",
      footprint_geom: "geom_tower_a_fp",
      docs: [
        docRef("doc_tower_a_approval", "Tower A Building Approval", "permit"),
        docRef("doc_tower_a_structural", "Tower A Structural Certificate", "certificate")
      ]
    },
    {
      building_id: "bld_tower_b",
      parcel_id: "prc_complex_001",
      name: "Tower B - Office Complex",
      footprint_geom: "geom_tower_b_fp",
      docs: [docRef("doc_tower_b_approval", "Tower B Building Approval", "permit")]
    },
    {
      building_id: "bld_parking",
      parcel_id: "prc_complex_001",
      name: "Multi-Level Parking Structure",
      footprint_geom: "geom_parking_fp",
      docs: [docRef("doc_parking_plan", "Parking Structure Plan", "plan")]
    }
  ],
  floors: [
    // Tower A - Basements
    { floor_id: "fl_a_b2", building_id: "bld_tower_a", level: -2, label: "Basement 2", outline_geom: "geom_fl_a_basement", active: { from: "2025-12-01", to: null }, docs: [docRef("doc_basement_mep", "Basement MEP Drawings", "plan")] },
    { floor_id: "fl_a_b1", building_id: "bld_tower_a", level: -1, label: "Basement 1", outline_geom: "geom_fl_a_basement", active: { from: "2025-12-01", to: null }, docs: [docRef("doc_basement_mep", "Basement MEP Drawings", "plan")] },
    // Tower A - Ground & Upper
    { floor_id: "fl_a_g", building_id: "bld_tower_a", level: 0, label: "Ground Floor", outline_geom: "geom_fl_a_main", active: { from: "2025-12-01", to: null }, docs: [docRef("doc_gf_layout", "Ground Floor Layout Plan", "plan")] },
    { floor_id: "fl_a_1", building_id: "bld_tower_a", level: 1, label: "First Floor", outline_geom: "geom_fl_a_main", active: { from: "2025-12-01", to: null }, docs: [docRef("doc_typical_floor", "Typical Floor Plan", "plan")] },
    { floor_id: "fl_a_2", building_id: "bld_tower_a", level: 2, label: "Second Floor", outline_geom: "geom_fl_a_main", active: { from: "2025-12-01", to: null }, docs: [docRef("doc_typical_floor", "Typical Floor Plan", "plan")] },
    { floor_id: "fl_a_3", building_id: "bld_tower_a", level: 3, label: "Third Floor", outline_geom: "geom_fl_a_upper", active: { from: "2025-12-01", to: null }, docs: [docRef("doc_typical_floor", "Typical Floor Plan", "plan")] },
    { floor_id: "fl_a_4", building_id: "bld_tower_a", level: 4, label: "Terrace", outline_geom: "geom_fl_a_terrace", active: { from: "2025-12-01", to: null }, docs: [docRef("doc_terrace", "Terrace Plan", "plan")] },
    
    // Tower B - Basement & Floors
    { floor_id: "fl_b_b1", building_id: "bld_tower_b", level: -1, label: "Basement", outline_geom: "geom_fl_b_basement", active: { from: "2025-12-01", to: null }, docs: [] },
    { floor_id: "fl_b_g", building_id: "bld_tower_b", level: 0, label: "Ground Floor", outline_geom: "geom_fl_b_main", active: { from: "2025-12-01", to: null }, docs: [] },
    { floor_id: "fl_b_1", building_id: "bld_tower_b", level: 1, label: "First Floor", outline_geom: "geom_fl_b_main", active: { from: "2025-12-01", to: null }, docs: [] },
    { floor_id: "fl_b_2", building_id: "bld_tower_b", level: 2, label: "Second Floor", outline_geom: "geom_fl_b_upper", active: { from: "2025-12-01", to: null }, docs: [] },
    
    // Parking Structure
    { floor_id: "fl_p_b1", building_id: "bld_parking", level: -1, label: "Parking B1", outline_geom: "geom_fl_parking", active: { from: "2025-12-01", to: null }, docs: [] },
    { floor_id: "fl_p_g", building_id: "bld_parking", level: 0, label: "Parking Ground", outline_geom: "geom_fl_parking", active: { from: "2025-12-01", to: null }, docs: [] },
    { floor_id: "fl_p_1", building_id: "bld_parking", level: 1, label: "Parking Level 1", outline_geom: "geom_fl_parking", active: { from: "2025-12-01", to: null }, docs: [] }
  ],
  components: [
    // Tower A Ground Floor - Retail Shops
    { component_id: "cmp_a_g_101", floor_id: "fl_a_g", label: "Retail Shop 101", type: "shop", geom_ref: "geom_cmp_shop_1", active: { from: "2025-12-01", to: null }, docs: [] },
    { component_id: "cmp_a_g_102", floor_id: "fl_a_g", label: "Retail Shop 102", type: "shop", geom_ref: "geom_cmp_shop_2", active: { from: "2025-12-01", to: null }, docs: [] },
    { component_id: "cmp_a_g_103", floor_id: "fl_a_g", label: "Retail Shop 103", type: "shop", geom_ref: "geom_cmp_shop_3", active: { from: "2025-12-01", to: null }, docs: [] },
    { component_id: "cmp_a_g_104", floor_id: "fl_a_g", label: "Retail Shop 104", type: "shop", geom_ref: "geom_cmp_shop_4", active: { from: "2025-12-01", to: null }, docs: [] },
    { component_id: "cmp_a_g_lobby", floor_id: "fl_a_g", label: "Main Lobby", type: "utility", geom_ref: "geom_cmp_lobby", active: { from: "2025-12-01", to: null }, docs: [] },
    
    // Tower A First Floor - Offices
    { component_id: "cmp_a_1_201", floor_id: "fl_a_1", label: "Office 201", type: "office", geom_ref: "geom_cmp_office_1", active: { from: "2025-12-01", to: null }, docs: [] },
    { component_id: "cmp_a_1_202", floor_id: "fl_a_1", label: "Office 202", type: "office", geom_ref: "geom_cmp_office_2", active: { from: "2025-12-01", to: null }, docs: [] },
    { component_id: "cmp_a_1_203", floor_id: "fl_a_1", label: "Office 203", type: "office", geom_ref: "geom_cmp_office_3", active: { from: "2025-12-01", to: null }, docs: [] },
    { component_id: "cmp_a_1_conf", floor_id: "fl_a_1", label: "Conference Room", type: "utility", geom_ref: "geom_cmp_conf", active: { from: "2025-12-01", to: null }, docs: [] },
    
    // Tower A Second Floor
    { component_id: "cmp_a_2_301", floor_id: "fl_a_2", label: "Office 301", type: "office", geom_ref: "geom_cmp_office_1", active: { from: "2025-12-01", to: null }, docs: [] },
    { component_id: "cmp_a_2_302", floor_id: "fl_a_2", label: "Office 302", type: "office", geom_ref: "geom_cmp_office_2", active: { from: "2025-12-01", to: null }, docs: [] },
    { component_id: "cmp_a_2_303", floor_id: "fl_a_2", label: "Office 303", type: "office", geom_ref: "geom_cmp_office_3", active: { from: "2025-12-01", to: null }, docs: [] },
    { component_id: "cmp_a_2_server", floor_id: "fl_a_2", label: "Server Room", type: "utility", geom_ref: "geom_cmp_utility", active: { from: "2025-12-01", to: null }, docs: [] },
    
    // Tower A Third Floor
    { component_id: "cmp_a_3_401", floor_id: "fl_a_3", label: "Penthouse Office", type: "office", geom_ref: "geom_cmp_penthouse", active: { from: "2025-12-01", to: null }, docs: [] },
    { component_id: "cmp_a_3_lounge", floor_id: "fl_a_3", label: "Executive Lounge", type: "utility", geom_ref: "geom_cmp_lounge", active: { from: "2025-12-01", to: null }, docs: [] },
    
    // Tower A Basements
    { component_id: "cmp_a_b1_storage", floor_id: "fl_a_b1", label: "Storage B1", type: "utility", geom_ref: "geom_cmp_storage", active: { from: "2025-12-01", to: null }, docs: [] },
    { component_id: "cmp_a_b1_mech", floor_id: "fl_a_b1", label: "Mechanical Room", type: "utility", geom_ref: "geom_cmp_mech", active: { from: "2025-12-01", to: null }, docs: [] },
    { component_id: "cmp_a_b2_parking", floor_id: "fl_a_b2", label: "Parking Area", type: "parking", geom_ref: "geom_cmp_parking", active: { from: "2025-12-01", to: null }, docs: [] },
    
    // Tower B Ground Floor
    { component_id: "cmp_b_g_001", floor_id: "fl_b_g", label: "Reception", type: "utility", geom_ref: "geom_cmp_b_reception", active: { from: "2025-12-01", to: null }, docs: [] },
    { component_id: "cmp_b_g_002", floor_id: "fl_b_g", label: "Cafe", type: "shop", geom_ref: "geom_cmp_b_cafe", active: { from: "2025-12-01", to: null }, docs: [] },
    
    // Tower B First Floor
    { component_id: "cmp_b_1_101", floor_id: "fl_b_1", label: "Office Suite A", type: "office", geom_ref: "geom_cmp_b_suite", active: { from: "2025-12-01", to: null }, docs: [] },
    { component_id: "cmp_b_1_102", floor_id: "fl_b_1", label: "Office Suite B", type: "office", geom_ref: "geom_cmp_b_suite_2", active: { from: "2025-12-01", to: null }, docs: [] },
    
    // Parking Structure
    { component_id: "cmp_p_b1_zone_a", floor_id: "fl_p_b1", label: "Parking Zone A", type: "parking", geom_ref: "geom_cmp_p_zone", active: { from: "2025-12-01", to: null }, docs: [] },
    { component_id: "cmp_p_g_zone_b", floor_id: "fl_p_g", label: "Parking Zone B", type: "parking", geom_ref: "geom_cmp_p_zone", active: { from: "2025-12-01", to: null }, docs: [] }
  ],
  claims: [
    // Ownership claims - DEPRECATED, use rights_events
    { claim_id: "clm_own_101", kind: "OWNERSHIP", target: { kind: "component", id: "cmp_a_g_101" }, holder: "did:user:metro_retail_corp", tenant: "", share: 1.0, area_geom: null, active: { from: "2025-12-15", to: null }, docs: [docRef("doc_sale_101", "Sale Deed - Shop 101", "sale_deed")] },
    { claim_id: "clm_own_102", kind: "OWNERSHIP", target: { kind: "component", id: "cmp_a_g_102" }, holder: "did:user:fashion_hub", tenant: "", share: 1.0, area_geom: null, active: { from: "2025-12-15", to: null }, docs: [docRef("doc_sale_102", "Sale Deed - Shop 102", "sale_deed")] },
    { claim_id: "clm_own_201", kind: "OWNERSHIP", target: { kind: "component", id: "cmp_a_1_201" }, holder: "did:user:tech_solutions", tenant: "", share: 0.6, area_geom: null, active: { from: "2025-12-20", to: null }, docs: [docRef("doc_sale_201", "Sale Deed - Office 201 (60%)", "sale_deed")] },
    { claim_id: "clm_own_201b", kind: "OWNERSHIP", target: { kind: "component", id: "cmp_a_1_201" }, holder: "did:user:digital_ventures", tenant: "", share: 0.4, area_geom: null, active: { from: "2025-12-20", to: null }, docs: [docRef("doc_sale_201b", "Sale Deed - Office 201 (40%)", "sale_deed")] },
    { claim_id: "clm_own_penthouse", kind: "OWNERSHIP", target: { kind: "component", id: "cmp_a_3_401" }, holder: "did:user:ceo_holdings", tenant: "", share: 1.0, area_geom: null, active: { from: "2026-01-01", to: null }, docs: [docRef("doc_sale_penthouse", "Sale Deed - Penthouse Office", "sale_deed")] },
    
    // Lease claims
    { claim_id: "clm_lease_103", kind: "LEASE", target: { kind: "component", id: "cmp_a_g_103" }, holder: "did:user:food_chain", tenant: "", share: 1.0, area_geom: null, active: { from: "2026-01-01", to: "2029-01-01" }, docs: [docRef("doc_lease_103", "Lease Agreement - Shop 103", "lease")] },
    { claim_id: "clm_lease_202", kind: "LEASE", target: { kind: "component", id: "cmp_a_1_202" }, holder: "did:user:startup_inc", tenant: "", share: 1.0, area_geom: null, active: { from: "2026-01-01", to: "2028-06-30" }, docs: [docRef("doc_lease_202", "Lease Agreement - Office 202", "lease")] },
    { claim_id: "clm_lease_suite_a", kind: "LEASE", target: { kind: "component", id: "cmp_b_1_101" }, holder: "did:user:consulting_firm", tenant: "", share: 1.0, area_geom: null, active: { from: "2025-12-15", to: "2027-12-15" }, docs: [docRef("doc_lease_suite_a", "Lease Agreement - Suite A", "lease")] },
    
    // Dispute claim
    { claim_id: "clm_dispute_104", kind: "DISPUTE", target: { kind: "component", id: "cmp_a_g_104" }, holder: "did:user:party_a", tenant: "did:user:party_b", share: 0, area_geom: null, active: { from: "2026-01-10", to: null }, docs: [docRef("doc_dispute_104", "Dispute Documentation - Shop 104", "other"), docRef("doc_court_order_104", "Court Order - Shop 104 Dispute", "court_order")] },
    
    // Occupancy claims
    { claim_id: "clm_occ_cafe", kind: "OCCUPANCY", target: { kind: "component", id: "cmp_b_g_002" }, holder: "did:user:barista_co", tenant: "", share: 1.0, area_geom: null, active: { from: "2025-12-20", to: null }, docs: [docRef("doc_occupancy_cafe", "Occupancy Certificate - Cafe", "certificate")] },
    { claim_id: "clm_occ_lounge", kind: "OCCUPANCY", target: { kind: "component", id: "cmp_a_3_lounge" }, holder: "did:user:facility_mgmt", tenant: "", share: 1.0, area_geom: null, active: { from: "2025-12-15", to: null }, docs: [] }
  ],
  rights_events: COMPLEX_RIGHTS_EVENTS,
  topology_events: [],
  geometry_store: {
    // Parcel boundary
    "geom_parcel_boundary": { polygon: [[0, 0], [200, 0], [200, 220], [0, 220], [0, 0]] },
    
    // Tower A footprints
    "geom_tower_a_fp": { polygon: [[10, 10], [90, 10], [90, 100], [10, 100], [10, 10]] },
    "geom_fl_a_basement": { polygon: [[12, 12], [88, 12], [88, 98], [12, 98], [12, 12]] },
    "geom_fl_a_main": { polygon: [[14, 14], [86, 14], [86, 96], [14, 96], [14, 14]] },
    "geom_fl_a_upper": { polygon: [[18, 18], [82, 18], [82, 92], [18, 92], [18, 18]] },
    "geom_fl_a_terrace": { polygon: [[25, 25], [75, 25], [75, 85], [25, 85], [25, 25]] },
    
    // Tower B footprints
    "geom_tower_b_fp": { polygon: [[110, 10], [190, 10], [190, 80], [110, 80], [110, 10]] },
    "geom_fl_b_basement": { polygon: [[112, 12], [188, 12], [188, 78], [112, 78], [112, 12]] },
    "geom_fl_b_main": { polygon: [[114, 14], [186, 14], [186, 76], [114, 76], [114, 14]] },
    "geom_fl_b_upper": { polygon: [[118, 18], [182, 18], [182, 72], [118, 72], [118, 18]] },
    
    // Parking structure
    "geom_parking_fp": { polygon: [[110, 100], [190, 100], [190, 210], [110, 210], [110, 100]] },
    "geom_fl_parking": { polygon: [[112, 102], [188, 102], [188, 208], [112, 208], [112, 102]] },
    
    // Tower A component geometries
    "geom_cmp_shop_1": { polygon: [[16, 16], [38, 16], [38, 45], [16, 45], [16, 16]] },
    "geom_cmp_shop_2": { polygon: [[40, 16], [62, 16], [62, 45], [40, 45], [40, 16]] },
    "geom_cmp_shop_3": { polygon: [[16, 47], [38, 47], [38, 76], [16, 76], [16, 47]] },
    "geom_cmp_shop_4": { polygon: [[40, 47], [62, 47], [62, 76], [40, 76], [40, 47]] },
    "geom_cmp_lobby": { polygon: [[64, 16], [84, 16], [84, 94], [64, 94], [64, 16]] },
    
    "geom_cmp_office_1": { polygon: [[16, 16], [45, 16], [45, 50], [16, 50], [16, 16]] },
    "geom_cmp_office_2": { polygon: [[47, 16], [76, 16], [76, 50], [47, 50], [47, 16]] },
    "geom_cmp_office_3": { polygon: [[16, 52], [50, 52], [50, 94], [16, 94], [16, 52]] },
    "geom_cmp_conf": { polygon: [[52, 52], [84, 52], [84, 94], [52, 94], [52, 52]] },
    "geom_cmp_utility": { polygon: [[65, 78], [84, 78], [84, 94], [65, 94], [65, 78]] },
    
    "geom_cmp_penthouse": { polygon: [[20, 20], [60, 20], [60, 70], [20, 70], [20, 20]] },
    "geom_cmp_lounge": { polygon: [[62, 20], [80, 20], [80, 90], [62, 90], [62, 20]] },
    
    "geom_cmp_storage": { polygon: [[14, 14], [50, 14], [50, 96], [14, 96], [14, 14]] },
    "geom_cmp_mech": { polygon: [[52, 14], [86, 14], [86, 50], [52, 50], [52, 14]] },
    "geom_cmp_parking": { polygon: [[14, 14], [86, 14], [86, 96], [14, 96], [14, 14]] },
    
    // Tower B component geometries
    "geom_cmp_b_reception": { polygon: [[116, 16], [150, 16], [150, 50], [116, 50], [116, 16]] },
    "geom_cmp_b_cafe": { polygon: [[152, 16], [184, 16], [184, 50], [152, 50], [152, 16]] },
    "geom_cmp_b_suite": { polygon: [[116, 16], [150, 16], [150, 74], [116, 74], [116, 16]] },
    "geom_cmp_b_suite_2": { polygon: [[152, 16], [184, 16], [184, 74], [152, 74], [152, 16]] },
    
    // Parking zones
    "geom_cmp_p_zone": { polygon: [[114, 104], [186, 104], [186, 206], [114, 206], [114, 104]] }
  },
  documents: [
    { doc_id: "doc_master_plan", type: "plan", title: "Master Development Plan", hash: "hash_master_001" },
    { doc_id: "doc_env_clearance", type: "clearance", title: "Environmental Clearance Certificate", hash: "hash_env_001" },
    { doc_id: "doc_tower_a_approval", type: "approval", title: "Tower A Building Approval", hash: "hash_ta_001" },
    { doc_id: "doc_tower_a_structural", type: "structural", title: "Tower A Structural Certificate", hash: "hash_ta_002" },
    { doc_id: "doc_tower_b_approval", type: "approval", title: "Tower B Building Approval", hash: "hash_tb_001" },
    { doc_id: "doc_parking_plan", type: "plan", title: "Parking Structure Plan", hash: "hash_park_001" },
    { doc_id: "doc_basement_mep", type: "mep", title: "Basement MEP Drawings", hash: "hash_mep_001" },
    { doc_id: "doc_gf_layout", type: "layout", title: "Ground Floor Layout Plan", hash: "hash_gf_001" },
    { doc_id: "doc_typical_floor", type: "layout", title: "Typical Floor Plan", hash: "hash_typ_001" },
    { doc_id: "doc_terrace", type: "layout", title: "Terrace Plan", hash: "hash_ter_001" },
    { doc_id: "doc_sale_101", type: "sale_deed", title: "Sale Deed - Shop 101", hash: "hash_sale_101" },
    { doc_id: "doc_sale_102", type: "sale_deed", title: "Sale Deed - Shop 102", hash: "hash_sale_102" },
    { doc_id: "doc_sale_201", type: "sale_deed", title: "Sale Deed - Office 201 (60%)", hash: "hash_sale_201" },
    { doc_id: "doc_sale_201b", type: "sale_deed", title: "Sale Deed - Office 201 (40%)", hash: "hash_sale_201b" },
    { doc_id: "doc_sale_penthouse", type: "sale_deed", title: "Sale Deed - Penthouse Office", hash: "hash_sale_ph" },
    { doc_id: "doc_lease_103", type: "lease", title: "Lease Agreement - Shop 103", hash: "hash_lease_103" },
    { doc_id: "doc_lease_202", type: "lease", title: "Lease Agreement - Office 202", hash: "hash_lease_202" },
    { doc_id: "doc_lease_suite_a", type: "lease", title: "Lease Agreement - Suite A", hash: "hash_lease_sa" },
    { doc_id: "doc_dispute_104", type: "legal", title: "Dispute Documentation - Shop 104", hash: "hash_disp_104" },
    { doc_id: "doc_court_order_104", type: "legal", title: "Court Order - Shop 104 Dispute", hash: "hash_court_104" },
    { doc_id: "doc_occupancy_cafe", type: "occupancy", title: "Occupancy Certificate - Cafe", hash: "hash_occ_cafe" }
  ]
};
