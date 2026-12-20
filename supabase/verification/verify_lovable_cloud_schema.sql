-- VerifAI V2 Complete Read-Only Verification Queries (PostgreSQL / Supabase SQL Editor)
-- Safe to run on staging/production: SELECT statements only (zero writes, DDL, or secret outputs).
-- Covers all 42 public tables, 2 views, 33 functions, 5 triggers, 60 policies, indexes, grants & 3 storage buckets.

-- 1. Verify columns across all 42 public tables
SELECT
  table_name,
  column_name,
  data_type,
  is_nullable,
  column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN (
    'abuse_flags',
    'account_flags',
    'analyses',
    'analysis_rate_limits',
    'analysis_reports',
    'api_keys',
    'api_usage',
    'app_settings',
    'changelog_entries',
    'chat_messages',
    'chat_question_events',
    'chat_rate_limit_events',
    'chat_sessions',
    'chat_usage_counters',
    'community_post_supports',
    'community_posts',
    'consent_records',
    'credit_allocations',
    'credit_draws',
    'credit_ledger',
    'docs_config',
    'docs_sections',
    'feature_waitlist',
    'health_checks',
    'image_forensic_reports',
    'impact_applications',
    'org_ledger',
    'org_members',
    'org_teams',
    'pilot_waitlist',
    'presentations',
    'profiles',
    'referrals',
    'report_feedback',
    'review_requests',
    'sandbox_keys',
    'submission_links',
    'subscriptions',
    'team_members',
    'verification_receipts',
    'webhook_deliveries',
    'webhooks'
  )
ORDER BY table_name, ordinal_position;

-- 2. Verify Row Level Security (RLS) is enabled on all 42 public tables
SELECT
  n.nspname AS schema_name,
  c.relname AS table_name,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS force_rls
FROM pg_catalog.pg_class c
JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relkind = 'r'
  AND c.relname IN (
    'abuse_flags',
    'account_flags',
    'analyses',
    'analysis_rate_limits',
    'analysis_reports',
    'api_keys',
    'api_usage',
    'app_settings',
    'changelog_entries',
    'chat_messages',
    'chat_question_events',
    'chat_rate_limit_events',
    'chat_sessions',
    'chat_usage_counters',
    'community_post_supports',
    'community_posts',
    'consent_records',
    'credit_allocations',
    'credit_draws',
    'credit_ledger',
    'docs_config',
    'docs_sections',
    'feature_waitlist',
    'health_checks',
    'image_forensic_reports',
    'impact_applications',
    'org_ledger',
    'org_members',
    'org_teams',
    'pilot_waitlist',
    'presentations',
    'profiles',
    'referrals',
    'report_feedback',
    'review_requests',
    'sandbox_keys',
    'submission_links',
    'subscriptions',
    'team_members',
    'verification_receipts',
    'webhook_deliveries',
    'webhooks'
  )
ORDER BY c.relname;

-- 3. Verify public views (security_invoker + columns)
SELECT
  c.relname AS view_name,
  c.reloptions AS view_options,
  v.view_definition
FROM pg_catalog.pg_class c
JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
JOIN information_schema.views v ON v.table_schema = n.nspname AND v.table_name = c.relname
WHERE n.nspname = 'public'
  AND c.relkind = 'v'
  AND c.relname IN ('public_analyses', 'public_feed')
ORDER BY c.relname;

-- 4. Verify all 60 RLS policies across public tables and storage.objects
SELECT
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
FROM pg_policies
WHERE (schemaname = 'public' AND tablename IN (
    'abuse_flags',
    'account_flags',
    'analyses',
    'analysis_rate_limits',
    'analysis_reports',
    'api_keys',
    'api_usage',
    'app_settings',
    'changelog_entries',
    'chat_messages',
    'chat_question_events',
    'chat_rate_limit_events',
    'chat_sessions',
    'chat_usage_counters',
    'community_post_supports',
    'community_posts',
    'consent_records',
    'credit_allocations',
    'credit_draws',
    'credit_ledger',
    'docs_config',
    'docs_sections',
    'feature_waitlist',
    'health_checks',
    'image_forensic_reports',
    'impact_applications',
    'org_ledger',
    'org_members',
    'org_teams',
    'pilot_waitlist',
    'presentations',
    'profiles',
    'referrals',
    'report_feedback',
    'review_requests',
    'sandbox_keys',
    'submission_links',
    'subscriptions',
    'team_members',
    'verification_receipts',
    'webhook_deliveries',
    'webhooks'
  ))
   OR (schemaname = 'storage' AND tablename = 'objects')
