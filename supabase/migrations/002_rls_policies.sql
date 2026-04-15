-- =============================================
-- TitleVault — Row Level Security Policies
-- =============================================

-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parcels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.buildings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.floors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.components ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.topology_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rights_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.geometry_stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.submission_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents_indexes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.registrar_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transparency_bundles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chain_anchors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.claims_current ENABLE ROW LEVEL SECURITY;

-- =============================================
-- PROFILES
-- =============================================
CREATE POLICY "Users can view all profiles"
    ON public.profiles FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY "Users can update own profile"
    ON public.profiles FOR UPDATE
    TO authenticated
    USING (id = auth.uid());

-- =============================================
-- SUBMISSIONS
-- =============================================
-- Surveyors see own submissions; Auditors/Registrars see non-draft submissions
CREATE POLICY "Users can view relevant submissions"
    ON public.submissions FOR SELECT
    TO authenticated
    USING (
        created_by = auth.uid()
        OR status IN ('SUBMITTED', 'AUDIT_PASSED', 'AUDIT_FAILED', 'APPROVED', 'RETURNED')
    );

-- Anon users can see APPROVED submissions (public transparency)
CREATE POLICY "Anon can view approved submissions"
    ON public.submissions FOR SELECT
    TO anon
    USING (status = 'APPROVED');

CREATE POLICY "Users can insert own submissions"
    ON public.submissions FOR INSERT
    TO authenticated
    WITH CHECK (created_by = auth.uid());

CREATE POLICY "Users can update relevant submissions"
    ON public.submissions FOR UPDATE
    TO authenticated
    USING (
        created_by = auth.uid()
        OR EXISTS (
            SELECT 1 FROM public.profiles
            WHERE id = auth.uid() AND role IN ('AUDITOR', 'REGISTRAR', 'ADMIN')
        )
    );

CREATE POLICY "Users can delete own drafts"
    ON public.submissions FOR DELETE
    TO authenticated
    USING (created_by = auth.uid() AND status = 'DRAFT');

-- =============================================
-- CHILD TABLES (parcels, buildings, floors, components, events, geometry)
-- Same visibility as parent submission
-- =============================================

-- Helper function for child table access
CREATE OR REPLACE FUNCTION public.can_access_submission(p_submission_id TEXT)
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.submissions
        WHERE submission_id = p_submission_id
        AND (
            created_by = auth.uid()
            OR status IN ('SUBMITTED', 'AUDIT_PASSED', 'AUDIT_FAILED', 'APPROVED', 'RETURNED')
        )
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

-- PARCELS
CREATE POLICY "Access parcels via submission" ON public.parcels
    FOR ALL TO authenticated
    USING (public.can_access_submission(submission_id));
CREATE POLICY "Anon parcels" ON public.parcels
    FOR SELECT TO anon
    USING (EXISTS (SELECT 1 FROM public.submissions WHERE submission_id = parcels.submission_id AND status = 'APPROVED'));

-- BUILDINGS
CREATE POLICY "Access buildings via submission" ON public.buildings
    FOR ALL TO authenticated
    USING (public.can_access_submission(submission_id));
CREATE POLICY "Anon buildings" ON public.buildings
    FOR SELECT TO anon
    USING (EXISTS (SELECT 1 FROM public.submissions WHERE submission_id = buildings.submission_id AND status = 'APPROVED'));

-- FLOORS
CREATE POLICY "Access floors via submission" ON public.floors
    FOR ALL TO authenticated
    USING (public.can_access_submission(submission_id));
CREATE POLICY "Anon floors" ON public.floors
    FOR SELECT TO anon
    USING (EXISTS (SELECT 1 FROM public.submissions WHERE submission_id = floors.submission_id AND status = 'APPROVED'));

-- COMPONENTS
CREATE POLICY "Access components via submission" ON public.components
    FOR ALL TO authenticated
    USING (public.can_access_submission(submission_id));
CREATE POLICY "Anon components" ON public.components
    FOR SELECT TO anon
    USING (EXISTS (SELECT 1 FROM public.submissions WHERE submission_id = components.submission_id AND status = 'APPROVED'));

-- TOPOLOGY EVENTS
CREATE POLICY "Access topology events via submission" ON public.topology_events
    FOR ALL TO authenticated
    USING (public.can_access_submission(submission_id));
CREATE POLICY "Anon topology events" ON public.topology_events
    FOR SELECT TO anon
    USING (EXISTS (SELECT 1 FROM public.submissions WHERE submission_id = topology_events.submission_id AND status = 'APPROVED'));

