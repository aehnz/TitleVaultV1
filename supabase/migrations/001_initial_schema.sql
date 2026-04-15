-- =============================================
-- TitleVault (UDHBHA Registry) — Initial Schema
-- Production-grade PostgreSQL on Supabase
-- =============================================

-- =============================================
-- 1. PROFILES (extends Supabase auth.users)
-- =============================================
CREATE TABLE public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'SURVEYOR' 
        CHECK (role IN ('SURVEYOR', 'AUDITOR', 'REGISTRAR', 'ADMIN')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_profiles_email ON public.profiles(email);
CREATE INDEX idx_profiles_role ON public.profiles(role);

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (id, email, full_name, role)
    VALUES (
        NEW.id,
        NEW.email,
        COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email),
        COALESCE(NEW.raw_user_meta_data->>'role', 'SURVEYOR')
    );
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- =============================================
-- 2. SUBMISSIONS (core entity)
-- =============================================
CREATE TABLE public.submissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    submission_id TEXT NOT NULL UNIQUE,
    parent_submission_id TEXT REFERENCES public.submissions(submission_id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'DRAFT' 
        CHECK (status IN ('DRAFT', 'SUBMITTED', 'RETURNED', 'APPROVED', 'AUDIT_PASSED', 'AUDIT_FAILED')),
    created_by UUID NOT NULL REFERENCES public.profiles(id),
    created_by_email TEXT NOT NULL,
    schema_version TEXT NOT NULL DEFAULT 'v1',
    change_kind TEXT,
    change_note TEXT DEFAULT '',
    revision_number INTEGER NOT NULL DEFAULT 1,
    locked BOOLEAN NOT NULL DEFAULT FALSE,
    return_comment TEXT,
    audit_trail JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_submissions_status ON public.submissions(status);
CREATE INDEX idx_submissions_created_by ON public.submissions(created_by);
CREATE INDEX idx_submissions_parent ON public.submissions(parent_submission_id);
CREATE INDEX idx_submissions_submission_id ON public.submissions(submission_id);
CREATE INDEX idx_submissions_created_by_email ON public.submissions(created_by_email);

-- =============================================
-- 3. PARCELS (1 per submission)
-- =============================================
CREATE TABLE public.parcels (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    submission_id TEXT NOT NULL UNIQUE REFERENCES public.submissions(submission_id) ON DELETE CASCADE,
    parcel_id TEXT NOT NULL,
    name TEXT DEFAULT '',
    ref_frame JSONB DEFAULT '{"type": "local_planar", "units": "m"}'::jsonb,
    anchors JSONB DEFAULT '[]'::jsonb,
    boundary_geom TEXT NOT NULL DEFAULT '',
    docs JSONB DEFAULT '[]'::jsonb
);

CREATE INDEX idx_parcels_parcel_id ON public.parcels(parcel_id);
CREATE INDEX idx_parcels_submission ON public.parcels(submission_id);

-- =============================================
-- 4. BUILDINGS
-- =============================================
CREATE TABLE public.buildings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    submission_id TEXT NOT NULL REFERENCES public.submissions(submission_id) ON DELETE CASCADE,
    building_id TEXT NOT NULL,
    parcel_id TEXT,
    name TEXT DEFAULT '',
    footprint_geom TEXT NOT NULL DEFAULT '',
    docs JSONB DEFAULT '[]'::jsonb,
    UNIQUE(submission_id, building_id)
);

CREATE INDEX idx_buildings_submission ON public.buildings(submission_id);

-- =============================================
-- 5. FLOORS
-- =============================================
CREATE TABLE public.floors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    submission_id TEXT NOT NULL REFERENCES public.submissions(submission_id) ON DELETE CASCADE,
    floor_id TEXT NOT NULL,
    building_id TEXT NOT NULL,
    level INTEGER NOT NULL,
    label TEXT NOT NULL DEFAULT '',
    outline_geom TEXT NOT NULL DEFAULT '',
    active_from TEXT,
    active_to TEXT,
    docs JSONB DEFAULT '[]'::jsonb,
    UNIQUE(submission_id, floor_id)
);

