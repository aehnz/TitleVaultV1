-- =============================================
-- TitleVault — Demo Seed Data
-- Run AFTER creating users in Supabase Auth dashboard
-- =============================================
-- NOTE: You must first create these users in Supabase Auth:
--   1. surveyor@demo.gov (password: demo123456) — role: SURVEYOR
--   2. auditor@demo.gov (password: demo123456) — role: AUDITOR  
--   3. registrar@demo.gov (password: demo123456) — role: REGISTRAR
-- Then update the UUIDs below with the actual auth.users IDs.

-- After creating users, update their profiles with correct roles:
-- UPDATE public.profiles SET role = 'AUDITOR' WHERE email = 'auditor@demo.gov';
-- UPDATE public.profiles SET role = 'REGISTRAR' WHERE email = 'registrar@demo.gov';

-- =============================================
-- Example: Insert demo submission via RPC
-- (Run from your app or Supabase SQL editor after creating users)
-- =============================================

-- You can use the save_full_submission RPC from the app to seed data:
-- The demo data from demoData.ts / complexDemoData.ts can be loaded
-- by calling saveSubmission() from the SettingsPage.

-- Alternatively, insert directly:
-- SELECT public.save_full_submission('{
--   "meta": {
--     "submission_id": "sub_demo_001",
--     "status": "APPROVED",
--     "created_by": "surveyor@demo.gov",
--     "schema_version": "v1",
--     "created_at": "2026-01-01T10:00:00Z",
--     "updated_at": "2026-01-20T15:30:00Z",
--     "revision_number": 1,
--     "locked": true
--   },
--   "parcel": { ... },
--   ...
-- }'::jsonb);
