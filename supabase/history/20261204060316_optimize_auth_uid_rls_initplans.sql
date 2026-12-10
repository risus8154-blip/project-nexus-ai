-- Performance-only RLS update: preserve ownership predicates while caching auth.uid() per statement.
-- No table, role, grant, policy command, or ownership condition is changed.
ALTER POLICY "Users manage own alerts" ON "public"."airdrop_alerts" USING ((( SELECT auth.uid() AS uid) = user_id)) WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));
ALTER POLICY "Users read own execution logs" ON "public"."airdrop_task_execution_logs" USING ((( SELECT auth.uid() AS uid) = user_id));
ALTER POLICY "Users read own transaction approvals" ON "public"."airdrop_transaction_approvals" USING ((( SELECT auth.uid() AS uid) = user_id)) WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));
ALTER POLICY "agent_requests_insert_own" ON "public"."nexus_agent_creation_requests" WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));
ALTER POLICY "agent_requests_read_own" ON "public"."nexus_agent_creation_requests" USING ((( SELECT auth.uid() AS uid) = user_id));
ALTER POLICY "Users manage own memory" ON "public"."nexus_agent_memory" USING ((( SELECT auth.uid() AS uid) = user_id)) WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));
ALTER POLICY "Users manage own worker mappings" ON "public"."nexus_agent_worker_map" USING ((( SELECT auth.uid() AS uid) = user_id)) WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));
ALTER POLICY "Users manage own agents" ON "public"."nexus_agents" USING ((( SELECT auth.uid() AS uid) = user_id)) WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));
ALTER POLICY "Users manage own AI tasks" ON "public"."nexus_ai_tasks" USING ((( SELECT auth.uid() AS uid) = user_id)) WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));
ALTER POLICY "Users create own AI worker logs" ON "public"."nexus_ai_worker_logs" WITH CHECK (((( SELECT auth.uid() AS uid) = user_id) AND (EXISTS ( SELECT 1
   FROM nexus_ai_tasks t
  WHERE ((t.id = nexus_ai_worker_logs.task_id) AND (t.user_id = ( SELECT auth.uid() AS uid)))))));
ALTER POLICY "Users read own AI worker logs" ON "public"."nexus_ai_worker_logs" USING (((( SELECT auth.uid() AS uid) = user_id) AND (EXISTS ( SELECT 1
   FROM nexus_ai_tasks t
  WHERE ((t.id = nexus_ai_worker_logs.task_id) AND (t.user_id = ( SELECT auth.uid() AS uid)))))));
ALTER POLICY "user_alerts_read_own" ON "public"."nexus_airdrop_alerts" USING ((( SELECT auth.uid() AS uid) = user_id));
ALTER POLICY "Users manage own approvals" ON "public"."nexus_approvals" USING ((( SELECT auth.uid() AS uid) = user_id)) WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));
ALTER POLICY "Users manage own core" ON "public"."nexus_core" USING ((( SELECT auth.uid() AS uid) = user_id)) WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));
ALTER POLICY "Users manage own departments" ON "public"."nexus_departments" USING ((( SELECT auth.uid() AS uid) = user_id)) WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));
ALTER POLICY "audit_read_own" ON "public"."nexus_security_audit_logs" USING ((( SELECT auth.uid() AS uid) = user_id));
ALTER POLICY "Users insert own logs" ON "public"."nexus_task_logs" WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));
ALTER POLICY "Users read own logs" ON "public"."nexus_task_logs" USING ((( SELECT auth.uid() AS uid) = user_id));
ALTER POLICY "Users manage own tasks" ON "public"."nexus_tasks" USING ((( SELECT auth.uid() AS uid) = user_id)) WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));
ALTER POLICY "transaction_insert_own" ON "public"."nexus_transaction_approvals" WITH CHECK (((( SELECT auth.uid() AS uid) = user_id) AND (EXISTS ( SELECT 1
   FROM nexus_wallet_connections w
  WHERE ((w.id = nexus_transaction_approvals.wallet_id) AND (w.user_id = ( SELECT auth.uid() AS uid)))))));
ALTER POLICY "transaction_read_own" ON "public"."nexus_transaction_approvals" USING ((( SELECT auth.uid() AS uid) = user_id));
ALTER POLICY "user_campaigns_insert_own" ON "public"."nexus_user_campaigns" WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));
ALTER POLICY "user_campaigns_read_own" ON "public"."nexus_user_campaigns" USING ((( SELECT auth.uid() AS uid) = user_id));
ALTER POLICY "user_task_progress_insert_own" ON "public"."nexus_user_task_progress" WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));
ALTER POLICY "user_task_progress_read_own" ON "public"."nexus_user_task_progress" USING ((( SELECT auth.uid() AS uid) = user_id));
ALTER POLICY "wallet_delete_own" ON "public"."nexus_wallet_connections" USING ((( SELECT auth.uid() AS uid) = user_id));
ALTER POLICY "wallet_insert_own" ON "public"."nexus_wallet_connections" WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));
ALTER POLICY "wallet_select_own" ON "public"."nexus_wallet_connections" USING ((( SELECT auth.uid() AS uid) = user_id));
ALTER POLICY "wallet_update_own" ON "public"."nexus_wallet_connections" USING ((( SELECT auth.uid() AS uid) = user_id)) WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));
ALTER POLICY "Users can insert own profile" ON "public"."profiles" WITH CHECK ((( SELECT auth.uid() AS uid) = id));
ALTER POLICY "Users can update own profile" ON "public"."profiles" USING ((( SELECT auth.uid() AS uid) = id)) WITH CHECK ((( SELECT auth.uid() AS uid) = id));
ALTER POLICY "Users can view own profile" ON "public"."profiles" USING ((( SELECT auth.uid() AS uid) = id));
ALTER POLICY "Users manage own airdrop campaigns" ON "public"."user_airdrop_campaigns" USING ((( SELECT auth.uid() AS uid) = user_id)) WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));
ALTER POLICY "Users manage own task progress" ON "public"."user_airdrop_task_progress" USING ((( SELECT auth.uid() AS uid) = user_id)) WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));
ALTER POLICY "Users manage own platform accounts" ON "public"."user_platform_accounts" USING ((( SELECT auth.uid() AS uid) = user_id)) WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));
ALTER POLICY "Users manage own wallets" ON "public"."user_wallets" USING ((( SELECT auth.uid() AS uid) = user_id)) WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));