ORDER BY schemaname, tablename, policyname;

-- 5. Verify column-level privileges on security-sensitive tables (profiles, analyses, community_posts, api_keys)
SELECT
  grantee,
  table_name,
  column_name,
  privilege_type
FROM information_schema.column_privileges
WHERE table_schema = 'public'
  AND table_name IN ('profiles', 'analyses', 'community_posts', 'api_keys')
  AND grantee IN ('PUBLIC', 'anon', 'authenticated', 'service_role')
ORDER BY table_name, grantee, column_name, privilege_type;

-- 6. Verify table & view privileges across all 42 tables + 2 views
SELECT
  grantee,
  table_name,
  privilege_type
FROM information_schema.table_privileges
WHERE table_schema = 'public'
  AND table_name IN (
    'abuse_flags',
    'account_flags',
    'analyses',
    'analysis_rate_limits',
    'analysis_reports',
    'api_keys',
    'api_usage',
    'app_settings',
    'changelog_entries',
    'chat_messages',
    'chat_question_events',
    'chat_rate_limit_events',
    'chat_sessions',
    'chat_usage_counters',
    'community_post_supports',
    'community_posts',
    'consent_records',
    'credit_allocations',
    'credit_draws',
    'credit_ledger',
    'docs_config',
    'docs_sections',
    'feature_waitlist',
    'health_checks',
    'image_forensic_reports',
    'impact_applications',
    'org_ledger',
    'org_members',
    'org_teams',
    'pilot_waitlist',
    'presentations',
    'profiles',
    'public_analyses',
    'public_feed',
    'referrals',
    'report_feedback',
    'review_requests',
    'sandbox_keys',
    'submission_links',
    'subscriptions',
    'team_members',
    'verification_receipts',
    'webhook_deliveries',
    'webhooks'
  )
  AND grantee IN ('PUBLIC', 'anon', 'authenticated', 'service_role')
ORDER BY table_name, grantee, privilege_type;

-- 7. Verify all 5 triggers on auth.users, profiles, credit_ledger, and community_posts
SELECT
  n.nspname AS table_schema,
  c.relname AS table_name,
  t.tgname AS trigger_name,
  t.tgenabled AS enabled_state,
  p.proname AS function_name
FROM pg_catalog.pg_trigger t
JOIN pg_catalog.pg_class c ON c.oid = t.tgrelid
JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
JOIN pg_catalog.pg_proc p ON p.oid = t.tgfoid
WHERE NOT t.tgisinternal
  AND (
    (n.nspname = 'auth' AND c.relname = 'users')
    OR (n.nspname = 'public' AND c.relname IN ('profiles', 'credit_ledger', 'community_posts'))
  )
ORDER BY n.nspname, c.relname, t.tgname;

-- 8. Verify all 33 public functions (SECURITY DEFINER search_path, arguments, and full definitions)
SELECT
  p.proname AS function_name,
  pg_catalog.pg_get_function_identity_arguments(p.oid) AS args,
  p.prosecdef AS security_definer,
  p.proconfig AS function_config,
  pg_catalog.pg_get_functiondef(p.oid) AS definition