CREATE INDEX idx_floors_submission ON public.floors(submission_id);
CREATE INDEX idx_floors_building ON public.floors(submission_id, building_id);

-- =============================================
-- 6. COMPONENTS (Units)
-- =============================================
CREATE TABLE public.components (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    submission_id TEXT NOT NULL REFERENCES public.submissions(submission_id) ON DELETE CASCADE,
    component_id TEXT NOT NULL,
    floor_id TEXT NOT NULL,
    label TEXT NOT NULL DEFAULT '',
    type TEXT NOT NULL DEFAULT 'other',
    geom_ref TEXT NOT NULL DEFAULT '',
    active_from TEXT,
    active_to TEXT,
    docs JSONB DEFAULT '[]'::jsonb,
    UNIQUE(submission_id, component_id)
);

CREATE INDEX idx_components_submission ON public.components(submission_id);
CREATE INDEX idx_components_floor ON public.components(submission_id, floor_id);

-- =============================================
-- 7. TOPOLOGY EVENTS
-- =============================================
CREATE TABLE public.topology_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    submission_id TEXT NOT NULL REFERENCES public.submissions(submission_id) ON DELETE CASCADE,
    event_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    ts TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    base_revision_id TEXT,
    target JSONB NOT NULL DEFAULT '{}'::jsonb,
    payload JSONB DEFAULT '{}'::jsonb,
    docs JSONB DEFAULT '[]'::jsonb,
    note TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    created_by TEXT,
    draft_state TEXT CHECK (draft_state IS NULL OR draft_state IN ('ACTIVE', 'UNDONE')),
    origin TEXT CHECK (origin IS NULL OR origin IN ('APPROVED_BASELINE', 'DRAFT')),
    UNIQUE(submission_id, event_id)
);

CREATE INDEX idx_topology_events_submission ON public.topology_events(submission_id);

-- =============================================
-- 8. RIGHTS EVENTS
-- =============================================
CREATE TABLE public.rights_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    submission_id TEXT NOT NULL REFERENCES public.submissions(submission_id) ON DELETE CASCADE,
    event_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    ts TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    target JSONB NOT NULL DEFAULT '{}'::jsonb,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    docs JSONB DEFAULT '[]'::jsonb,
    note TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    created_by TEXT,
    origin TEXT NOT NULL DEFAULT 'DRAFT' CHECK (origin IN ('APPROVED_BASELINE', 'DRAFT')),
    draft_state TEXT CHECK (draft_state IS NULL OR draft_state IN ('ACTIVE', 'UNDONE')),
    UNIQUE(submission_id, event_id)
);

CREATE INDEX idx_rights_events_submission ON public.rights_events(submission_id);
CREATE INDEX idx_rights_events_target ON public.rights_events USING GIN (target);

