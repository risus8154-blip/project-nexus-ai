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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      ai_experiments: {
        Row: {
          completed_at: string | null
          configuration: NonNullable<Json>
          created_at: string
          dataset_version: string | null
          experiment_name: string
          hypothesis: string | null
          id: string
          model_version_id: string | null
          results: NonNullable<Json>
          started_at: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          configuration?: NonNullable<Json>
          created_at?: string
          dataset_version?: string | null
          experiment_name: string
          hypothesis?: string | null
          id?: string
          model_version_id?: string | null
          results?: NonNullable<Json>
          started_at?: string | null
          status?: string
          user_id: string
        }
        Update: {
          completed_at?: string | null
          configuration?: NonNullable<Json>
          created_at?: string
          dataset_version?: string | null
          experiment_name?: string
          hypothesis?: string | null
          id?: string
          model_version_id?: string | null
          results?: NonNullable<Json>
          started_at?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_experiments_model_version_id_fkey"
            columns: ["model_version_id"]
            isOneToOne: false
            referencedRelation: "model_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_research: {
        Row: {
          agent_name: string
          asset_id: string | null
          conclusion: string | null
          confidence: number | null
          created_at: string
          evidence: NonNullable<Json>
          id: string
          market_id: string | null
          research_type: string
          source_refs: NonNullable<Json>
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agent_name: string
          asset_id?: string | null
          conclusion?: string | null
          confidence?: number | null
          created_at?: string
          evidence?: NonNullable<Json>
          id?: string
          market_id?: string | null
          research_type: string
          source_refs?: NonNullable<Json>
          title: string
          user_id: string
        }
        Update: {
          agent_name?: string
          asset_id?: string | null
          conclusion?: string | null
          confidence?: number | null
          created_at?: string
          evidence?: NonNullable<Json>
          id?: string
          market_id?: string | null
          research_type?: string
          source_refs?: NonNullable<Json>
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_research_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_research_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "exchange_markets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_research_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "v_nexus_exchange_ticker_feed"
            referencedColumns: ["market_id"]
          },
        ]
      }
      airdrop_alerts: {
        Row: {
          alert_type: string
          campaign_id: string | null
          created_at: string
          delivered_at: string | null
          id: string
          is_read: boolean
          message: string | null
          metadata: NonNullable<Json>
          scheduled_for: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          alert_type: string
          campaign_id?: string | null
          created_at?: string
          delivered_at?: string | null
          id?: string
          is_read?: boolean
          message?: string | null
          metadata?: NonNullable<Json>
          scheduled_for?: string | null
          title: string
          user_id: string
        }
        Update: {
          alert_type?: string
          campaign_id?: string | null
          created_at?: string
          delivered_at?: string | null
          id?: string
          is_read?: boolean
          message?: string | null
          metadata?: NonNullable<Json>
          scheduled_for?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "airdrop_alerts_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "airdrop_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      airdrop_campaigns: {
        Row: {
          announcement_url: string | null
          campaign_status: string
          campaign_url: string | null
          chain_family: string | null
          chain_ids: string[]
          claim_end_at: string | null
          claim_start_at: string | null
          created_at: string
          eligibility_summary: string | null
          end_at: string | null
          estimated_cost_usd: number | null
          estimated_time_minutes: number | null
          external_campaign_id: string | null
          id: string
          is_published: boolean
          last_seen_at: string
          last_verified_at: string | null
          official_domain: string | null
          official_url: string | null
          project_name: string
          requirements_summary: string | null
          reward_description: string | null
          reward_value_confidence: string
          reward_value_high_usd: number | null
          reward_value_low_usd: number | null
          risk_flags: NonNullable<Json>
          risk_score: number | null
          slug: string | null
          snapshot_at: string | null
          source_id: string | null
          source_payload: NonNullable<Json>
          source_published_at: string | null
          start_at: string | null
          terms_url: string | null
          ticker: string | null
          updated_at: string
          verification_status: string
        }
        ComputedFields: never
        Insert: {
          announcement_url?: string | null
          campaign_status?: string
          campaign_url?: string | null
          chain_family?: string | null
          chain_ids?: string[]
          claim_end_at?: string | null
          claim_start_at?: string | null
          created_at?: string
          eligibility_summary?: string | null
          end_at?: string | null
          estimated_cost_usd?: number | null
          estimated_time_minutes?: number | null
          external_campaign_id?: string | null
          id?: string
          is_published?: boolean
          last_seen_at?: string
          last_verified_at?: string | null
          official_domain?: string | null
          official_url?: string | null
          project_name: string
          requirements_summary?: string | null
          reward_description?: string | null
          reward_value_confidence?: string
          reward_value_high_usd?: number | null
          reward_value_low_usd?: number | null
          risk_flags?: NonNullable<Json>
          risk_score?: number | null
          slug?: string | null
          snapshot_at?: string | null
          source_id?: string | null
          source_payload?: NonNullable<Json>
          source_published_at?: string | null
          start_at?: string | null
          terms_url?: string | null
          ticker?: string | null
          updated_at?: string
          verification_status?: string
        }
        Update: {
          announcement_url?: string | null
          campaign_status?: string
          campaign_url?: string | null
          chain_family?: string | null
          chain_ids?: string[]
          claim_end_at?: string | null
          claim_start_at?: string | null
          created_at?: string
          eligibility_summary?: string | null
          end_at?: string | null
          estimated_cost_usd?: number | null
          estimated_time_minutes?: number | null
          external_campaign_id?: string | null
          id?: string
          is_published?: boolean
          last_seen_at?: string
          last_verified_at?: string | null
          official_domain?: string | null
          official_url?: string | null
          project_name?: string
          requirements_summary?: string | null
          reward_description?: string | null
          reward_value_confidence?: string
          reward_value_high_usd?: number | null
          reward_value_low_usd?: number | null
          risk_flags?: NonNullable<Json>
          risk_score?: number | null
          slug?: string | null
          snapshot_at?: string | null
          source_id?: string | null
          source_payload?: NonNullable<Json>
          source_published_at?: string | null
          start_at?: string | null
          terms_url?: string | null
          ticker?: string | null
          updated_at?: string
          verification_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "airdrop_campaigns_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "airdrop_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      airdrop_discovery_runs: {
        Row: {
          checked_at: string
          details: NonNullable<Json>
          error_message: string | null
          id: string
          items_found: number
          items_saved: number
          run_status: string
          source_code: string
          source_id: string | null
        }
        ComputedFields: never
        Insert: {
          checked_at?: string
          details?: NonNullable<Json>
          error_message?: string | null
          id?: string
          items_found?: number
          items_saved?: number
          run_status?: string
          source_code: string
          source_id?: string | null
        }
        Update: {
          checked_at?: string
          details?: NonNullable<Json>
          error_message?: string | null
          id?: string
          items_found?: number
          items_saved?: number
          run_status?: string
          source_code?: string
          source_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "airdrop_discovery_runs_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "airdrop_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      airdrop_research_reports: {
        Row: {
          campaign_id: string | null
          evidence_sources: NonNullable<Json>
          generated_at: string
          id: string
          is_published: boolean
          model_version: string | null
          report_type: string
          risk_analysis: NonNullable<Json>
          summary: string | null
          thesis: NonNullable<Json>
          title: string
        }
        ComputedFields: never
        Insert: {
          campaign_id?: string | null
          evidence_sources?: NonNullable<Json>
          generated_at?: string
          id?: string
          is_published?: boolean
          model_version?: string | null
          report_type?: string
          risk_analysis?: NonNullable<Json>
          summary?: string | null
          thesis?: NonNullable<Json>
          title: string
        }
        Update: {
          campaign_id?: string | null
          evidence_sources?: NonNullable<Json>
          generated_at?: string
          id?: string
          is_published?: boolean
          model_version?: string | null
          report_type?: string
          risk_analysis?: NonNullable<Json>
          summary?: string | null
          thesis?: NonNullable<Json>
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "airdrop_research_reports_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "airdrop_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      airdrop_sources: {
        Row: {
          api_docs_url: string | null
          created_at: string
          display_name: string
          enabled: boolean
          feed_url: string | null
          health_status: string
          homepage_url: string | null
          id: string
          integration_mode: string
          last_checked_at: string | null
          source_code: string
          source_type: string
          terms_url: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          api_docs_url?: string | null
          created_at?: string
          display_name: string
          enabled?: boolean
          feed_url?: string | null
          health_status?: string
          homepage_url?: string | null
          id?: string
          integration_mode?: string
          last_checked_at?: string | null
          source_code: string
          source_type?: string
          terms_url?: string | null
          updated_at?: string
        }
        Update: {
          api_docs_url?: string | null
          created_at?: string
          display_name?: string
          enabled?: boolean
          feed_url?: string | null
          health_status?: string
          homepage_url?: string | null
          id?: string
          integration_mode?: string
          last_checked_at?: string | null
          source_code?: string
          source_type?: string
          terms_url?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      airdrop_task_execution_logs: {
        Row: {
          created_at: string
          error_message: string | null
          execution_mode: string
          execution_status: string
          finished_at: string | null
          id: string
          idempotency_key: string | null
          progress_id: string | null
          request_summary: NonNullable<Json>
          result_summary: NonNullable<Json>
          started_at: string | null
          task_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          execution_mode?: string
          execution_status?: string
          finished_at?: string | null
          id?: string
          idempotency_key?: string | null
          progress_id?: string | null
          request_summary?: NonNullable<Json>
          result_summary?: NonNullable<Json>
          started_at?: string | null
          task_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          execution_mode?: string
          execution_status?: string
          finished_at?: string | null
          id?: string
          idempotency_key?: string | null
          progress_id?: string | null
          request_summary?: NonNullable<Json>
          result_summary?: NonNullable<Json>
          started_at?: string | null
          task_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "airdrop_task_execution_logs_progress_id_fkey"
            columns: ["progress_id"]
            isOneToOne: false
            referencedRelation: "user_airdrop_task_progress"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "airdrop_task_execution_logs_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "airdrop_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      airdrop_tasks: {
        Row: {
          action_url: string | null
          automation_mode: string
          campaign_id: string
          chain_id: string | null
          created_at: string
          description: string | null
          estimated_cost_usd: number | null
          external_task_id: string | null
          id: string
          is_required: boolean
          official_domain: string | null
          proof_requirements: NonNullable<Json>
          requires_funds: boolean
          requires_wallet_signature: boolean
          risk_flags: NonNullable<Json>
          sequence_no: number
          task_type: string
          title: string
          updated_at: string
          verification_method: string
        }
        ComputedFields: never
        Insert: {
          action_url?: string | null
          automation_mode?: string
          campaign_id: string
          chain_id?: string | null
          created_at?: string
          description?: string | null
          estimated_cost_usd?: number | null
          external_task_id?: string | null
          id?: string
          is_required?: boolean
          official_domain?: string | null
          proof_requirements?: NonNullable<Json>
          requires_funds?: boolean
          requires_wallet_signature?: boolean
          risk_flags?: NonNullable<Json>
          sequence_no?: number
          task_type?: string
          title: string
          updated_at?: string
          verification_method?: string
        }
        Update: {
          action_url?: string | null
          automation_mode?: string
          campaign_id?: string
          chain_id?: string | null
          created_at?: string
          description?: string | null
          estimated_cost_usd?: number | null
          external_task_id?: string | null
          id?: string
          is_required?: boolean
          official_domain?: string | null
          proof_requirements?: NonNullable<Json>
          requires_funds?: boolean
          requires_wallet_signature?: boolean
          risk_flags?: NonNullable<Json>
          sequence_no?: number
          task_type?: string
          title?: string
          updated_at?: string
          verification_method?: string
        }
        Relationships: [
          {
            foreignKeyName: "airdrop_tasks_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "airdrop_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      airdrop_transaction_approvals: {
        Row: {
          allowance_amount: string | null
          approval_status: string
          broadcast_at: string | null
          campaign_id: string | null
          chain_id: string
          confirmed_at: string | null
          contract_address: string | null
          created_at: string
          decoded_action_summary: string | null
          id: string
          reviewed_at: string | null
          risk_flags: NonNullable<Json>
          spender_address: string | null
          task_id: string | null
          to_address: string | null
          token_symbol: string | null
          transaction_value: number | null
          tx_hash: string | null
          updated_at: string
          user_id: string
          wallet_id: string | null
        }
        ComputedFields: never
        Insert: {
          allowance_amount?: string | null
          approval_status?: string
          broadcast_at?: string | null
          campaign_id?: string | null
          chain_id: string
          confirmed_at?: string | null
          contract_address?: string | null
          created_at?: string
          decoded_action_summary?: string | null
          id?: string
          reviewed_at?: string | null
          risk_flags?: NonNullable<Json>
          spender_address?: string | null
          task_id?: string | null
          to_address?: string | null
          token_symbol?: string | null
          transaction_value?: number | null
          tx_hash?: string | null
          updated_at?: string
          user_id: string
          wallet_id?: string | null
        }
        Update: {
          allowance_amount?: string | null
          approval_status?: string
          broadcast_at?: string | null
          campaign_id?: string | null
          chain_id?: string
          confirmed_at?: string | null
          contract_address?: string | null
          created_at?: string
          decoded_action_summary?: string | null
          id?: string
          reviewed_at?: string | null
          risk_flags?: NonNullable<Json>
          spender_address?: string | null
          task_id?: string | null
          to_address?: string | null
          token_symbol?: string | null
          transaction_value?: number | null
          tx_hash?: string | null
          updated_at?: string
          user_id?: string
          wallet_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "airdrop_transaction_approvals_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "airdrop_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "airdrop_transaction_approvals_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "airdrop_tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "airdrop_transaction_approvals_wallet_id_fkey"
            columns: ["wallet_id"]
            isOneToOne: false
            referencedRelation: "user_wallets"
            referencedColumns: ["id"]
          },
        ]
      }
      asset_symbol_aliases: {
        Row: {
          canonical_symbol: string
          created_at: string
          exchange_code: string
          id: string
          mapping_reason: string
          raw_symbol: string
        }
        ComputedFields: never
        Insert: {
          canonical_symbol: string
          created_at?: string
          exchange_code?: string
          id?: string
          mapping_reason: string
          raw_symbol: string
        }
        Update: {
          canonical_symbol?: string
          created_at?: string
          exchange_code?: string
          id?: string
          mapping_reason?: string
          raw_symbol?: string
        }
        Relationships: []
      }
      assets: {
        Row: {
          coingecko_id: string | null
          created_at: string
          id: string
          is_enabled: boolean
          is_stablecoin: boolean
          name: string
          network: string
          symbol: string
        }
        ComputedFields: never
        Insert: {
          coingecko_id?: string | null
          created_at?: string
          id?: string
          is_enabled?: boolean
          is_stablecoin?: boolean
          name: string
          network?: string
          symbol: string
        }
        Update: {
          coingecko_id?: string | null
          created_at?: string
          id?: string
          is_enabled?: boolean
          is_stablecoin?: boolean
          name?: string
          network?: string
          symbol?: string
        }
        Relationships: []
      }
      audit_logs: {
        Row: {
          action: string
          actor_type: string
          created_at: string
          details: NonNullable<Json>
          entity_id: string | null
          entity_type: string | null
          id: number
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_type?: string
          created_at?: string
          details?: NonNullable<Json>
          entity_id?: string | null
          entity_type?: string | null
          id?: never
          user_id?: string | null
        }
        Update: {
          action?: string
          actor_type?: string
          created_at?: string
          details?: NonNullable<Json>
          entity_id?: string | null
          entity_type?: string | null
          id?: never
          user_id?: string | null
        }
        Relationships: []
      }
      backtest_runs: {
        Row: {
          completed_at: string | null
          config: NonNullable<Json>
          created_at: string
          end_time: string | null
          error_message: string | null
          id: string
          initial_balance: number
          market_id: string | null
          metrics: NonNullable<Json>
          start_time: string | null
          started_at: string | null
          status: string
          strategy_version_id: string | null
          timeframe: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          config?: NonNullable<Json>
          created_at?: string
          end_time?: string | null
          error_message?: string | null
          id?: string
          initial_balance?: number
          market_id?: string | null
          metrics?: NonNullable<Json>
          start_time?: string | null
          started_at?: string | null
          status?: string
          strategy_version_id?: string | null
          timeframe?: string | null
          user_id: string
        }
        Update: {
          completed_at?: string | null
          config?: NonNullable<Json>
          created_at?: string
          end_time?: string | null
          error_message?: string | null
          id?: string
          initial_balance?: number
          market_id?: string | null
          metrics?: NonNullable<Json>
          start_time?: string | null
          started_at?: string | null
          status?: string
          strategy_version_id?: string | null
          timeframe?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "backtest_runs_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "exchange_markets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "backtest_runs_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "v_nexus_exchange_ticker_feed"
            referencedColumns: ["market_id"]
          },
          {
            foreignKeyName: "backtest_runs_strategy_version_id_fkey"
            columns: ["strategy_version_id"]
            isOneToOne: false
            referencedRelation: "strategy_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      data_source_status: {
        Row: {
          details: NonNullable<Json>
          id: string
          last_error: string | null
          last_error_at: string | null
          last_success_at: string | null
          source_code: string
          source_name: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          details?: NonNullable<Json>
          id?: string
          last_error?: string | null
          last_error_at?: string | null
          last_success_at?: string | null
          source_code: string
          source_name: string
          status?: string
          updated_at?: string
        }
        Update: {
          details?: NonNullable<Json>
          id?: string
          last_error?: string | null
          last_error_at?: string | null
          last_success_at?: string | null
          source_code?: string
          source_name?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      exchange_markets: {
        Row: {
          base_asset_id: string
          created_at: string
          exchange_id: string
          id: string
          is_active: boolean
          market_symbol: string
          market_type: string
          min_notional: number | null
          min_quantity: number | null
          price_precision: number | null
          quantity_precision: number | null
          quote_asset_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          base_asset_id: string
          created_at?: string
          exchange_id: string
          id?: string
          is_active?: boolean
          market_symbol: string
          market_type?: string
          min_notional?: number | null
          min_quantity?: number | null
          price_precision?: number | null
          quantity_precision?: number | null
          quote_asset_id: string
          updated_at?: string
        }
        Update: {
          base_asset_id?: string
          created_at?: string
          exchange_id?: string
          id?: string
          is_active?: boolean
          market_symbol?: string
          market_type?: string
          min_notional?: number | null
          min_quantity?: number | null
          price_precision?: number | null
          quantity_precision?: number | null
          quote_asset_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exchange_markets_base_asset_id_fkey"
            columns: ["base_asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exchange_markets_exchange_id_fkey"
            columns: ["exchange_id"]
            isOneToOne: false
            referencedRelation: "exchanges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exchange_markets_quote_asset_id_fkey"
            columns: ["quote_asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
        ]
      }
      exchanges: {
        Row: {
          code: string
          created_at: string
          id: string
          is_enabled: boolean
          name: string
          supports_derivatives: boolean
          supports_spot: boolean
          website_url: string | null
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: string
          is_enabled?: boolean
          name: string
          supports_derivatives?: boolean
          supports_spot?: boolean
          website_url?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          is_enabled?: boolean
          name?: string
          supports_derivatives?: boolean
          supports_spot?: boolean
          website_url?: string | null
        }
        Relationships: []
      }
      market_candles: {
        Row: {
          close: number
          close_time: string | null
          high: number
          id: number
          ingested_at: string
          is_final: boolean
          low: number
          market_id: string
          open: number
          open_time: string
          quote_volume: number
          source_event_time: string | null
          timeframe: string
          trade_count: number | null
          volume: number
        }
        ComputedFields: never
        Insert: {
          close: number
          close_time?: string | null
          high: number
          id?: never
          ingested_at?: string
          is_final?: boolean
          low: number
          market_id: string
          open: number
          open_time: string
          quote_volume?: number
          source_event_time?: string | null
          timeframe: string
          trade_count?: number | null
          volume?: number
        }
        Update: {
          close?: number
          close_time?: string | null
          high?: number
          id?: never
          ingested_at?: string
          is_final?: boolean
          low?: number
          market_id?: string
          open?: number
          open_time?: string
          quote_volume?: number
          source_event_time?: string | null
          timeframe?: string
          trade_count?: number | null
          volume?: number
        }
        Relationships: [
          {
            foreignKeyName: "market_candles_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "exchange_markets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "market_candles_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "v_nexus_exchange_ticker_feed"
            referencedColumns: ["market_id"]
          },
        ]
      }
      market_tickers: {
        Row: {
          ask_price: number | null
          base_volume_24h: number | null
          bid_price: number | null
          change_percent_24h: number | null
          event_time: string | null
          high_24h: number | null
          id: number
          ingested_at: string
          last_price: number | null
          low_24h: number | null
          market_id: string
          quote_volume_24h: number | null
        }
        ComputedFields: never
        Insert: {
          ask_price?: number | null
          base_volume_24h?: number | null
          bid_price?: number | null
          change_percent_24h?: number | null
          event_time?: string | null
          high_24h?: number | null
          id?: never
          ingested_at?: string
          last_price?: number | null
          low_24h?: number | null
          market_id: string
          quote_volume_24h?: number | null
        }
        Update: {
          ask_price?: number | null
          base_volume_24h?: number | null
          bid_price?: number | null
          change_percent_24h?: number | null
          event_time?: string | null
          high_24h?: number | null
          id?: never
          ingested_at?: string
          last_price?: number | null
          low_24h?: number | null
          market_id?: string
          quote_volume_24h?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "market_tickers_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: true
            referencedRelation: "exchange_markets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "market_tickers_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: true
            referencedRelation: "v_nexus_exchange_ticker_feed"
            referencedColumns: ["market_id"]
          },
        ]
      }
      market_trade_buckets_1s: {
        Row: {
          agg_trade_count: number
          bucket_start: string
          capture_mode: string
          close_price: number
          first_agg_trade_id: string | null
          first_trade_time: string | null
          high_price: number
          id: number
          ingested_at: string
          last_agg_trade_id: string | null
          last_trade_time: string | null
          low_price: number
          market_id: string
          open_price: number
          taker_buy_base_volume: number
          taker_buy_count: number
          taker_buy_quote_volume: number
          taker_sell_base_volume: number
          taker_sell_count: number
          taker_sell_quote_volume: number
          total_base_volume: number
          total_quote_volume: number
        }
        ComputedFields: never
        Insert: {
          agg_trade_count?: number
          bucket_start: string
          capture_mode?: string
          close_price: number
          first_agg_trade_id?: string | null
          first_trade_time?: string | null
          high_price: number
          id?: never
          ingested_at?: string
          last_agg_trade_id?: string | null
          last_trade_time?: string | null
          low_price: number
          market_id: string
          open_price: number
          taker_buy_base_volume?: number
          taker_buy_count?: number
          taker_buy_quote_volume?: number
          taker_sell_base_volume?: number
          taker_sell_count?: number
          taker_sell_quote_volume?: number
          total_base_volume?: number
          total_quote_volume?: number
        }
        Update: {
          agg_trade_count?: number
          bucket_start?: string
          capture_mode?: string
          close_price?: number
          first_agg_trade_id?: string | null
          first_trade_time?: string | null
          high_price?: number
          id?: never
          ingested_at?: string
          last_agg_trade_id?: string | null
          last_trade_time?: string | null
          low_price?: number
          market_id?: string
          open_price?: number
          taker_buy_base_volume?: number
          taker_buy_count?: number
          taker_buy_quote_volume?: number
          taker_sell_base_volume?: number
          taker_sell_count?: number
          taker_sell_quote_volume?: number
          total_base_volume?: number
          total_quote_volume?: number
        }
        Relationships: [
          {
            foreignKeyName: "market_trade_buckets_1s_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "exchange_markets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "market_trade_buckets_1s_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "v_nexus_exchange_ticker_feed"
            referencedColumns: ["market_id"]
          },
        ]
      }
      market_trade_cursors: {
        Row: {
          collector_code: string
          cursor_value: string | null
          details: NonNullable<Json>
          last_error: string | null
          last_error_at: string | null
          last_success_at: string | null
          last_trade_time: string | null
          market_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          collector_code: string
          cursor_value?: string | null
          details?: NonNullable<Json>
          last_error?: string | null
          last_error_at?: string | null
          last_success_at?: string | null
          last_trade_time?: string | null
          market_id: string
          updated_at?: string
        }
        Update: {
          collector_code?: string
          cursor_value?: string | null
          details?: NonNullable<Json>
          last_error?: string | null
          last_error_at?: string | null
          last_success_at?: string | null
          last_trade_time?: string | null
          market_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "market_trade_cursors_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "exchange_markets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "market_trade_cursors_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "v_nexus_exchange_ticker_feed"
            referencedColumns: ["market_id"]
          },
        ]
      }
      market_trade_events: {
        Row: {
          aggressor_side: string
          base_quantity: number
          capture_mode: string
          exchange_trade_id: string
          id: number
          ingested_at: string
          is_aggregated: boolean
          is_buyer_maker: boolean | null
          market_id: string
          price: number
          quote_quantity: number
          raw_payload: NonNullable<Json>
          source_event_time: string | null
          trade_time: string
        }
        ComputedFields: never
        Insert: {
          aggressor_side?: string
          base_quantity: number
          capture_mode?: string
          exchange_trade_id: string
          id?: never
          ingested_at?: string
          is_aggregated?: boolean
          is_buyer_maker?: boolean | null
          market_id: string
          price: number
          quote_quantity: number
          raw_payload?: NonNullable<Json>
          source_event_time?: string | null
          trade_time: string
        }
        Update: {
          aggressor_side?: string
          base_quantity?: number
          capture_mode?: string
          exchange_trade_id?: string
          id?: never
          ingested_at?: string
          is_aggregated?: boolean
          is_buyer_maker?: boolean | null
          market_id?: string
          price?: number
          quote_quantity?: number
          raw_payload?: NonNullable<Json>
          source_event_time?: string | null
          trade_time?: string
        }
        Relationships: [
          {
            foreignKeyName: "market_trade_events_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "exchange_markets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "market_trade_events_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "v_nexus_exchange_ticker_feed"
            referencedColumns: ["market_id"]
          },
        ]
      }
      model_versions: {
        Row: {
          artifact_reference: string | null
          created_at: string
          id: string
          metrics: NonNullable<Json>
          model_name: string
          model_type: string
          status: string
          user_id: string | null
          version_label: string
        }
        ComputedFields: never
        Insert: {
          artifact_reference?: string | null
          created_at?: string
          id?: string
          metrics?: NonNullable<Json>
          model_name: string
          model_type: string
          status?: string
          user_id?: string | null
          version_label: string
        }
        Update: {
          artifact_reference?: string | null
          created_at?: string
          id?: string
          metrics?: NonNullable<Json>
          model_name?: string
          model_type?: string
          status?: string
          user_id?: string | null
          version_label?: string
        }
        Relationships: []
      }
      news_articles: {
        Row: {
          categories: string[]
          content_hash: string | null
          credibility_score: number | null
          external_id: string | null
          fetched_at: string
          id: string
          language: string | null
          published_at: string | null
          raw_metadata: NonNullable<Json>
          sentiment_label: string | null
          sentiment_score: number | null
          source: string
          summary: string | null
          title: string
          url: string
        }
        ComputedFields: never
        Insert: {
          categories?: string[]
          content_hash?: string | null
          credibility_score?: number | null
          external_id?: string | null
          fetched_at?: string
          id?: string
          language?: string | null
          published_at?: string | null
          raw_metadata?: NonNullable<Json>
          sentiment_label?: string | null
          sentiment_score?: number | null
          source: string
          summary?: string | null
          title: string
          url: string
        }
        Update: {
          categories?: string[]
          content_hash?: string | null
          credibility_score?: number | null
          external_id?: string | null
          fetched_at?: string
          id?: string
          language?: string | null
          published_at?: string | null
          raw_metadata?: NonNullable<Json>
          sentiment_label?: string | null
          sentiment_score?: number | null
          source?: string
          summary?: string | null
          title?: string
          url?: string
        }
        Relationships: []
      }
      news_asset_links: {
        Row: {
          asset_id: string
          created_at: string
          link_reason: string | null
          news_id: string
          relevance_score: number | null
        }
        ComputedFields: never
        Insert: {
          asset_id: string
          created_at?: string
          link_reason?: string | null
          news_id: string
          relevance_score?: number | null
        }
        Update: {
          asset_id?: string
          created_at?: string
          link_reason?: string | null
          news_id?: string
          relevance_score?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "news_asset_links_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "news_asset_links_news_id_fkey"
            columns: ["news_id"]
            isOneToOne: false
            referencedRelation: "news_articles"
            referencedColumns: ["id"]
          },
        ]
      }
      nexus_agent_creation_requests: {
        Row: {
          created_at: string | null
          created_worker_id: string | null
          id: string
          reason: string | null
          requested_department: string
          requested_name: string
          status: string
          template_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_worker_id?: string | null
          id?: string
          reason?: string | null
          requested_department: string
          requested_name: string
          status?: string
          template_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          created_worker_id?: string | null
          id?: string
          reason?: string | null
          requested_department?: string
          requested_name?: string
          status?: string
          template_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nexus_agent_creation_requests_created_worker_id_fkey"
            columns: ["created_worker_id"]
            isOneToOne: false
            referencedRelation: "nexus_ai_workers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nexus_agent_creation_requests_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "nexus_agent_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      nexus_agent_memory: {
        Row: {
          agent_id: string
          content: NonNullable<Json>
          created_at: string | null
          id: string
          memory_type: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agent_id: string
          content?: NonNullable<Json>
          created_at?: string | null
          id?: string
          memory_type?: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          agent_id?: string
          content?: NonNullable<Json>
          created_at?: string | null
          id?: string
          memory_type?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nexus_agent_memory_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "nexus_agents"
            referencedColumns: ["id"]
          },
        ]
      }
      nexus_agent_memory_embeddings: {
        Row: {
          content_hash: string
          created_at: string
          embedding: string
          embedding_model: string
          memory_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content_hash: string
          created_at?: string
          embedding: string
          embedding_model?: string
          memory_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          content_hash?: string
          created_at?: string
          embedding?: string
          embedding_model?: string
          memory_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nexus_agent_memory_embeddings_memory_id_fkey"
            columns: ["memory_id"]
            isOneToOne: true
            referencedRelation: "nexus_agent_memory"
            referencedColumns: ["id"]
          },
        ]
      }
      nexus_agent_templates: {
        Row: {
          created_at: string | null
          default_permissions: NonNullable<Json>
          department: string
          description: string | null
          id: string
          requires_admin_approval: boolean
          template_key: string
          template_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          default_permissions?: NonNullable<Json>
          department: string
          description?: string | null
          id?: string
          requires_admin_approval?: boolean
          template_key: string
          template_name: string
        }
        Update: {
          created_at?: string | null
          default_permissions?: NonNullable<Json>
          department?: string
          description?: string | null
          id?: string
          requires_admin_approval?: boolean
          template_key?: string
          template_name?: string
        }
        Relationships: []
      }
      nexus_agent_worker_map: {
        Row: {
          agent_id: string
          created_at: string
          department_id: string
          id: string
          user_id: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          agent_id: string
          created_at?: string
          department_id: string
          id?: string
          user_id?: string
          worker_id: string
        }
        Update: {
          agent_id?: string
          created_at?: string
          department_id?: string
          id?: string
          user_id?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nexus_agent_worker_map_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "nexus_agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nexus_agent_worker_map_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "nexus_departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nexus_agent_worker_map_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "nexus_ai_workers"
            referencedColumns: ["id"]
          },
        ]
      }
      nexus_agents: {
        Row: {
          agent_level: number
          agent_type: string
          config: NonNullable<Json>
          created_at: string
          department_id: string | null
          id: string
          instructions: string | null
          name: string
          parent_agent_id: string | null
          role: string
          skills: NonNullable<Json>
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agent_level?: number
          agent_type?: string
          config?: NonNullable<Json>
          created_at?: string
          department_id?: string | null
          id?: string
          instructions?: string | null
          name: string
          parent_agent_id?: string | null
          role?: string
          skills?: NonNullable<Json>
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          agent_level?: number
          agent_type?: string
          config?: NonNullable<Json>
          created_at?: string
          department_id?: string | null
          id?: string
          instructions?: string | null
          name?: string
          parent_agent_id?: string | null
          role?: string
          skills?: NonNullable<Json>
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nexus_agents_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "nexus_departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nexus_agents_parent_agent_id_fkey"
            columns: ["parent_agent_id"]
            isOneToOne: false
            referencedRelation: "nexus_agents"
            referencedColumns: ["id"]
          },
        ]
      }
      nexus_ai_models: {
        Row: {
          api_endpoint: string | null
          benchmark_score: number | null
          created_at: string | null
          discovery_status: string | null
          free_api_available: boolean | null
          id: string
          last_checked_at: string | null
          license: string | null
          model_name: string
          model_type: string | null
          provider: string | null
          reliability_score: number | null
          security_status: string | null
          source_url: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          api_endpoint?: string | null
          benchmark_score?: number | null
          created_at?: string | null
          discovery_status?: string | null
          free_api_available?: boolean | null
          id?: string
          last_checked_at?: string | null
          license?: string | null
          model_name: string
          model_type?: string | null
          provider?: string | null
          reliability_score?: number | null
          security_status?: string | null
          source_url?: string | null
          updated_at?: string | null
        }
        Update: {
          api_endpoint?: string | null
          benchmark_score?: number | null
          created_at?: string | null
          discovery_status?: string | null
          free_api_available?: boolean | null
          id?: string
          last_checked_at?: string | null
          license?: string | null
          model_name?: string
          model_type?: string | null
          provider?: string | null
          reliability_score?: number | null
          security_status?: string | null
          source_url?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      nexus_ai_tasks: {
        Row: {
          assigned_by_agent_id: string | null
          attempt_count: number
          completed_at: string | null
          created_at: string
          error_message: string | null
          heartbeat_at: string | null
          id: string
          input_data: NonNullable<Json>
          last_error_at: string | null
          lease_expires_at: string | null
          lease_owner: string | null
          max_attempts: number
          next_retry_at: string | null
          parent_task_id: string | null
          priority: number
          result_data: NonNullable<Json>
          review_notes: string | null
          review_status: string | null
          reviewed_at: string | null
          reviewed_by_agent_id: string | null
          started_at: string | null
          status: string
          task_description: string | null
          task_title: string
          task_type: string
          user_id: string
          worker_id: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_by_agent_id?: string | null
          attempt_count?: number
          completed_at?: string | null
          created_at?: string
          error_message?: string | null
          heartbeat_at?: string | null
          id?: string
          input_data?: NonNullable<Json>
          last_error_at?: string | null
          lease_expires_at?: string | null
          lease_owner?: string | null
          max_attempts?: number
          next_retry_at?: string | null
          parent_task_id?: string | null
          priority?: number
          result_data?: NonNullable<Json>
          review_notes?: string | null
          review_status?: string | null
          reviewed_at?: string | null
          reviewed_by_agent_id?: string | null
          started_at?: string | null
          status?: string
          task_description?: string | null
          task_title: string
          task_type: string
          user_id?: string
          worker_id?: string | null
        }
        Update: {
          assigned_by_agent_id?: string | null
          attempt_count?: number
          completed_at?: string | null
          created_at?: string
          error_message?: string | null
          heartbeat_at?: string | null
          id?: string
          input_data?: NonNullable<Json>
          last_error_at?: string | null
          lease_expires_at?: string | null
          lease_owner?: string | null
          max_attempts?: number
          next_retry_at?: string | null
          parent_task_id?: string | null
          priority?: number
          result_data?: NonNullable<Json>
          review_notes?: string | null
          review_status?: string | null
          reviewed_at?: string | null
          reviewed_by_agent_id?: string | null
          started_at?: string | null
          status?: string
          task_description?: string | null
          task_title?: string
          task_type?: string
          user_id?: string
          worker_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nexus_ai_tasks_assigned_by_agent_id_fkey"
            columns: ["assigned_by_agent_id"]
            isOneToOne: false
            referencedRelation: "nexus_agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nexus_ai_tasks_parent_task_id_fkey"
            columns: ["parent_task_id"]
            isOneToOne: false
            referencedRelation: "nexus_ai_tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nexus_ai_tasks_reviewed_by_agent_id_fkey"
            columns: ["reviewed_by_agent_id"]
            isOneToOne: false
            referencedRelation: "nexus_agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nexus_ai_tasks_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "nexus_ai_workers"
            referencedColumns: ["id"]
          },
        ]
      }
      nexus_ai_worker_logs: {
        Row: {
          created_at: string
          details: NonNullable<Json>
          id: string
          log_level: string
          message: string
          task_id: string | null
          user_id: string
          worker_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          log_level?: string
          message: string
          task_id?: string | null
          user_id?: string
          worker_id?: string | null
        }
        Update: {
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          log_level?: string
          message?: string
          task_id?: string | null
          user_id?: string
          worker_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nexus_ai_worker_logs_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "nexus_ai_tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nexus_ai_worker_logs_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "nexus_ai_workers"
            referencedColumns: ["id"]
          },
        ]
      }
      nexus_ai_workers: {
        Row: {
          created_at: string | null
          department: string
          description: string | null
          id: string
          parent_worker_id: string | null
          status: string
          worker_key: string
          worker_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          department: string
          description?: string | null
          id?: string
          parent_worker_id?: string | null
          status?: string
          worker_key: string
          worker_name: string
        }
        Update: {
          created_at?: string | null
          department?: string
          description?: string | null
          id?: string
          parent_worker_id?: string | null
          status?: string
          worker_key?: string
          worker_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "nexus_ai_workers_parent_worker_id_fkey"
            columns: ["parent_worker_id"]
            isOneToOne: false
            referencedRelation: "nexus_ai_workers"
            referencedColumns: ["id"]
          },
        ]
      }
      nexus_airdrop_alerts: {
        Row: {
          alert_type: string
          campaign_id: string | null
          created_at: string | null
          id: string
          is_read: boolean | null
          message: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          alert_type: string
          campaign_id?: string | null
          created_at?: string | null
          id?: string
          is_read?: boolean | null
          message?: string | null
          title: string
          user_id: string
        }
        Update: {
          alert_type?: string
          campaign_id?: string | null
          created_at?: string | null
          id?: string
          is_read?: boolean | null
          message?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nexus_airdrop_alerts_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "nexus_airdrop_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      nexus_airdrop_campaigns: {
        Row: {
          blockchain: string | null
          campaign_status: string | null
          campaign_type: string | null
          campaign_url: string | null
          discovered_at: string | null
          eligibility_rules: Json | null
          id: string
          project_name: string
          project_url: string | null
          reward_description: string | null
          risk_status: string | null
          source_id: string | null
        }
        ComputedFields: never
        Insert: {
          blockchain?: string | null
          campaign_status?: string | null
          campaign_type?: string | null
          campaign_url?: string | null
          discovered_at?: string | null
          eligibility_rules?: Json | null
          id?: string
          project_name: string
          project_url?: string | null
          reward_description?: string | null
          risk_status?: string | null
          source_id?: string | null
        }
        Update: {
          blockchain?: string | null
          campaign_status?: string | null
          campaign_type?: string | null
          campaign_url?: string | null
          discovered_at?: string | null
          eligibility_rules?: Json | null
          id?: string
          project_name?: string
          project_url?: string | null
          reward_description?: string | null
          risk_status?: string | null
          source_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nexus_airdrop_campaigns_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "nexus_airdrop_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      nexus_airdrop_sources: {
        Row: {
          created_at: string | null
          id: string
          source_name: string
          source_type: string | null
          source_url: string
          trust_status: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          source_name: string
          source_type?: string | null
          source_url: string
          trust_status?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          source_name?: string
          source_type?: string | null
          source_url?: string
          trust_status?: string | null
        }
        Relationships: []
      }
      nexus_airdrop_tasks: {
        Row: {
          campaign_id: string
          created_at: string | null
          id: string
          requires_human_action: boolean | null
          requires_transaction: boolean | null
          requires_wallet: boolean | null
          task_description: string | null
          task_name: string
          task_status: string | null
          task_url: string | null
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          created_at?: string | null
          id?: string
          requires_human_action?: boolean | null
          requires_transaction?: boolean | null
          requires_wallet?: boolean | null
          task_description?: string | null
          task_name: string
          task_status?: string | null
          task_url?: string | null
        }
        Update: {
          campaign_id?: string
          created_at?: string | null
          id?: string
          requires_human_action?: boolean | null
          requires_transaction?: boolean | null
          requires_wallet?: boolean | null
          task_description?: string | null
          task_name?: string
          task_status?: string | null
          task_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nexus_airdrop_tasks_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "nexus_airdrop_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      nexus_approvals: {
        Row: {
          action_details: NonNullable<Json>
          action_type: string
          agent_id: string | null
          created_at: string | null
          id: string
          reviewed_at: string | null
          status: string
          task_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action_details?: NonNullable<Json>
          action_type: string
          agent_id?: string | null
          created_at?: string | null
          id?: string
          reviewed_at?: string | null
          status?: string
          task_id?: string | null
          user_id: string
        }
        Update: {
          action_details?: NonNullable<Json>
          action_type?: string
          agent_id?: string | null
          created_at?: string | null
          id?: string
          reviewed_at?: string | null
          status?: string
          task_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nexus_approvals_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "nexus_agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nexus_approvals_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "nexus_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      nexus_core: {
        Row: {
          config: NonNullable<Json>
          core_name: string
          created_at: string | null
          id: string
          status: string
          system_instructions: string | null
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          config?: NonNullable<Json>
          core_name?: string
          created_at?: string | null
          id?: string
          status?: string
          system_instructions?: string | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          config?: NonNullable<Json>
          core_name?: string
          created_at?: string | null
          id?: string
          status?: string
          system_instructions?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      nexus_departments: {
        Row: {
          boss_agent_id: string | null
          config: NonNullable<Json>
          created_at: string | null
          description: string | null
          id: string
          name: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          boss_agent_id?: string | null
          config?: NonNullable<Json>
          created_at?: string | null
          description?: string | null
          id?: string
          name: string
          status?: string
          user_id: string
        }
        Update: {
          boss_agent_id?: string | null
          config?: NonNullable<Json>
          created_at?: string | null
          description?: string | null
          id?: string
          name?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nexus_departments_boss_agent_id_fkey"
            columns: ["boss_agent_id"]
            isOneToOne: false
            referencedRelation: "nexus_agents"
            referencedColumns: ["id"]
          },
        ]
      }
      nexus_game_account_links: {
        Row: {
          created_at: string
          display_name: string
          game_slug: string
          id: string
          last_verified_at: string | null
          link_status: string
          linked_at: string
          provider_scopes: string[]
          provider_subject: string
          token_expires_at: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string
          game_slug: string
          id?: string
          last_verified_at?: string | null
          link_status?: string
          linked_at?: string
          provider_scopes?: string[]
          provider_subject: string
          token_expires_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          display_name?: string
          game_slug?: string
          id?: string
          last_verified_at?: string | null
          link_status?: string
          linked_at?: string
          provider_scopes?: string[]
          provider_subject?: string
          token_expires_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nexus_game_account_links_game_slug_fkey"
            columns: ["game_slug"]
            isOneToOne: false
            referencedRelation: "nexus_game_agent_registry"
            referencedColumns: ["game_slug"]
          },
        ]
      }
      nexus_game_agent_preferences: {
        Row: {
          consented_at: string
          enabled: boolean
          game_slug: string
          public_username: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          consented_at?: string
          enabled?: boolean
          game_slug?: string
          public_username: string
          updated_at?: string
          user_id: string
        }
        Update: {
          consented_at?: string
          enabled?: boolean
          game_slug?: string
          public_username?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      nexus_game_agent_registry: {
        Row: {
          active: boolean
          adapter_version: string | null
          automation_status: string
          evidence: NonNullable<Json>
          evidence_checked_at: string | null
          evidence_expires_at: string | null
          game_name: string
          game_slug: string
          official_api_docs_url: string | null
          official_domain: string
          official_terms_url: string
          permitted_actions: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          adapter_version?: string | null
          automation_status?: string
          evidence?: NonNullable<Json>
          evidence_checked_at?: string | null
          evidence_expires_at?: string | null
          game_name: string
          game_slug: string
          official_api_docs_url?: string | null
          official_domain: string
          official_terms_url: string
          permitted_actions?: string[]
          updated_at?: string
        }
        Update: {
          active?: boolean
          adapter_version?: string | null
          automation_status?: string
          evidence?: NonNullable<Json>
          evidence_checked_at?: string | null
          evidence_expires_at?: string | null
          game_name?: string
          game_slug?: string
          official_api_docs_url?: string | null
          official_domain?: string
          official_terms_url?: string
          permitted_actions?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      nexus_game_agent_tasks: {
        Row: {
          action: string
          approved_at: string | null
          attempts: number
          created_at: string
          enabled: boolean
          game_slug: string
          id: string
          idempotency_key: string
          last_error: string
          last_result: NonNullable<Json>
          lease_expires_at: string | null
          lease_token: string | null
          max_attempts: number
          next_run_at: string
          scheduled_at: string
          status: string
          task_config: NonNullable<Json>
          updated_at: string
          user_approved: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          approved_at?: string | null
          attempts?: number
          created_at?: string
          enabled?: boolean
          game_slug: string
          id?: string
          idempotency_key: string
          last_error?: string
          last_result?: NonNullable<Json>
          lease_expires_at?: string | null
          lease_token?: string | null
          max_attempts?: number
          next_run_at?: string
          scheduled_at?: string
          status?: string
          task_config?: NonNullable<Json>
          updated_at?: string
          user_approved?: boolean
          user_id: string
        }
        Update: {
          action?: string
          approved_at?: string | null
          attempts?: number
          created_at?: string
          enabled?: boolean
          game_slug?: string
          id?: string
          idempotency_key?: string
          last_error?: string
          last_result?: NonNullable<Json>
          lease_expires_at?: string | null
          lease_token?: string | null
          max_attempts?: number
          next_run_at?: string
          scheduled_at?: string
          status?: string
          task_config?: NonNullable<Json>
          updated_at?: string
          user_approved?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nexus_game_agent_tasks_game_slug_fkey"
            columns: ["game_slug"]
            isOneToOne: false
            referencedRelation: "nexus_game_agent_registry"
            referencedColumns: ["game_slug"]
          },
        ]
      }
      nexus_game_discoveries: {
        Row: {
          candidate_stage: string
          created_at: string
          editorial_notes: string
          evidence_terms: string[]
          external_id: string
          id: number
          last_seen_at: string
          observed_at: string
          official_url: string | null
          published_at: string | null
          publisher: string
          snippet: string
          source_name: string
          source_url: string
          title: string
          updated_at: string
          verification_status: string
        }
        ComputedFields: never
        Insert: {
          candidate_stage?: string
          created_at?: string
          editorial_notes?: string
          evidence_terms?: string[]
          external_id: string
          id?: number
          last_seen_at?: string
          observed_at?: string
          official_url?: string | null
          published_at?: string | null
          publisher?: string
          snippet?: string
          source_name: string
          source_url: string
          title: string
          updated_at?: string
          verification_status?: string
        }
        Update: {
          candidate_stage?: string
          created_at?: string
          editorial_notes?: string
          evidence_terms?: string[]
          external_id?: string
          id?: number
          last_seen_at?: string
          observed_at?: string
          official_url?: string | null
          published_at?: string | null
          publisher?: string
          snippet?: string
          source_name?: string
          source_url?: string
          title?: string
          updated_at?: string
          verification_status?: string
        }
        Relationships: []
      }
      nexus_game_discovery_runs: {
        Row: {
          completed_at: string
          created_at: string
          id: number
          items_found: number
          items_seen: number
          items_upserted: number
          run_status: string
          source_results: NonNullable<Json>
          sources_healthy: number
          sources_total: number
          started_at: string
          trigger_type: string
          triggered_by_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          completed_at: string
          created_at?: string
          id?: number
          items_found?: number
          items_seen?: number
          items_upserted?: number
          run_status: string
          source_results?: NonNullable<Json>
          sources_healthy?: number
          sources_total?: number
          started_at: string
          trigger_type: string
          triggered_by_user_id?: string | null
        }
        Update: {
          completed_at?: string
          created_at?: string
          id?: number
          items_found?: number
          items_seen?: number
          items_upserted?: number
          run_status?: string
          source_results?: NonNullable<Json>
          sources_healthy?: number
          sources_total?: number
          started_at?: string
          trigger_type?: string
          triggered_by_user_id?: string | null
        }
        Relationships: []
      }
      nexus_game_oauth_tokens: {
        Row: {
          access_token_ciphertext: string
          expires_at: string | null
          link_id: string
          refresh_token_ciphertext: string | null
          scopes: string[]
          token_type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          access_token_ciphertext: string
          expires_at?: string | null
          link_id: string
          refresh_token_ciphertext?: string | null
          scopes?: string[]
          token_type?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          access_token_ciphertext?: string
          expires_at?: string | null
          link_id?: string
          refresh_token_ciphertext?: string | null
          scopes?: string[]
          token_type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nexus_game_oauth_tokens_link_id_fkey"
            columns: ["link_id"]
            isOneToOne: true
            referencedRelation: "nexus_game_account_links"
            referencedColumns: ["id"]
          },
        ]
      }
      nexus_game_oauth_transactions: {
        Row: {
          consumed_at: string | null
          created_at: string
          expires_at: string
          game_slug: string
          id: string
          pkce_verifier_ciphertext: string
          redirect_uri: string
          scopes: string[]
          state_hash: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          consumed_at?: string | null
          created_at?: string
          expires_at: string
          game_slug: string
          id?: string
          pkce_verifier_ciphertext: string
          redirect_uri: string
          scopes?: string[]
          state_hash: string
          user_id: string
        }
        Update: {
          consumed_at?: string | null
          created_at?: string
          expires_at?: string
          game_slug?: string
          id?: string
          pkce_verifier_ciphertext?: string
          redirect_uri?: string
          scopes?: string[]
          state_hash?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nexus_game_oauth_transactions_game_slug_fkey"
            columns: ["game_slug"]
            isOneToOne: false
            referencedRelation: "nexus_game_agent_registry"
            referencedColumns: ["game_slug"]
          },
        ]
      }
      nexus_game_runtime_controls: {
        Row: {
          pause_reason: string
          paused: boolean
          scope: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          pause_reason?: string
          paused?: boolean
          scope: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          pause_reason?: string
          paused?: boolean
          scope?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      nexus_game_strategy_reports: {
        Row: {
          created_at: string
          evidence: NonNullable<Json>
          game_name: string
          game_slug: string
          id: string
          knowledge: NonNullable<Json>
          strategy_report: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          evidence: NonNullable<Json>
          game_name: string
          game_slug: string
          id?: string
          knowledge: NonNullable<Json>
          strategy_report: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          evidence?: NonNullable<Json>
          game_name?: string
          game_slug?: string
          id?: string
          knowledge?: NonNullable<Json>
          strategy_report?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      nexus_game_user_controls: {
        Row: {
          game_slug: string
          pause_reason: string
          paused: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          game_slug: string
          pause_reason?: string
          paused?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          game_slug?: string
          pause_reason?: string
          paused?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      nexus_security_audit_logs: {
        Row: {
          action: string
          created_at: string | null
          details: Json | null
          id: string
          user_id: string | null
          worker_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string | null
          details?: Json | null
          id?: string
          user_id?: string | null
          worker_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string | null
          details?: Json | null
          id?: string
          user_id?: string | null
          worker_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nexus_security_audit_logs_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "nexus_ai_workers"
            referencedColumns: ["id"]
          },
        ]
      }
      nexus_task_logs: {
        Row: {
          agent_id: string | null
          created_at: string
          details: NonNullable<Json>
          event_type: string
          id: string
          message: string | null
          task_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agent_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          event_type: string
          id?: string
          message?: string | null
          task_id?: string | null
          user_id: string
        }
        Update: {
          agent_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          event_type?: string
          id?: string
          message?: string | null
          task_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nexus_task_logs_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "nexus_agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nexus_task_logs_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "nexus_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      nexus_tasks: {
        Row: {
          agent_id: string | null
          completed_at: string | null
          created_at: string
          description: string | null
          error_message: string | null
          id: string
          input_data: NonNullable<Json>
          result: Json | null
          status: string
          task_type: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agent_id?: string | null
          completed_at?: string | null
          created_at?: string
          description?: string | null
          error_message?: string | null
          id?: string
          input_data?: NonNullable<Json>
          result?: Json | null
          status?: string
          task_type?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          agent_id?: string | null
          completed_at?: string | null
          created_at?: string
          description?: string | null
          error_message?: string | null
          id?: string
          input_data?: NonNullable<Json>
          result?: Json | null
          status?: string
          task_type?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nexus_tasks_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "nexus_agents"
            referencedColumns: ["id"]
          },
        ]
      }
      nexus_transaction_approvals: {
        Row: {
          amount: number | null
          campaign_id: string | null
          chain_id: number
          created_at: string | null
          expires_at: string | null
          id: string
          recipient_address: string
          reviewed_at: string | null
          risk_level: string
          status: string
          token_address: string | null
          transaction_data_hash: string | null
          transaction_type: string
          user_id: string
          wallet_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          campaign_id?: string | null
          chain_id: number
          created_at?: string | null
          expires_at?: string | null
          id?: string
          recipient_address: string
          reviewed_at?: string | null
          risk_level?: string
          status?: string
          token_address?: string | null
          transaction_data_hash?: string | null
          transaction_type: string
          user_id: string
          wallet_id: string
        }
        Update: {
          amount?: number | null
          campaign_id?: string | null
          chain_id?: number
          created_at?: string | null
          expires_at?: string | null
          id?: string
          recipient_address?: string
          reviewed_at?: string | null
          risk_level?: string
          status?: string
          token_address?: string | null
          transaction_data_hash?: string | null
          transaction_type?: string
          user_id?: string
          wallet_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nexus_transaction_approvals_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "nexus_airdrop_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nexus_transaction_approvals_wallet_id_fkey"
            columns: ["wallet_id"]
            isOneToOne: false
            referencedRelation: "nexus_wallet_connections"
            referencedColumns: ["id"]
          },
        ]
      }
      nexus_user_campaigns: {
        Row: {
          campaign_id: string
          id: string
          joined_at: string | null
          participation_status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          id?: string
          joined_at?: string | null
          participation_status?: string
          user_id: string
        }
        Update: {
          campaign_id?: string
          id?: string
          joined_at?: string | null
          participation_status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nexus_user_campaigns_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "nexus_airdrop_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      nexus_user_game_watchlist: {
        Row: {
          chain: string
          cover_image_url: string | null
          created_at: string
          discovery_id: number | null
          game_name: string
          id: string
          launch_at: string | null
          official_url: string
          progression_plan: string
          research_notes: string
          reward_info: string
          stage: string
          tracking_status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          chain?: string
          cover_image_url?: string | null
          created_at?: string
          discovery_id?: number | null
          game_name: string
          id?: string
          launch_at?: string | null
          official_url: string
          progression_plan?: string
          research_notes?: string
          reward_info?: string
          stage?: string
          tracking_status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          chain?: string
          cover_image_url?: string | null
          created_at?: string
          discovery_id?: number | null
          game_name?: string
          id?: string
          launch_at?: string | null
          official_url?: string
          progression_plan?: string
          research_notes?: string
          reward_info?: string
          stage?: string
          tracking_status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nexus_user_game_watchlist_discovery_id_fkey"
            columns: ["discovery_id"]
            isOneToOne: false
            referencedRelation: "nexus_game_discoveries"
            referencedColumns: ["id"]
          },
        ]
      }
      nexus_user_task_progress: {
        Row: {
          evidence_url: string | null
          id: string
          progress_status: string
          submitted_at: string | null
          task_id: string
          user_id: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          evidence_url?: string | null
          id?: string
          progress_status?: string
          submitted_at?: string | null
          task_id: string
          user_id: string
          verified_at?: string | null
        }
        Update: {
          evidence_url?: string | null
          id?: string
          progress_status?: string
          submitted_at?: string | null
          task_id?: string
          user_id?: string
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nexus_user_task_progress_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "nexus_airdrop_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      nexus_wallet_connections: {
        Row: {
          chain: string
          created_at: string | null
          id: string
          is_primary: boolean | null
          user_id: string
          wallet_address: string
          wallet_name: string | null
        }
        ComputedFields: never
        Insert: {
          chain: string
          created_at?: string | null
          id?: string
          is_primary?: boolean | null
          user_id: string
          wallet_address: string
          wallet_name?: string | null
        }
        Update: {
          chain?: string
          created_at?: string | null
          id?: string
          is_primary?: boolean | null
          user_id?: string
          wallet_address?: string
          wallet_name?: string | null
        }
        Relationships: []
      }
      nexus_worker_permissions: {
        Row: {
          created_at: string | null
          id: string
          permission: string
          requires_approval: boolean | null
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          permission: string
          requires_approval?: boolean | null
          worker_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          permission?: string
          requires_approval?: boolean | null
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nexus_worker_permissions_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "nexus_ai_workers"
            referencedColumns: ["id"]
          },
        ]
      }
      orderbook_snapshots: {
        Row: {
          asks: NonNullable<Json>
          best_ask: number | null
          best_bid: number | null
          bids: NonNullable<Json>
          id: number
          ingested_at: string
          market_id: string
          snapshot_time: string
          spread: number | null
        }
        ComputedFields: never
        Insert: {
          asks?: NonNullable<Json>
          best_ask?: number | null
          best_bid?: number | null
          bids?: NonNullable<Json>
          id?: never
          ingested_at?: string
          market_id: string
          snapshot_time: string
          spread?: number | null
        }
        Update: {
          asks?: NonNullable<Json>
          best_ask?: number | null
          best_bid?: number | null
          bids?: NonNullable<Json>
          id?: never
          ingested_at?: string
          market_id?: string
          snapshot_time?: string
          spread?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "orderbook_snapshots_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "exchange_markets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orderbook_snapshots_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "v_nexus_exchange_ticker_feed"
            referencedColumns: ["market_id"]
          },
        ]
      }
      paper_accounts: {
        Row: {
          account_name: string
          cash_balance: number
          created_at: string
          currency: string
          id: string
          initial_balance: number
          realized_pnl: number
          risk_settings: NonNullable<Json>
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_name?: string
          cash_balance?: number
          created_at?: string
          currency?: string
          id?: string
          initial_balance?: number
          realized_pnl?: number
          risk_settings?: NonNullable<Json>
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          account_name?: string
          cash_balance?: number
          created_at?: string
          currency?: string
          id?: string
          initial_balance?: number
          realized_pnl?: number
          risk_settings?: NonNullable<Json>
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      paper_bot_events: {
        Row: {
          account_id: string
          action: string
          candle_id: number
          candle_open_time: string
          created_at: string
          id: number
          market_id: string
          reason: string | null
          setting_id: string
          signal: string
          snapshot: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          action?: string
          candle_id: number
          candle_open_time: string
          created_at?: string
          id?: never
          market_id: string
          reason?: string | null
          setting_id: string
          signal: string
          snapshot?: NonNullable<Json>
          user_id: string
        }
        Update: {
          account_id?: string
          action?: string
          candle_id?: number
          candle_open_time?: string
          created_at?: string
          id?: never
          market_id?: string
          reason?: string | null
          setting_id?: string
          signal?: string
          snapshot?: NonNullable<Json>
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "paper_bot_events_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "paper_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "paper_bot_events_candle_id_fkey"
            columns: ["candle_id"]
            isOneToOne: false
            referencedRelation: "market_candles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "paper_bot_events_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "exchange_markets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "paper_bot_events_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "v_nexus_exchange_ticker_feed"
            referencedColumns: ["market_id"]
          },
          {
            foreignKeyName: "paper_bot_events_setting_id_fkey"
            columns: ["setting_id"]
            isOneToOne: false
            referencedRelation: "paper_bot_settings"
            referencedColumns: ["id"]
          },
        ]
      }
      paper_bot_settings: {
        Row: {
          account_id: string
          created_at: string
          daily_pnl_date: string
          daily_realized_pnl: number
          enabled: boolean
          id: string
          last_error: string | null
          last_heartbeat_at: string | null
          last_processed_open_time: string | null
          last_success_at: string | null
          market_id: string
          status: string
          strategy_code: string
          timeframe: string
          updated_at: string
          user_id: string
          user_paused: boolean
        }
        ComputedFields: never
        Insert: {
          account_id: string
          created_at?: string
          daily_pnl_date?: string
          daily_realized_pnl?: number
          enabled?: boolean
          id?: string
          last_error?: string | null
          last_heartbeat_at?: string | null
          last_processed_open_time?: string | null
          last_success_at?: string | null
          market_id: string
          status?: string
          strategy_code?: string
          timeframe?: string
          updated_at?: string
          user_id: string
          user_paused?: boolean
        }
        Update: {
          account_id?: string
          created_at?: string
          daily_pnl_date?: string
          daily_realized_pnl?: number
          enabled?: boolean
          id?: string
          last_error?: string | null
          last_heartbeat_at?: string | null
          last_processed_open_time?: string | null
          last_success_at?: string | null
          market_id?: string
          status?: string
          strategy_code?: string
          timeframe?: string
          updated_at?: string
          user_id?: string
          user_paused?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "paper_bot_settings_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: true
            referencedRelation: "paper_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "paper_bot_settings_account_owner_fkey"
            columns: ["account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "paper_accounts"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "paper_bot_settings_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "exchange_markets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "paper_bot_settings_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "v_nexus_exchange_ticker_feed"
            referencedColumns: ["market_id"]
          },
        ]
      }
      paper_fills: {
        Row: {
          account_id: string
          fee_amount: number
          fill_price: number
          fill_quantity: number
          filled_at: string
          id: string
          order_id: string
          position_id: string | null
          slippage_amount: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          fee_amount?: number
          fill_price: number
          fill_quantity: number
          filled_at?: string
          id?: string
          order_id: string
          position_id?: string | null
          slippage_amount?: number
          user_id: string
        }
        Update: {
          account_id?: string
          fee_amount?: number
          fill_price?: number
          fill_quantity?: number
          filled_at?: string
          id?: string
          order_id?: string
          position_id?: string | null
          slippage_amount?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "paper_fills_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "paper_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "paper_fills_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "paper_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "paper_fills_position_id_fkey"
            columns: ["position_id"]
            isOneToOne: false
            referencedRelation: "paper_positions"
            referencedColumns: ["id"]
          },
        ]
      }
      paper_orders: {
        Row: {
          account_id: string
          average_fill_price: number | null
          client_order_id: string | null
          decision_reason: string | null
          decision_snapshot: NonNullable<Json>
          execution_mode: string
          fees_paid: number
          filled_quantity: number
          id: string
          limit_price: number | null
          market_id: string
          order_type: string
          quantity: number
          side: string
          slippage_paid: number
          status: string
          stop_price: number | null
          strategy_version_id: string | null
          submitted_at: string
          time_in_force: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          average_fill_price?: number | null
          client_order_id?: string | null
          decision_reason?: string | null
          decision_snapshot?: NonNullable<Json>
          execution_mode?: string
          fees_paid?: number
          filled_quantity?: number
          id?: string
          limit_price?: number | null
          market_id: string
          order_type: string
          quantity: number
          side: string
          slippage_paid?: number
          status?: string
          stop_price?: number | null
          strategy_version_id?: string | null
          submitted_at?: string
          time_in_force?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          account_id?: string
          average_fill_price?: number | null
          client_order_id?: string | null
          decision_reason?: string | null
          decision_snapshot?: NonNullable<Json>
          execution_mode?: string
          fees_paid?: number
          filled_quantity?: number
          id?: string
          limit_price?: number | null
          market_id?: string
          order_type?: string
          quantity?: number
          side?: string
          slippage_paid?: number
          status?: string
          stop_price?: number | null
          strategy_version_id?: string | null
          submitted_at?: string
          time_in_force?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "paper_orders_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "paper_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "paper_orders_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "exchange_markets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "paper_orders_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "v_nexus_exchange_ticker_feed"
            referencedColumns: ["market_id"]
          },
          {
            foreignKeyName: "paper_orders_strategy_version_id_fkey"
            columns: ["strategy_version_id"]
            isOneToOne: false
            referencedRelation: "strategy_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      paper_positions: {
        Row: {
          account_id: string
          average_entry_price: number
          closed_at: string | null
          id: string
          mark_price: number | null
          market_id: string
          opened_at: string
          quantity: number
          realized_pnl: number
          side: string
          status: string
          stop_loss: number | null
          strategy_version_id: string | null
          take_profit: number | null
          unrealized_pnl: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          average_entry_price: number
          closed_at?: string | null
          id?: string
          mark_price?: number | null
          market_id: string
          opened_at?: string
          quantity?: number
          realized_pnl?: number
          side: string
          status?: string
          stop_loss?: number | null
          strategy_version_id?: string | null
          take_profit?: number | null
          unrealized_pnl?: number
          user_id: string
        }
        Update: {
          account_id?: string
          average_entry_price?: number
          closed_at?: string | null
          id?: string
          mark_price?: number | null
          market_id?: string
          opened_at?: string
          quantity?: number
          realized_pnl?: number
          side?: string
          status?: string
          stop_loss?: number | null
          strategy_version_id?: string | null
          take_profit?: number | null
          unrealized_pnl?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "paper_positions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "paper_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "paper_positions_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "exchange_markets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "paper_positions_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "v_nexus_exchange_ticker_feed"
            referencedColumns: ["market_id"]
          },
          {
            foreignKeyName: "paper_positions_strategy_version_id_fkey"
            columns: ["strategy_version_id"]
            isOneToOne: false
            referencedRelation: "strategy_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      paper_runner_status: {
        Row: {
          bots_seen: number
          candles_processed: number
          id: string
          last_error: string | null
          last_heartbeat_at: string | null
          last_success_at: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bots_seen?: number
          candles_processed?: number
          id?: string
          last_error?: string | null
          last_heartbeat_at?: string | null
          last_success_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          bots_seen?: number
          candles_processed?: number
          id?: string
          last_error?: string | null
          last_heartbeat_at?: string | null
          last_success_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      pattern_matches: {
        Row: {
          created_at: string
          current_market_id: string
          current_open_time: string
          forward_horizon: string | null
          forward_outcome: string | null
          forward_return_pct: number | null
          historical_open_time: string
          id: string
          match_features: NonNullable<Json>
          pattern_type: string
          similarity_score: number
          timeframe: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          current_market_id: string
          current_open_time: string
          forward_horizon?: string | null
          forward_outcome?: string | null
          forward_return_pct?: number | null
          historical_open_time: string
          id?: string
          match_features?: NonNullable<Json>
          pattern_type?: string
          similarity_score: number
          timeframe: string
        }
        Update: {
          created_at?: string
          current_market_id?: string
          current_open_time?: string
          forward_horizon?: string | null
          forward_outcome?: string | null
          forward_return_pct?: number | null
          historical_open_time?: string
          id?: string
          match_features?: NonNullable<Json>
          pattern_type?: string
          similarity_score?: number
          timeframe?: string
        }
        Relationships: [
          {
            foreignKeyName: "pattern_matches_current_market_id_fkey"
            columns: ["current_market_id"]
            isOneToOne: false
            referencedRelation: "exchange_markets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pattern_matches_current_market_id_fkey"
            columns: ["current_market_id"]
            isOneToOne: false
            referencedRelation: "v_nexus_exchange_ticker_feed"
            referencedColumns: ["market_id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string | null
          display_name: string | null
          email: string | null
          id: string
          updated_at: string | null
          wallet_address: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          display_name?: string | null
          email?: string | null
          id: string
          updated_at?: string | null
          wallet_address?: string | null
        }
        Update: {
          created_at?: string | null
          display_name?: string | null
          email?: string | null
          id?: string
          updated_at?: string | null
          wallet_address?: string | null
        }
        Relationships: []
      }
      risk_events: {
        Row: {
          account_id: string | null
          created_at: string
          details: NonNullable<Json>
          event_type: string
          id: string
          message: string
          severity: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          event_type: string
          id?: string
          message: string
          severity?: string
          user_id: string
        }
        Update: {
          account_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          event_type?: string
          id?: string
          message?: string
          severity?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "risk_events_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "paper_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      strategies: {
        Row: {
          config: NonNullable<Json>
          created_at: string
          description: string | null
          id: string
          is_enabled: boolean
          name: string
          strategy_type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          config?: NonNullable<Json>
          created_at?: string
          description?: string | null
          id?: string
          is_enabled?: boolean
          name: string
          strategy_type?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          config?: NonNullable<Json>
          created_at?: string
          description?: string | null
          id?: string
          is_enabled?: boolean
          name?: string
          strategy_type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      strategy_versions: {
        Row: {
          code_hash: string | null
          config: NonNullable<Json>
          created_at: string
          id: string
          metrics: NonNullable<Json>
          strategy_id: string
          user_id: string
          validation_status: string
          version_number: number
        }
        ComputedFields: never
        Insert: {
          code_hash?: string | null
          config?: NonNullable<Json>
          created_at?: string
          id?: string
          metrics?: NonNullable<Json>
          strategy_id: string
          user_id: string
          validation_status?: string
          version_number: number
        }
        Update: {
          code_hash?: string | null
          config?: NonNullable<Json>
          created_at?: string
          id?: string
          metrics?: NonNullable<Json>
          strategy_id?: string
          user_id?: string
          validation_status?: string
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "strategy_versions_strategy_id_fkey"
            columns: ["strategy_id"]
            isOneToOne: false
            referencedRelation: "strategies"
            referencedColumns: ["id"]
          },
        ]
      }
      user_airdrop_campaigns: {
        Row: {
          campaign_id: string
          completed_at: string | null
          created_at: string
          eligibility_evidence: NonNullable<Json>
          eligibility_score: number | null
          estimated_net_value_usd: number | null
          id: string
          last_checked_at: string | null
          participation_status: string
          selected_wallet_id: string | null
          started_at: string | null
          updated_at: string
          user_id: string
          user_notes: string | null
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          completed_at?: string | null
          created_at?: string
          eligibility_evidence?: NonNullable<Json>
          eligibility_score?: number | null
          estimated_net_value_usd?: number | null
          id?: string
          last_checked_at?: string | null
          participation_status?: string
          selected_wallet_id?: string | null
          started_at?: string | null
          updated_at?: string
          user_id: string
          user_notes?: string | null
        }
        Update: {
          campaign_id?: string
          completed_at?: string | null
          created_at?: string
          eligibility_evidence?: NonNullable<Json>
          eligibility_score?: number | null
          estimated_net_value_usd?: number | null
          id?: string
          last_checked_at?: string | null
          participation_status?: string
          selected_wallet_id?: string | null
          started_at?: string | null
          updated_at?: string
          user_id?: string
          user_notes?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "user_airdrop_campaigns_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "airdrop_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_airdrop_campaigns_selected_wallet_id_fkey"
            columns: ["selected_wallet_id"]
            isOneToOne: false
            referencedRelation: "user_wallets"
            referencedColumns: ["id"]
          },
        ]
      }
      user_airdrop_task_progress: {
        Row: {
          automation_mode: string
          completed_at: string | null
          created_at: string
          evidence: NonNullable<Json>
          id: string
          last_checked_at: string | null
          last_error: string | null
          progress_status: string
          started_at: string | null
          task_id: string
          updated_at: string
          user_id: string
          verification_result: NonNullable<Json>
          wallet_id: string | null
        }
        ComputedFields: never
        Insert: {
          automation_mode?: string
          completed_at?: string | null
          created_at?: string
          evidence?: NonNullable<Json>
          id?: string
          last_checked_at?: string | null
          last_error?: string | null
          progress_status?: string
          started_at?: string | null
          task_id: string
          updated_at?: string
          user_id: string
          verification_result?: NonNullable<Json>
          wallet_id?: string | null
        }
        Update: {
          automation_mode?: string
          completed_at?: string | null
          created_at?: string
          evidence?: NonNullable<Json>
          id?: string
          last_checked_at?: string | null
          last_error?: string | null
          progress_status?: string
          started_at?: string | null
          task_id?: string
          updated_at?: string
          user_id?: string
          verification_result?: NonNullable<Json>
          wallet_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "user_airdrop_task_progress_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "airdrop_tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_airdrop_task_progress_wallet_id_fkey"
            columns: ["wallet_id"]
            isOneToOne: false
            referencedRelation: "user_wallets"
            referencedColumns: ["id"]
          },
        ]
      }
      user_platform_accounts: {
        Row: {
          connected_at: string | null
          connection_status: string
          created_at: string
          external_user_id: string | null
          handle: string | null
          id: string
          last_checked_at: string | null
          oauth_scope_summary: string | null
          platform_code: string
          token_secret_ref: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          connected_at?: string | null
          connection_status?: string
          created_at?: string
          external_user_id?: string | null
          handle?: string | null
          id?: string
          last_checked_at?: string | null
          oauth_scope_summary?: string | null
          platform_code: string
          token_secret_ref?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          connected_at?: string | null
          connection_status?: string
          created_at?: string
          external_user_id?: string | null
          handle?: string | null
          id?: string
          last_checked_at?: string | null
          oauth_scope_summary?: string | null
          platform_code?: string
          token_secret_ref?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_wallets: {
        Row: {
          address: string
          chain_family: string
          chain_id: string | null
          created_at: string
          id: string
          is_watch_only: boolean
          updated_at: string
          user_id: string
          verification_method: string
          verified_at: string | null
          wallet_label: string | null
        }
        ComputedFields: never
        Insert: {
          address: string
          chain_family: string
          chain_id?: string | null
          created_at?: string
          id?: string
          is_watch_only?: boolean
          updated_at?: string
          user_id: string
          verification_method?: string
          verified_at?: string | null
          wallet_label?: string | null
        }
        Update: {
          address?: string
          chain_family?: string
          chain_id?: string | null
          created_at?: string
          id?: string
          is_watch_only?: boolean
          updated_at?: string
          user_id?: string
          verification_method?: string
          verified_at?: string | null
          wallet_label?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      v_nexus_cross_exchange_price_summary: {
        Row: {
          average_approx_usd_price: number | null
          canonical_base_symbol: string | null
          delayed_market_count: number | null
          exchange_count: number | null
          fresh_market_count: number | null
          highest_approx_usd_price: number | null
          highest_price_exchange: string | null
          indicative_cross_exchange_spread_pct: number | null
          lowest_approx_usd_price: number | null
          lowest_price_exchange: string | null
          market_count: number | null
          newest_snapshot_at: string | null
          oldest_snapshot_at: string | null
          quote_comparison_group: string | null
          quote_symbols_included: string[] | null
          stale_market_count: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_nexus_exchange_market_coverage: {
        Row: {
          active_markets: number | null
          exchange_code: string | null
          exchange_name: string | null
          fresh_ticker_markets: number | null
          is_enabled: boolean | null
          latest_1m_candle_ingested_at: string | null
          latest_ticker_ingested_at: string | null
          markets_with_tickers: number | null
          stored_1m_candle_rows: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_nexus_exchange_ticker_feed: {
        Row: {
          approximate_usd_method: string | null
          approximate_usd_price: number | null
          ask_price: number | null
          base_volume_24h: number | null
          bid_ask_spread: number | null
          bid_price: number | null
          canonical_base_symbol: string | null
          change_percent_24h: number | null
          data_age_seconds: number | null
          event_time: string | null
          exchange_code: string | null
          exchange_name: string | null
          freshness_status: string | null
          high_24h: number | null
          ingested_at: string | null
          last_price: number | null
          low_24h: number | null
          market_id: string | null
          market_symbol: string | null
          market_type: string | null
          quote_comparison_group: string | null
          quote_symbol: string | null
          quote_volume_24h: number | null
          raw_base_symbol: string | null
          spread_pct: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_nexus_orderflow_1m: {
        Row: {
          base_symbol: string | null
          bucket_start: string | null
          capture_modes: string[] | null
          capture_quality: string | null
          exchange_code: string | null
          exchange_name: string | null
          high_price: number | null
          last_trade_time: string | null
          latest_ingested_at: string | null
          low_price: number | null
          market_id: string | null
          market_symbol: string | null
          net_delta_quote: number | null
          quote_symbol: string | null
          rolling_7d_cvd_quote: number | null
          taker_buy_base_volume: number | null
          taker_buy_count: number | null
          taker_buy_quote_volume: number | null
          taker_sell_base_volume: number | null
          taker_sell_count: number | null
          taker_sell_quote_volume: number | null
          total_base_volume: number | null
          total_quote_volume: number | null
          trade_count: number | null
          trade_imbalance_pct: number | null
          unknown_side_count: number | null
          vwap: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "market_trade_events_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "exchange_markets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "market_trade_events_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "v_nexus_exchange_ticker_feed"
            referencedColumns: ["market_id"]
          },
        ]
      }
      v_nexus_orderflow_1s_ws: {
        Row: {
          agg_trade_count: number | null
          base_symbol: string | null
          bucket_start: string | null
          capture_mode: string | null
          close_price: number | null
          exchange_code: string | null
          exchange_name: string | null
          first_agg_trade_id: string | null
          first_trade_time: string | null
          high_price: number | null
          ingested_at: string | null
          last_agg_trade_id: string | null
          last_trade_time: string | null
          low_price: number | null
          market_id: string | null
          market_symbol: string | null
          net_delta_quote: number | null
          open_price: number | null
          quote_symbol: string | null
          rolling_24h_cvd_quote: number | null
          taker_buy_base_volume: number | null
          taker_buy_count: number | null
          taker_buy_quote_volume: number | null
          taker_sell_base_volume: number | null
          taker_sell_count: number | null
          taker_sell_quote_volume: number | null
          total_base_volume: number | null
          total_quote_volume: number | null
          trade_imbalance_pct: number | null
          vwap: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "market_trade_buckets_1s_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "exchange_markets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "market_trade_buckets_1s_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "v_nexus_exchange_ticker_feed"
            referencedColumns: ["market_id"]
          },
        ]
      }
    }
    Functions: {
      create_nexus_paper_account: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      initialize_nexus_ecosystem: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      nexus_archive_integration_job: {
        Args: { p_message_id: number }
        Returns: boolean
      }
      nexus_assign_worker_task: {
        Args: {
          p_input_data?: Json
          p_parent_task_id: string
          p_task_description: string
          p_task_title: string
          p_worker_id: string
        }
        Returns: Json
      }
      nexus_claim_due_game_agent_tasks: {
        Args: { p_limit?: number }
        Returns: {
          action: string
          approved_at: string | null
          attempts: number
          created_at: string
          enabled: boolean
          game_slug: string
          id: string
          idempotency_key: string
          last_error: string
          last_result: NonNullable<Json>
          lease_expires_at: string | null
          lease_token: string | null
          max_attempts: number
          next_run_at: string
          scheduled_at: string
          status: string
          task_config: NonNullable<Json>
          updated_at: string
          user_approved: boolean
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "nexus_game_agent_tasks"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      nexus_claim_integration_jobs: {
        Args: { p_batch_size?: number }
        Returns: {
          message: Json
          msg_id: number
          read_ct: number
        }[]
      }
      nexus_claim_worker_tasks: {
        Args: {
          p_batch_size?: number
          p_lease_seconds?: number
          p_runner_id?: string
        }
        Returns: {
          assigned_by_agent_id: string | null
          attempt_count: number
          completed_at: string | null
          created_at: string
          error_message: string | null
          heartbeat_at: string | null
          id: string
          input_data: NonNullable<Json>
          last_error_at: string | null
          lease_expires_at: string | null
          lease_owner: string | null
          max_attempts: number
          next_retry_at: string | null
          parent_task_id: string | null
          priority: number
          result_data: NonNullable<Json>
          review_notes: string | null
          review_status: string | null
          reviewed_at: string | null
          reviewed_by_agent_id: string | null
          started_at: string | null
          status: string
          task_description: string | null
          task_title: string
          task_type: string
          user_id: string
          worker_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "nexus_ai_tasks"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      nexus_finish_game_agent_task: {
        Args: {
          p_error?: string
          p_lease_token: string
          p_next_run_at?: string
          p_result?: Json
          p_retry_delay_seconds?: number
          p_success: boolean
          p_task_id: string
        }
        Returns: boolean
      }
      nexus_process_paper_candle: {
        Args: {
          p_atr: number
          p_candle_id: number
          p_setting_id: string
          p_signal: string
          p_snapshot?: Json
        }
        Returns: Json
      }
      nexus_record_game_agent_event: {
        Args: {
          p_details?: Json
          p_event_type: string
          p_game_slug: string
          p_progress_percent?: number
          p_summary?: string
          p_task_id: string
          p_user_id: string
        }
        Returns: number
      }
      nexus_recover_expired_worker_tasks: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      nexus_release_game_agent_task: {
        Args: {
          p_lease_token: string
          p_next_run_at?: string
          p_reason?: string
          p_task_id: string
        }
        Returns: boolean
      }
      nexus_review_worker_task: {
        Args: { p_decision: string; p_notes?: string; p_task_id: string }
        Returns: Json
      }
      nexus_search_agent_memory: {
        Args: { match_count?: number; query_embedding: string }
        Returns: {
          content: Json
          memory_id: string
          memory_type: string
          similarity: number
          updated_at: string
        }[]
      }
      set_nexus_paper_bot: {
        Args: {
          p_account_id: string
          p_enabled: boolean
          p_market_symbol?: string
        }
        Returns: Json
      }
      verify_nexus_paper_runner_secret: {
        Args: { p_secret: string }
        Returns: boolean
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