FROM pg_catalog.pg_proc p
JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN (
    'admin_get_credit_balance',
    'chat_finalize_ordinary_question',
    'chat_persist_assistant_message',
    'chat_persist_image_receipt_and_report',
    'chat_refund_reserved_image',
    'chat_refund_reserved_video',
    'chat_register_ordinary_question',
    'check_chat_image_rate_limit',
    'consume_credits',
    'credit_balance',
    'credit_breakdown',
    'credit_ledger_allocate',
    'docs_publicly_available',
    'get_public_analyses',
    'get_public_feed',
    'grant_credits',
    'grant_credits_src',
    'grant_owner_admin',
    'handle_new_user',
    'increment_community_support',
    'is_admin',
    'mcp_get_approved_pricing_rules',
    'mcp_get_my_receipt',
    'mcp_my_account_status',
    'mcp_my_credit_summary',
    'org_balance',
    'org_fund',
    'org_grant',
    'org_purchase',
    'prevent_community_post_tampering',
    'prevent_role_change',
    'refund_credits',
    'reserve_credits'
  )
ORDER BY p.proname;

-- 9. Verify EXECUTE grants on all 33 functions
SELECT
  specific_schema,
  routine_name,
  grantee,
  privilege_type
FROM information_schema.routine_privileges
WHERE specific_schema = 'public'
  AND routine_name IN (
    'admin_get_credit_balance',
    'chat_finalize_ordinary_question',
    'chat_persist_assistant_message',
    'chat_persist_image_receipt_and_report',
    'chat_refund_reserved_image',
    'chat_refund_reserved_video',
    'chat_register_ordinary_question',
    'check_chat_image_rate_limit',
    'consume_credits',
    'credit_balance',
    'credit_breakdown',
    'credit_ledger_allocate',
    'docs_publicly_available',
    'get_public_analyses',
    'get_public_feed',
    'grant_credits',
    'grant_credits_src',
    'grant_owner_admin',
    'handle_new_user',
    'increment_community_support',
    'is_admin',
    'mcp_get_approved_pricing_rules',
    'mcp_get_my_receipt',
    'mcp_my_account_status',
    'mcp_my_credit_summary',
    'org_balance',
    'org_fund',
    'org_grant',
    'org_purchase',
    'prevent_community_post_tampering',
    'prevent_role_change',
    'refund_credits',
    'reserve_credits'
  )
ORDER BY routine_name, grantee;

-- 10. Verify all indexes across public tables
SELECT
  tablename,
  indexname,
  indexdef
FROM pg_catalog.pg_indexes
WHERE schemaname = 'public'
ORDER BY tablename, indexname;

-- 11. Verify all 3 storage buckets
SELECT
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
FROM storage.buckets
WHERE id IN ('uploads', 'presentations', 'team-avatars')
ORDER BY id;

-- 12. Summary count check (expected V2 targets: 42 tables, 42 RLS tables, 2 views, 33 functions, 5 triggers, 60 policies, 3 buckets)
SELECT
  (SELECT count(*) FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind = 'r') AS public_tables,
  (SELECT count(*) FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relrowsecurity) AS rls_enabled_tables,
  (SELECT count(*) FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind = 'v' AND c.relname IN ('public_analyses', 'public_feed')) AS public_views,
  (SELECT count(*) FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public') AS public_functions,
  (SELECT count(*) FROM pg_catalog.pg_trigger t JOIN pg_catalog.pg_class c ON c.oid = t.tgrelid JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace WHERE NOT t.tgisinternal AND ((n.nspname = 'auth' AND c.relname = 'users') OR (n.nspname = 'public' AND c.relname IN ('profiles', 'credit_ledger', 'community_posts')))) AS expected_triggers,
  (SELECT count(*) FROM pg_policies WHERE schemaname = 'public' OR (schemaname = 'storage' AND tablename = 'objects')) AS total_policies,
  (SELECT count(*) FROM storage.buckets WHERE id IN ('uploads', 'presentations', 'team-avatars')) AS expected_buckets,
  (SELECT schedule_enabled FROM public.docs_config ORDER BY updated_at DESC LIMIT 1) AS docs_schedule_enabled,
  (SELECT status FROM public.app_settings WHERE key = 'pricing_rules' LIMIT 1) AS pricing_rules_status;