-- =============================================
-- 9. GEOMETRY STORE (JSONB per submission)
-- =============================================
CREATE TABLE public.geometry_stores (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    submission_id TEXT NOT NULL UNIQUE REFERENCES public.submissions(submission_id) ON DELETE CASCADE,
    geometry_data JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX idx_geometry_submission ON public.geometry_stores(submission_id);

-- =============================================
-- 10. DOCUMENTS
-- =============================================
CREATE TABLE public.documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    doc_id TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'other',
    mime TEXT DEFAULT 'application/octet-stream',
    size_bytes INTEGER,
    storage_provider TEXT NOT NULL DEFAULT 'SUPABASE' 
        CHECK (storage_provider IN ('SUPABASE', 'LOCALHOST', 'S3', 'INDEXEDDB')),
    storage_ref TEXT NOT NULL DEFAULT '',
    hash TEXT DEFAULT '',
    created_by UUID REFERENCES public.profiles(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_documents_doc_id ON public.documents(doc_id);

-- =============================================
-- 11. SUBMISSION ↔ DOCUMENT junction
-- =============================================
CREATE TABLE public.submission_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    submission_id TEXT NOT NULL REFERENCES public.submissions(submission_id) ON DELETE CASCADE,
    doc_id TEXT NOT NULL REFERENCES public.documents(doc_id) ON DELETE CASCADE,
    entity_type TEXT,
    entity_id TEXT,
    UNIQUE(submission_id, doc_id, entity_type, entity_id)
);

CREATE INDEX idx_sub_docs_submission ON public.submission_documents(submission_id);

-- =============================================
-- 12. DOCUMENTS INDEX (per-submission JSONB snapshot)
-- For backwards compatibility with current frontend
-- =============================================
CREATE TABLE public.documents_indexes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    submission_id TEXT NOT NULL UNIQUE REFERENCES public.submissions(submission_id) ON DELETE CASCADE,
    index_data JSONB NOT NULL DEFAULT '{}'::jsonb
);

-- =============================================
-- 13. AUDIT REPORTS
-- =============================================
CREATE TABLE public.audit_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    audit_id TEXT NOT NULL UNIQUE,
    submission_id TEXT NOT NULL UNIQUE REFERENCES public.submissions(submission_id) ON DELETE CASCADE,
    parent_submission_id TEXT,
    auditor_id UUID NOT NULL REFERENCES public.profiles(id),
    auditor_email TEXT NOT NULL,
    audited_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    decision TEXT NOT NULL CHECK (decision IN ('PASS', 'RETURNED', 'FAIL')),
    change_kind_detected TEXT,
    summary JSONB NOT NULL DEFAULT '{}'::jsonb,
    checks JSONB NOT NULL DEFAULT '{}'::jsonb,
    reasons JSONB NOT NULL DEFAULT '[]'::jsonb,
    notes JSONB NOT NULL DEFAULT '{}'::jsonb,
    integrity JSONB NOT NULL DEFAULT '{}'::jsonb,
    fix_hints JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX idx_audit_submission ON public.audit_reports(submission_id);

-- =============================================
-- 14. REGISTRAR RECORDS
-- =============================================
CREATE TABLE public.registrar_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    record_id TEXT NOT NULL UNIQUE,
    submission_id TEXT NOT NULL UNIQUE REFERENCES public.submissions(submission_id) ON DELETE CASCADE,
    parent_submission_id TEXT,
    registrar_id UUID NOT NULL REFERENCES public.profiles(id),
    registrar_email TEXT NOT NULL,
    decided_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    decision TEXT NOT NULL CHECK (decision IN ('APPROVED_FINAL', 'REJECTED_FINAL', 'RETURNED')),
    reasons JSONB NOT NULL DEFAULT '[]'::jsonb,
    notes JSONB NOT NULL DEFAULT '{}'::jsonb,
    chain_anchor JSONB
);

CREATE INDEX idx_registrar_submission ON public.registrar_records(submission_id);

-- =============================================
-- 15. TRANSPARENCY BUNDLES
-- =============================================
CREATE TABLE public.transparency_bundles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    submission_id TEXT NOT NULL UNIQUE REFERENCES public.submissions(submission_id) ON DELETE CASCADE,
    bundle_data JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_transparency_submission ON public.transparency_bundles(submission_id);

-- =============================================
-- 16. CHAIN ANCHORS
-- =============================================
CREATE TABLE public.chain_anchors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    submission_id TEXT NOT NULL UNIQUE REFERENCES public.submissions(submission_id) ON DELETE CASCADE,
    tx_hash TEXT NOT NULL UNIQUE,
    block_number BIGINT,
    bundle_hash TEXT NOT NULL,
    submission_hash TEXT,
    audit_hash TEXT,
    parent_hash TEXT,
    network TEXT NOT NULL DEFAULT 'DEMO',
    gas_used TEXT,
    status TEXT NOT NULL DEFAULT 'confirmed',
    confirmations INTEGER DEFAULT 12,
    anchored_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_chain_tx_hash ON public.chain_anchors(tx_hash);
