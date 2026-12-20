-- Milestone 1.5: Narrowly scoped, auth.uid()-locked read RPCs for VerifAI MCP.
-- Enables JWT-authenticated MCP requests (and internal /api/chat) to use
-- SUPABASE_PUBLISHABLE_KEY + user JWT with zero local SUPABASE_SERVICE_ROLE_KEY,
-- while keeping verification_receipts (delete_token_hash) and arbitrary-user
-- credit functions protected from direct table/parameter access.

CREATE OR REPLACE FUNCTION public.mcp_my_account_status()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_suspended boolean := false;
  v_unlimited boolean := false;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
  END IF;

  SELECT (af.suspended_at IS NOT NULL)
    INTO v_suspended
    FROM public.account_flags AS af
   WHERE af.user_id = v_uid
   LIMIT 1;

  v_unlimited := COALESCE(public.is_admin(v_uid), false);

  RETURN jsonb_build_object(
    'user_id', v_uid,
    'suspended', COALESCE(v_suspended, false),
    'unlimited', v_unlimited
  );
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_my_account_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mcp_my_account_status() TO authenticated;

CREATE OR REPLACE FUNCTION public.mcp_my_credit_summary()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_unlimited boolean := false;
  v_balance integer := 0;
  v_breakdown jsonb := '[]'::jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
  END IF;

  v_unlimited := COALESCE(public.is_admin(v_uid), false);
  IF v_unlimited THEN
    RETURN jsonb_build_object(
      'unlimited', true,
      'balance', 999999,
      'breakdown', '[]'::jsonb
    );
  END IF;

  v_balance := GREATEST(0, COALESCE(public.credit_balance(v_uid), 0));

  SELECT COALESCE(
           jsonb_agg(
             jsonb_build_object(
               'source', b.source,
               'remaining', b.remaining,
               'next_expiry', b.next_expiry
             )
           ),
           '[]'::jsonb
         )
    INTO v_breakdown
    FROM public.credit_breakdown(v_uid) AS b;

  RETURN jsonb_build_object(
    'unlimited', false,
    'balance', v_balance,
    'breakdown', v_breakdown
  );
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_my_credit_summary() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mcp_my_credit_summary() TO authenticated;

CREATE OR REPLACE FUNCTION public.mcp_get_approved_pricing_rules()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_rules jsonb := NULL;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
  END IF;

  SELECT s.value
    INTO v_rules
    FROM public.app_settings AS s
   WHERE s.key = 'pricing_rules'
     AND lower(s.status) = 'approved'
   ORDER BY s.updated_at DESC
   LIMIT 1;

  RETURN v_rules;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_get_approved_pricing_rules() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mcp_get_approved_pricing_rules() TO authenticated;

CREATE OR REPLACE FUNCTION public.mcp_get_my_receipt(_receipt_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_receipt jsonb := NULL;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
  END IF;

  IF _receipt_id IS NULL THEN
    RETURN NULL;
  END IF;

  -- Strictly exclude delete_token_hash, consent_id, api_key_id, and user_id.
  SELECT jsonb_build_object(
           'id', vr.id,
           'media_sha256', vr.media_sha256,
           'verdict', vr.verdict,
           'score', vr.score,
           'model_version', vr.model_version,
           'created_at', vr.created_at,
           'analyzed_at', vr.analyzed_at,
           'media_deleted_at', vr.media_deleted_at,
           'signed_at', vr.signed_at,
           'source', vr.source,
           'report', vr.report,
           'signature', vr.signature,
           'key_id', vr.key_id,
           'signed_payload', vr.signed_payload
         )
    INTO v_receipt
    FROM public.verification_receipts AS vr
   WHERE vr.id = _receipt_id
     AND vr.user_id = v_uid
   LIMIT 1;

  RETURN v_receipt;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_get_my_receipt(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mcp_get_my_receipt(uuid) TO authenticated;