-- RIGHTS EVENTS
CREATE POLICY "Access rights events via submission" ON public.rights_events
    FOR ALL TO authenticated
    USING (public.can_access_submission(submission_id));
CREATE POLICY "Anon rights events" ON public.rights_events
    FOR SELECT TO anon
    USING (EXISTS (SELECT 1 FROM public.submissions WHERE submission_id = rights_events.submission_id AND status = 'APPROVED'));

-- GEOMETRY STORES
CREATE POLICY "Access geometry via submission" ON public.geometry_stores
    FOR ALL TO authenticated
    USING (public.can_access_submission(submission_id));
CREATE POLICY "Anon geometry" ON public.geometry_stores
    FOR SELECT TO anon
    USING (EXISTS (SELECT 1 FROM public.submissions WHERE submission_id = geometry_stores.submission_id AND status = 'APPROVED'));

-- DOCUMENTS INDEX
CREATE POLICY "Access docs index via submission" ON public.documents_indexes
    FOR ALL TO authenticated
    USING (public.can_access_submission(submission_id));
CREATE POLICY "Anon docs index" ON public.documents_indexes
    FOR SELECT TO anon
    USING (EXISTS (SELECT 1 FROM public.submissions WHERE submission_id = documents_indexes.submission_id AND status = 'APPROVED'));

-- CLAIMS CURRENT
CREATE POLICY "Access claims via submission" ON public.claims_current
    FOR ALL TO authenticated
    USING (public.can_access_submission(submission_id));

-- =============================================
-- DOCUMENTS (global document library)
-- =============================================
CREATE POLICY "Authenticated can view documents"
    ON public.documents FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated can insert documents"
    ON public.documents FOR INSERT TO authenticated WITH CHECK (true);

-- SUBMISSION_DOCUMENTS
CREATE POLICY "Access sub_docs via submission" ON public.submission_documents
    FOR ALL TO authenticated
    USING (public.can_access_submission(submission_id));

-- =============================================
-- AUDIT REPORTS
-- =============================================
CREATE POLICY "Authenticated can view audit reports"
    ON public.audit_reports FOR SELECT TO authenticated USING (true);

CREATE POLICY "Auditors can insert audit reports"
    ON public.audit_reports FOR INSERT TO authenticated
    WITH CHECK (
        EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role IN ('AUDITOR', 'ADMIN'))
    );

CREATE POLICY "Auditors can update audit reports"
    ON public.audit_reports FOR UPDATE TO authenticated
    USING (
        EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role IN ('AUDITOR', 'ADMIN'))
    );

-- =============================================
-- REGISTRAR RECORDS
-- =============================================
CREATE POLICY "Authenticated can view registrar records"
    ON public.registrar_records FOR SELECT TO authenticated USING (true);

CREATE POLICY "Registrars can insert registrar records"
    ON public.registrar_records FOR INSERT TO authenticated
    WITH CHECK (
        EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role IN ('REGISTRAR', 'ADMIN'))
    );

CREATE POLICY "Registrars can update registrar records"
    ON public.registrar_records FOR UPDATE TO authenticated
    USING (
        EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role IN ('REGISTRAR', 'ADMIN'))
    );

-- =============================================
-- TRANSPARENCY BUNDLES (public read)
-- =============================================
CREATE POLICY "Anyone can view transparency bundles"
    ON public.transparency_bundles FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Registrars can insert bundles"
    ON public.transparency_bundles FOR INSERT TO authenticated
    WITH CHECK (
        EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role IN ('REGISTRAR', 'ADMIN'))
    );

CREATE POLICY "Registrars can update bundles"
    ON public.transparency_bundles FOR UPDATE TO authenticated
    USING (
        EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role IN ('REGISTRAR', 'ADMIN'))
    );

-- =============================================
-- CHAIN ANCHORS (public read)
-- =============================================
CREATE POLICY "Anyone can view chain anchors"
    ON public.chain_anchors FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Registrars can insert anchors"
    ON public.chain_anchors FOR INSERT TO authenticated
    WITH CHECK (
        EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role IN ('REGISTRAR', 'ADMIN'))
    );

-- =============================================
-- STORAGE POLICIES (document files)
-- =============================================
CREATE POLICY "Authenticated can upload documents"
    ON storage.objects FOR INSERT TO authenticated
    WITH CHECK (bucket_id = 'documents');

CREATE POLICY "Authenticated can read documents"
    ON storage.objects FOR SELECT TO authenticated
    USING (bucket_id = 'documents');

CREATE POLICY "Owners can delete documents"
    ON storage.objects FOR DELETE TO authenticated
    USING (bucket_id = 'documents' AND (storage.foldername(name))[1] = auth.uid()::text);