CREATE INDEX idx_chain_bundle_hash ON public.chain_anchors(bundle_hash);
CREATE INDEX idx_chain_submission ON public.chain_anchors(submission_id);

-- =============================================
-- 17. CLAIMS CURRENT (computed snapshot)
-- =============================================
CREATE TABLE public.claims_current (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    submission_id TEXT NOT NULL UNIQUE REFERENCES public.submissions(submission_id) ON DELETE CASCADE,
    claims_data JSONB NOT NULL DEFAULT '{}'::jsonb,
    computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================
-- HELPER: updated_at trigger
-- =============================================
CREATE OR REPLACE FUNCTION public.update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER set_updated_at_submissions
    BEFORE UPDATE ON public.submissions
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE TRIGGER set_updated_at_profiles
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- =============================================
-- RPC: Save full submission (transaction)
-- Decomposes a flat submission object into all child tables
-- =============================================
CREATE OR REPLACE FUNCTION public.save_full_submission(payload JSONB)
RETURNS JSONB AS $$
DECLARE
    v_submission_id TEXT;
    v_meta JSONB;
    v_parcel JSONB;
    v_building JSONB;
    v_floor JSONB;
    v_component JSONB;
    v_topo_event JSONB;
    v_rights_event JSONB;
    v_user_id UUID;
BEGIN
    v_meta := payload->'meta';
    v_submission_id := v_meta->>'submission_id';
    v_user_id := auth.uid();

    -- Upsert submissions row
    INSERT INTO public.submissions (
        submission_id, parent_submission_id, status, created_by, created_by_email,
        schema_version, change_kind, change_note, revision_number, locked,
        return_comment, audit_trail, created_at, updated_at
    ) VALUES (
        v_submission_id,
        NULLIF(v_meta->>'parent_submission_id', ''),
        COALESCE(v_meta->>'status', 'DRAFT'),
        v_user_id,
        v_meta->>'created_by',
        COALESCE(v_meta->>'schema_version', 'v1'),
        v_meta->>'change_kind',
        COALESCE(v_meta->>'change_note', ''),
        COALESCE((v_meta->>'revision_number')::int, 1),
        COALESCE((v_meta->>'locked')::boolean, false),
        v_meta->>'return_comment',
        COALESCE(v_meta->'audit_trail', '[]'::jsonb),
        COALESCE((v_meta->>'created_at')::timestamptz, NOW()),
        NOW()
    )
    ON CONFLICT (submission_id) DO UPDATE SET
        status = EXCLUDED.status,
        change_kind = EXCLUDED.change_kind,
        change_note = EXCLUDED.change_note,
        revision_number = EXCLUDED.revision_number,
        locked = EXCLUDED.locked,
        return_comment = EXCLUDED.return_comment,
        audit_trail = EXCLUDED.audit_trail,
        updated_at = NOW();

    -- Upsert parcel
    v_parcel := payload->'parcel';
    IF v_parcel IS NOT NULL THEN
        INSERT INTO public.parcels (submission_id, parcel_id, name, ref_frame, anchors, boundary_geom, docs)
        VALUES (
            v_submission_id,
            v_parcel->>'parcel_id',
            COALESCE(v_parcel->>'name', ''),
            COALESCE(v_parcel->'ref_frame', '{"type":"local_planar","units":"m"}'::jsonb),
            COALESCE(v_parcel->'anchors', '[]'::jsonb),
            COALESCE(v_parcel->>'boundary_geom', ''),
            COALESCE(v_parcel->'docs', '[]'::jsonb)
        )
        ON CONFLICT (submission_id) DO UPDATE SET
            parcel_id = EXCLUDED.parcel_id,
            name = EXCLUDED.name,
            ref_frame = EXCLUDED.ref_frame,
            anchors = EXCLUDED.anchors,
            boundary_geom = EXCLUDED.boundary_geom,
            docs = EXCLUDED.docs;
    END IF;

    -- Delete + re-insert buildings
    DELETE FROM public.buildings WHERE submission_id = v_submission_id;
    IF payload->'buildings' IS NOT NULL THEN
        FOR v_building IN SELECT * FROM jsonb_array_elements(payload->'buildings')
        LOOP
            INSERT INTO public.buildings (submission_id, building_id, parcel_id, name, footprint_geom, docs)
            VALUES (
                v_submission_id,
                v_building->>'building_id',
                v_building->>'parcel_id',
                COALESCE(v_building->>'name', ''),
                COALESCE(v_building->>'footprint_geom', ''),
                COALESCE(v_building->'docs', '[]'::jsonb)
            );
        END LOOP;
    END IF;

    -- Delete + re-insert floors
    DELETE FROM public.floors WHERE submission_id = v_submission_id;
    IF payload->'floors' IS NOT NULL THEN
        FOR v_floor IN SELECT * FROM jsonb_array_elements(payload->'floors')
        LOOP
            INSERT INTO public.floors (submission_id, floor_id, building_id, level, label, outline_geom, active_from, active_to, docs)
            VALUES (
                v_submission_id,
                v_floor->>'floor_id',
                v_floor->>'building_id',
                COALESCE((v_floor->>'level')::int, 0),
                COALESCE(v_floor->>'label', ''),
                COALESCE(v_floor->>'outline_geom', ''),
                v_floor->'active'->>'from',
                v_floor->'active'->>'to',
                COALESCE(v_floor->'docs', '[]'::jsonb)
            );
        END LOOP;
    END IF;

    -- Delete + re-insert components
    DELETE FROM public.components WHERE submission_id = v_submission_id;
    IF payload->'components' IS NOT NULL THEN
        FOR v_component IN SELECT * FROM jsonb_array_elements(payload->'components')
        LOOP
            INSERT INTO public.components (submission_id, component_id, floor_id, label, type, geom_ref, active_from, active_to, docs)
            VALUES (
                v_submission_id,
                v_component->>'component_id',
                v_component->>'floor_id',
                COALESCE(v_component->>'label', ''),
                COALESCE(v_component->>'type', 'other'),
                COALESCE(v_component->>'geom_ref', ''),
                v_component->'active'->>'from',
                v_component->'active'->>'to',
                COALESCE(v_component->'docs', '[]'::jsonb)
            );
        END LOOP;
    END IF;

    -- Delete + re-insert topology events
    DELETE FROM public.topology_events WHERE submission_id = v_submission_id;
    IF payload->'topology_events' IS NOT NULL THEN
        FOR v_topo_event IN SELECT * FROM jsonb_array_elements(payload->'topology_events')
        LOOP
            INSERT INTO public.topology_events (submission_id, event_id, kind, ts, base_revision_id, target, payload, docs, note, created_by, draft_state, origin)
            VALUES (
                v_submission_id,
                v_topo_event->>'event_id',
                v_topo_event->>'kind',
                COALESCE((v_topo_event->>'ts')::timestamptz, NOW()),
                v_topo_event->>'base_revision_id',
                COALESCE(v_topo_event->'target', '{}'::jsonb),
                COALESCE(v_topo_event->'payload', '{}'::jsonb),
                COALESCE(v_topo_event->'docs', '[]'::jsonb),
                v_topo_event->>'note',
                v_topo_event->>'created_by',
                v_topo_event->>'draft_state',
                v_topo_event->>'origin'
            );
        END LOOP;
    END IF;

    -- Delete + re-insert rights events
    DELETE FROM public.rights_events WHERE submission_id = v_submission_id;
    IF payload->'rights_events' IS NOT NULL THEN
        FOR v_rights_event IN SELECT * FROM jsonb_array_elements(payload->'rights_events')
        LOOP
            INSERT INTO public.rights_events (submission_id, event_id, kind, ts, target, payload, docs, note, created_at, created_by, origin, draft_state)
            VALUES (
                v_submission_id,
                v_rights_event->>'event_id',
                v_rights_event->>'kind',
                COALESCE((v_rights_event->>'ts')::timestamptz, NOW()),
                COALESCE(v_rights_event->'target', '{}'::jsonb),
                COALESCE(v_rights_event->'payload', '{}'::jsonb),
                COALESCE(v_rights_event->'docs', '[]'::jsonb),
                v_rights_event->>'note',
                (v_rights_event->>'created_at')::timestamptz,
                v_rights_event->>'created_by',
                COALESCE(v_rights_event->>'origin', 'DRAFT'),
                v_rights_event->>'draft_state'
            );
        END LOOP;
    END IF;

    -- Upsert geometry store
    IF payload->'geometry_store' IS NOT NULL THEN
        INSERT INTO public.geometry_stores (submission_id, geometry_data)
        VALUES (v_submission_id, payload->'geometry_store')
        ON CONFLICT (submission_id) DO UPDATE SET geometry_data = EXCLUDED.geometry_data;
    END IF;

    -- Upsert documents index
    IF payload->'documents_index' IS NOT NULL THEN
        INSERT INTO public.documents_indexes (submission_id, index_data)
        VALUES (v_submission_id, payload->'documents_index')
        ON CONFLICT (submission_id) DO UPDATE SET index_data = EXCLUDED.index_data;
    END IF;

    -- Upsert claims_current
    IF payload->'claims_current' IS NOT NULL THEN
        INSERT INTO public.claims_current (submission_id, claims_data, computed_at)
        VALUES (v_submission_id, payload->'claims_current', NOW())
        ON CONFLICT (submission_id) DO UPDATE SET
            claims_data = EXCLUDED.claims_data,
            computed_at = NOW();
    END IF;

    RETURN jsonb_build_object('submission_id', v_submission_id, 'status', 'ok');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =============================================
-- RPC: Load full submission (recompose)
-- Assembles all child table rows into a single JSON document
-- =============================================
CREATE OR REPLACE FUNCTION public.load_full_submission(p_submission_id TEXT)
RETURNS JSONB AS $$
DECLARE
    v_result JSONB;
    v_submission RECORD;
    v_parcel JSONB;
    v_buildings JSONB;
    v_floors JSONB;
    v_components JSONB;
    v_topo_events JSONB;
    v_rights_events JSONB;
    v_geometry JSONB;
    v_docs_index JSONB;
    v_claims JSONB;
BEGIN
    -- Get submission meta
    SELECT * INTO v_submission FROM public.submissions WHERE submission_id = p_submission_id;
    IF v_submission IS NULL THEN
        RETURN NULL;
    END IF;

    -- Get parcel
    SELECT jsonb_build_object(
        'parcel_id', p.parcel_id,
        'name', p.name,
        'ref_frame', p.ref_frame,
        'anchors', p.anchors,
        'boundary_geom', p.boundary_geom,
        'docs', p.docs
    ) INTO v_parcel FROM public.parcels p WHERE p.submission_id = p_submission_id;

    -- Get buildings
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'building_id', b.building_id,
        'parcel_id', b.parcel_id,
        'name', b.name,
        'footprint_geom', b.footprint_geom,
        'docs', b.docs
    )), '[]'::jsonb) INTO v_buildings FROM public.buildings b WHERE b.submission_id = p_submission_id;

    -- Get floors
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'floor_id', f.floor_id,
        'building_id', f.building_id,
        'level', f.level,
        'label', f.label,
        'outline_geom', f.outline_geom,
        'active', jsonb_build_object('from', f.active_from, 'to', f.active_to),
        'docs', f.docs
    ) ORDER BY f.level), '[]'::jsonb) INTO v_floors FROM public.floors f WHERE f.submission_id = p_submission_id;

    -- Get components
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'component_id', c.component_id,
        'floor_id', c.floor_id,
        'label', c.label,
        'type', c.type,
        'geom_ref', c.geom_ref,
        'active', jsonb_build_object('from', c.active_from, 'to', c.active_to),
        'docs', c.docs
    )), '[]'::jsonb) INTO v_components FROM public.components c WHERE c.submission_id = p_submission_id;

    -- Get topology events
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'event_id', te.event_id,
        'kind', te.kind,
        'ts', te.ts,
        'base_revision_id', te.base_revision_id,
        'target', te.target,
        'payload', te.payload,
        'docs', te.docs,
        'note', te.note,
        'created_at', te.created_at,
        'created_by', te.created_by,
        'draft_state', te.draft_state,
        'origin', te.origin
    ) ORDER BY te.ts), '[]'::jsonb) INTO v_topo_events FROM public.topology_events te WHERE te.submission_id = p_submission_id;

    -- Get rights events
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'event_id', re.event_id,
        'kind', re.kind,
        'ts', re.ts,
        'target', re.target,
        'payload', re.payload,
        'docs', re.docs,
        'note', re.note,
        'created_at', re.created_at,
        'created_by', re.created_by,
        'origin', re.origin,
        'draft_state', re.draft_state
    ) ORDER BY re.ts), '[]'::jsonb) INTO v_rights_events FROM public.rights_events re WHERE re.submission_id = p_submission_id;

    -- Get geometry store
    SELECT COALESCE(gs.geometry_data, '{}'::jsonb) INTO v_geometry FROM public.geometry_stores gs WHERE gs.submission_id = p_submission_id;

    -- Get documents index
    SELECT COALESCE(di.index_data, '{}'::jsonb) INTO v_docs_index FROM public.documents_indexes di WHERE di.submission_id = p_submission_id;

    -- Get claims
    SELECT cc.claims_data INTO v_claims FROM public.claims_current cc WHERE cc.submission_id = p_submission_id;

    -- Assemble
    v_result := jsonb_build_object(
        'meta', jsonb_build_object(
            'submission_id', v_submission.submission_id,
            'status', v_submission.status,
            'created_by', v_submission.created_by_email,
            'schema_version', v_submission.schema_version,
            'created_at', v_submission.created_at,
            'updated_at', v_submission.updated_at,
            'parent_submission_id', v_submission.parent_submission_id,
            'change_kind', v_submission.change_kind,
            'change_note', v_submission.change_note,
            'revision_number', v_submission.revision_number,
            'locked', v_submission.locked,
            'return_comment', v_submission.return_comment,
            'audit_trail', v_submission.audit_trail
        ),
        'parcel', COALESCE(v_parcel, '{}'::jsonb),
        'buildings', COALESCE(v_buildings, '[]'::jsonb),
        'floors', COALESCE(v_floors, '[]'::jsonb),
        'components', COALESCE(v_components, '[]'::jsonb),
        'topology_events', COALESCE(v_topo_events, '[]'::jsonb),
        'rights_events', COALESCE(v_rights_events, '[]'::jsonb),
        'geometry_store', COALESCE(v_geometry, '{}'::jsonb),
        'documents_index', COALESCE(v_docs_index, '{}'::jsonb),
        'claims_current', v_claims
    );

    RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =============================================
-- RPC: Delete full submission
-- =============================================
CREATE OR REPLACE FUNCTION public.delete_full_submission(p_submission_id TEXT)
RETURNS JSONB AS $$
BEGIN
    -- CASCADE handles child tables
    DELETE FROM public.submissions WHERE submission_id = p_submission_id;
    RETURN jsonb_build_object('deleted', p_submission_id);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =============================================
-- Storage bucket for documents
-- =============================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('documents', 'documents', false)
ON CONFLICT (id) DO NOTHING;
