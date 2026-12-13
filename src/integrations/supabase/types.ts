export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.15"
  }
  public: {
    Tables: {
      abuse_flags: {
        Row: {
          created_at: string
          detail: string | null
          id: string
          kind: string
          subject_hash: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detail?: string | null
          id?: string
          kind: string
          subject_hash?: string | null
        }
        Update: {
          created_at?: string
          detail?: string | null
          id?: string
          kind?: string
          subject_hash?: string | null
        }
        Relationships: []
      }
      account_flags: {
        Row: {
          suspend_reason: string | null
          suspended_at: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          suspend_reason?: string | null
          suspended_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          suspend_reason?: string | null
          suspended_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      analyses: {
        Row: {
          admin_notes: string | null
          analysis_time_ms: number | null
          category: string | null
          claude_latency_ms: number | null
          confidence: number | null
          content_type: string | null
          created_at: string
          expires_at: string
          explanation_bn: string | null
          explanation_en: string | null
          fake_probability: number | null
          file_size_bytes: number | null
          hf_latency_ms: number | null
          human_verdict: string | null
          id: string
          image_url: string
          is_visible: boolean | null
          model_version: string | null
          original_filename: string | null
          real_probability: number | null
          reviewed_at: string | null
          reviewed_by: string | null
          source_credibility_score: number | null
          source_domain: string | null
          trust_score: number | null
          user_id: string | null
          verdict: string | null
          verdict_bn: string | null
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          analysis_time_ms?: number | null
          category?: string | null
          claude_latency_ms?: number | null
          confidence?: number | null
          content_type?: string | null
          created_at?: string
          expires_at?: string
          explanation_bn?: string | null
          explanation_en?: string | null
          fake_probability?: number | null
          file_size_bytes?: number | null
          hf_latency_ms?: number | null
          human_verdict?: string | null
          id?: string
          image_url: string
          is_visible?: boolean | null
          model_version?: string | null
          original_filename?: string | null
          real_probability?: number | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          source_credibility_score?: number | null
          source_domain?: string | null
          trust_score?: number | null
          user_id?: string | null
          verdict?: string | null
          verdict_bn?: string | null
        }
        Update: {
          admin_notes?: string | null
          analysis_time_ms?: number | null
          category?: string | null
          claude_latency_ms?: number | null
          confidence?: number | null
          content_type?: string | null
          created_at?: string
          expires_at?: string
          explanation_bn?: string | null
          explanation_en?: string | null
          fake_probability?: number | null
          file_size_bytes?: number | null
          hf_latency_ms?: number | null
          human_verdict?: string | null
          id?: string
          image_url?: string
          is_visible?: boolean | null
          model_version?: string | null
          original_filename?: string | null
          real_probability?: number | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          source_credibility_score?: number | null
          source_domain?: string | null
          trust_score?: number | null
          user_id?: string | null
          verdict?: string | null
          verdict_bn?: string | null
        }
        Relationships: []
      }
      analysis_rate_limits: {
        Row: {
          client_hash: string
          created_at: string
          id: string
        }
        ComputedFields: never
        Insert: {
          client_hash: string
          created_at?: string
          id?: string
        }
        Update: {
          client_hash?: string
          created_at?: string
          id?: string
        }
        Relationships: []
      }
      analysis_reports: {
        Row: {
          analysis_id: string
          created_at: string
          id: string
          reason: string
          reporter_email: string | null
          reporter_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          analysis_id: string
          created_at?: string
          id?: string
          reason: string
          reporter_email?: string | null
          reporter_id?: string | null
          status?: string
        }
        Update: {
          analysis_id?: string
          created_at?: string
          id?: string
          reason?: string
          reporter_email?: string | null
          reporter_id?: string | null
          status?: string
        }
        Relationships: []
      }
      api_keys: {
        Row: {
          created_at: string
          id: string
          key_hash: string
          key_prefix: string
          name: string
          revoked_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          key_hash: string
          key_prefix: string
          name: string
          revoked_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          key_hash?: string
          key_prefix?: string
          name?: string
          revoked_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      api_usage: {
        Row: {
          created_at: string
          id: string
          is_sandbox: boolean
          key_id: string | null
          sandbox_key_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_sandbox?: boolean
          key_id?: string | null
          sandbox_key_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          is_sandbox?: boolean
          key_id?: string | null
          sandbox_key_id?: string | null
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          key: string
          status: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          status?: string
          updated_at?: string
          value: NonNullable<Json>
        }
        Update: {
          key?: string
          status?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      changelog_entries: {
        Row: {
          body_bn: string
          body_en: string
          category: string
          created_at: string
          id: string
          title_bn: string
          title_en: string
        }
        ComputedFields: never
        Insert: {
          body_bn?: string
          body_en?: string
          category: string
          created_at?: string
          id?: string
          title_bn: string
          title_en: string
        }
        Update: {
          body_bn?: string
          body_en?: string
          category?: string
          created_at?: string
          id?: string
          title_bn?: string
          title_en?: string
        }
        Relationships: []
      }
      community_posts: {
        Row: {
          body: string
          created_at: string
          id: string
          support_count: number
          tags: string[]
          user_id: string | null
          username_anon: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          support_count?: number
          tags?: string[]
          user_id?: string | null
          username_anon: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          support_count?: number
          tags?: string[]
          user_id?: string | null
          username_anon?: string
        }
        Relationships: []
      }
      consent_records: {
        Row: {
          created_at: string
          id: string
          language: string
          purpose: string
          retention_text: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          language?: string
          purpose: string
          retention_text: string
        }
        Update: {
          created_at?: string
          id?: string
          language?: string
          purpose?: string
          retention_text?: string
        }
        Relationships: []
      }
      credit_allocations: {
        Row: {
          expires_at: string | null
          id: string
          issued_at: string
          ledger_id: string | null
          original_amount: number
          remaining_amount: number
          source: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          expires_at?: string | null
          id?: string
          issued_at?: string
          ledger_id?: string | null
          original_amount: number
          remaining_amount: number
          source: string
          user_id: string
        }
        Update: {
          expires_at?: string | null
          id?: string
          issued_at?: string
          ledger_id?: string | null
          original_amount?: number
          remaining_amount?: number
          source?: string
          user_id?: string
        }
        Relationships: []
      }
      credit_draws: {
        Row: {
          allocation_id: string
          amount: number
          id: string
          ledger_id: string
        }
        ComputedFields: never
        Insert: {
          allocation_id: string
          amount: number
          id?: string
          ledger_id: string
        }
        Update: {
          allocation_id?: string
          amount?: number
          id?: string
          ledger_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "credit_draws_allocation_id_fkey"
            columns: ["allocation_id"]
            isOneToOne: false
            referencedRelation: "credit_allocations"
            referencedColumns: ["id"]
          },
        ]
      }
      credit_ledger: {
        Row: {
          created_at: string
          delta: number
          expires_at: string | null
          id: string
          idempotency_key: string
          note: string | null
          reason: string
          ref_id: string | null
          source: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          delta: number
          expires_at?: string | null
          id?: string
          idempotency_key: string
          note?: string | null
          reason: string
          ref_id?: string | null
          source?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          delta?: number
          expires_at?: string | null
          id?: string
          idempotency_key?: string
          note?: string | null
          reason?: string
          ref_id?: string | null
          source?: string | null
          user_id?: string
        }
        Relationships: []
      }
      docs_config: {
        Row: {
          ends_at: string
          id: string
          is_enabled: boolean
          schedule_enabled: boolean
          starts_at: string
          unavailable_message: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          ends_at?: string
          id?: string
          is_enabled?: boolean
          schedule_enabled?: boolean
          starts_at?: string
          unavailable_message?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          ends_at?: string
          id?: string
          is_enabled?: boolean
          schedule_enabled?: boolean
          starts_at?: string
          unavailable_message?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      docs_sections: {
        Row: {
          body_md: string
          id: string
          is_published: boolean
          section_key: string
          title: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          body_md?: string
          id?: string
          is_published?: boolean
          section_key: string
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          body_md?: string
          id?: string
          is_published?: boolean
          section_key?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      feature_waitlist: {
        Row: {
          created_at: string
          email: string
          id: string
          source: string
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          source: string
          user_agent?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          source?: string
          user_agent?: string | null
        }
        Relationships: []
      }
      health_checks: {
        Row: {
          checked_at: string
          id: string
          latency_ms: number | null
          ok: boolean
          status: string
        }
        ComputedFields: never
        Insert: {
          checked_at?: string
          id?: string
          latency_ms?: number | null
          ok: boolean
          status: string
        }
        Update: {
          checked_at?: string
          id?: string
          latency_ms?: number | null
          ok?: boolean
          status?: string
        }
        Relationships: []
      }
      impact_applications: {
        Row: {
          created_at: string
          credits_granted: number | null
          email: string
          expected_volume: number
          id: string
          org_type: string
          organization: string
          status: string
          use_case: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          credits_granted?: number | null
          email: string
          expected_volume: number
          id?: string
          org_type: string
          organization: string
          status?: string
          use_case: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          credits_granted?: number | null
          email?: string
          expected_volume?: number
          id?: string
          org_type?: string
          organization?: string
          status?: string
          use_case?: string
          user_id?: string | null
        }
        Relationships: []
      }
      org_ledger: {
        Row: {
          actor_id: string | null
          created_at: string
          delta: number
          id: string
          idempotency_key: string
          member_id: string | null
          note: string | null
          reason: string
          team_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          delta: number
          id?: string
          idempotency_key: string
          member_id?: string | null
          note?: string | null
          reason: string
          team_id: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          delta?: number
          id?: string
          idempotency_key?: string
          member_id?: string | null
          note?: string | null
          reason?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_ledger_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "org_teams"
            referencedColumns: ["id"]
          },
        ]
      }
      org_members: {
        Row: {
          created_at: string
          email: string
          id: string
          role: string
          team_id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          role?: string
          team_id: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          role?: string
          team_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "org_members_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "org_teams"
            referencedColumns: ["id"]
          },
        ]
      }
      org_teams: {
        Row: {
          created_at: string
          id: string
          name: string
          owner_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          owner_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          owner_id?: string
        }
        Relationships: []
      }
      pilot_waitlist: {
        Row: {
          consent_at: string | null
          created_at: string
          email: string
          id: string
          name: string
          org_type: string | null
          organization: string
          use_case: string
        }
        ComputedFields: never
        Insert: {
          consent_at?: string | null
          created_at?: string
          email: string
          id?: string
          name: string
          org_type?: string | null
          organization: string
          use_case: string
        }
        Update: {
          consent_at?: string | null
          created_at?: string
          email?: string
          id?: string
          name?: string
          org_type?: string | null
          organization?: string
          use_case?: string
        }
        Relationships: []
      }
      presentations: {
        Row: {
          created_at: string | null
          description: string | null
          file_size_bytes: number | null
          id: string
          is_active: boolean | null
          original_filename: string | null
          pdf_url: string | null
          pptx_url: string | null
          slide_count: number | null
          slide_image_urls: string[] | null
          title: string
          updated_at: string | null
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description?: string | null
          file_size_bytes?: number | null
          id?: string
          is_active?: boolean | null
          original_filename?: string | null
          pdf_url?: string | null
          pptx_url?: string | null
          slide_count?: number | null
          slide_image_urls?: string[] | null
          title?: string
          updated_at?: string | null
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string | null
          description?: string | null
          file_size_bytes?: number | null
          id?: string
          is_active?: boolean | null
          original_filename?: string | null
          pdf_url?: string | null
          pptx_url?: string | null
          slide_count?: number | null
          slide_image_urls?: string[] | null
          title?: string
          updated_at?: string | null
          uploaded_by?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          analyses_count: number | null
          created_at: string
          display_name: string | null
          email: string | null
          full_name: string | null
          id: string
          is_admin: boolean | null
          organization: string | null
          role: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          analyses_count?: number | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          full_name?: string | null
          id: string
          is_admin?: boolean | null
          organization?: string | null
          role?: string
          updated_at?: string | null
        }
        Update: {
          analyses_count?: number | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          full_name?: string | null
          id?: string
          is_admin?: boolean | null
          organization?: string | null
          role?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      referrals: {
        Row: {
          created_at: string
          id: string
          referred_id: string
          referrer_id: string
          rewarded_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          referred_id: string
          referrer_id: string
          rewarded_at?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          referred_id?: string
          referrer_id?: string
          rewarded_at?: string | null
        }
        Relationships: []
      }
      report_feedback: {
        Row: {
          answer: string
          created_at: string
          id: string
          receipt_id: string
        }
        ComputedFields: never
        Insert: {
          answer: string
          created_at?: string
          id?: string
          receipt_id: string
        }
        Update: {
          answer?: string
          created_at?: string
          id?: string
          receipt_id?: string
        }
        Relationships: []
      }
      review_requests: {
        Row: {
          created_at: string
          email: string | null
          id: string
          receipt_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          receipt_id: string
          status?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          receipt_id?: string
          status?: string
        }
        Relationships: []
      }
      sandbox_keys: {
        Row: {
          client_hash: string
          created_at: string
          expires_at: string
          id: string
          key_hash: string
        }
        ComputedFields: never
        Insert: {
          client_hash: string
          created_at?: string
          expires_at: string
          id?: string
          key_hash: string
        }
        Update: {
          client_hash?: string
          created_at?: string
          expires_at?: string
          id?: string
          key_hash?: string
        }
        Relationships: []
      }
      submission_links: {
        Row: {
          key: string
          updated_at: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          url?: string | null
        }
        Update: {
          key?: string
          updated_at?: string
          url?: string | null
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          cancel_at_period_end: boolean | null
          created_at: string | null
          current_period_end: string | null
          current_period_start: string | null
          environment: string
          id: string
          paddle_customer_id: string
          paddle_subscription_id: string
          price_id: string
          product_id: string
          status: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cancel_at_period_end?: boolean | null
          created_at?: string | null
          current_period_end?: string | null
          current_period_start?: string | null
          environment?: string
          id?: string
          paddle_customer_id: string
          paddle_subscription_id: string
          price_id: string
          product_id: string
          status?: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          cancel_at_period_end?: boolean | null
          created_at?: string | null
          current_period_end?: string | null
          current_period_start?: string | null
          environment?: string
          id?: string
          paddle_customer_id?: string
          paddle_subscription_id?: string
          price_id?: string
          product_id?: string
          status?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      team_members: {
        Row: {
          avatar_url: string | null
          bio: string | null
          created_at: string
          email: string | null
          full_name: string
          id: string
          is_active: boolean
          role: string
          social_links: NonNullable<Json>
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          email?: string | null
          full_name: string
          id?: string
          is_active?: boolean
          role: string
          social_links?: NonNullable<Json>
          sort_order?: number
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
          is_active?: boolean
          role?: string
          social_links?: NonNullable<Json>
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      verification_receipts: {
        Row: {
          analyzed_at: string | null
          api_key_id: string | null
          consent_at: string | null
          consent_id: string | null
          created_at: string
          delete_token_hash: string | null
          id: string
          key_id: string
          media_deleted_at: string | null
          media_sha256: string
          model_version: string
          report: Json | null
          score: number
          signature: string
          signed_at: string | null
          signed_payload: string
          source: string
          user_id: string | null
          verdict: string
        }
        ComputedFields: never
        Insert: {
          analyzed_at?: string | null
          api_key_id?: string | null
          consent_at?: string | null
          consent_id?: string | null
          created_at?: string
          delete_token_hash?: string | null
          id?: string
          key_id: string
          media_deleted_at?: string | null
          media_sha256: string
          model_version: string
          report?: Json | null
          score: number
          signature: string
          signed_at?: string | null
          signed_payload: string
          source?: string
          user_id?: string | null
          verdict: string
        }
        Update: {
          analyzed_at?: string | null
          api_key_id?: string | null
          consent_at?: string | null
          consent_id?: string | null
          created_at?: string
          delete_token_hash?: string | null
          id?: string
          key_id?: string
          media_deleted_at?: string | null
          media_sha256?: string
          model_version?: string
          report?: Json | null
          score?: number
          signature?: string
          signed_at?: string | null
          signed_payload?: string
          source?: string
          user_id?: string | null
          verdict?: string
        }
        Relationships: []
      }
      webhook_deliveries: {
        Row: {
          attempts: number
          created_at: string
          event: string
          id: string
          last_status_code: number | null
          next_attempt_at: string
          payload: string
          status: string
          webhook_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          event: string
          id?: string
          last_status_code?: number | null
          next_attempt_at?: string
          payload: string
          status?: string
          webhook_id: string
        }
        Update: {
          attempts?: number
          created_at?: string
          event?: string
          id?: string
          last_status_code?: number | null
          next_attempt_at?: string
          payload?: string
          status?: string
          webhook_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "webhook_deliveries_webhook_id_fkey"
            columns: ["webhook_id"]
            isOneToOne: false
            referencedRelation: "webhooks"
            referencedColumns: ["id"]
          },
        ]
      }
      webhooks: {
        Row: {
          active: boolean
          created_at: string
          events: string[]
          id: string
          secret: string
          url: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          events: string[]
          id?: string
          secret: string
          url: string
          user_id: string
        }
        Update: {
          active?: boolean
          created_at?: string
          events?: string[]
          id?: string
          secret?: string
          url?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      public_analyses: {
        Row: {
          confidence: number | null
          created_at: string | null
          id: string | null
          trust_score: number | null
          verdict: string | null
          verdict_bn: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      public_feed: {
        Row: {
          category: string | null
          confidence: number | null
          created_at: string | null
          human_verdict: string | null
          id: string | null
          source_credibility_score: number | null
          source_domain: string | null
          trust_score: number | null
          verdict: string | null
          verdict_bn: string | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      consume_credits: {
        Args: { _key: string; _ref: string }
        Returns: undefined
      }
      credit_balance: { Args: { _user: string }; Returns: number }
      credit_breakdown: {
        Args: { _user: string }
        Returns: {
          next_expiry: string
          remaining: number
          source: string
        }[]
      }
      docs_publicly_available: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      grant_credits: {
        Args: {
          _amount: number
          _key: string
          _note: string
          _reason: string
          _user: string
        }
        Returns: undefined
      }
      grant_credits_src: {
        Args: {
          _amount: number
          _expires: string
          _key: string
          _note: string
          _reason: string
          _source: string
          _user: string
        }
        Returns: undefined
      }
      increment_community_support: {
        Args: { post_id: string }
        Returns: number
      }
      is_admin: { Args: { _user_id: string }; Returns: boolean }
      org_balance: { Args: { _team: string }; Returns: number }
      org_fund: {
        Args: { _amount: number; _key: string; _team: string; _user: string }
        Returns: undefined
      }
      org_grant: {
        Args: {
          _actor: string
          _amount: number
          _key: string
          _member: string
          _note: string
          _team: string
        }
        Returns: undefined
      }
      org_purchase: {
        Args: { _actor: string; _amount: number; _key: string; _team: string }
        Returns: undefined
      }
      refund_credits: { Args: { _key: string }; Returns: undefined }
      reserve_credits: {
        Args: { _amount: number; _key: string; _user: string }
        Returns: number
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
