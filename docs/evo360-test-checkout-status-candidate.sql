-- Staging only. Read-only payment/status projection, scoped to auth.uid().
-- Never expose checkout IDs, amounts, consent IDs, other students or provider metadata.
begin;
create function public.academy_evo360_my_test_checkout_status(p_product uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 actor uuid := auth.uid();
 b academy_private.evo360_test_checkout_bindings%rowtype;
 proof academy_private.evo360_test_purchase_proofs%rowtype;
 expected_count int;
 total int;
 training int;
 review_count int;
 t timestamptz:=transaction_timestamp();
begin
 if actor is null or not exists(select 1 from public.academy_profiles where id=actor and account_status='active') then
   return jsonb_build_object('payment','unavailable','access','none');
 end if;
 expected_count:=case p_product
  when 'ec360000-a710-4e60-8600-0e0c00000001'::uuid then 1
  when 'ec360000-a710-4e60-8600-0e0c00000002'::uuid then 5
  when 'ec360000-a710-4e60-8600-0e0c00000003'::uuid then 11
  else null end;
 if expected_count is null or not exists(select 1 from public.academy_products where id=p_product) then
   return jsonb_build_object('payment','unavailable','access','none');
 end if;
 select * into b from academy_private.evo360_test_checkout_bindings where user_id=actor and product_id=p_product;
 if not found then
   return jsonb_build_object('payment',case when exists(select 1 from public.academy_student_access
     where user_id=actor and product_id=p_product) then 'existing_access' else 'not_started' end,'access','none');
 end if;
 select * into proof from academy_private.evo360_test_purchase_proofs where order_id=b.order_id;
 if not found then
   return jsonb_build_object('payment',case when exists(select 1 from public.academy_orders
     where id=b.order_id and user_id=actor and product_id=p_product and status='pending') then 'pending' else 'unavailable' end,'access','none');
 end if;
 if exists(select 1 from academy_private.evo360_test_full_refund_proofs where order_id=b.order_id) then
   return jsonb_build_object('payment','revoked','access','none');
 end if;
 if (proof.checkout_id,proof.amount_minor,proof.currency,proof.course_count)
   is distinct from (b.checkout_id,b.amount_minor,b.currency,expected_count)
   or not exists(select 1 from public.academy_orders where id=b.order_id and user_id=actor
     and product_id=p_product and workspace_id=b.workspace_id and status='paid' and approved_at<=t) then
   return jsonb_build_object('payment','unavailable','access','none');
 end if;
 select count(*),count(*) filter(where mode='training'),count(*) filter(where mode='review')
 into total,training,review_count from (
   select academy_private.evo360_access_level(actor,e.course_id,t) as mode
   from academy_private.evo360_paid_course_entitlements e
   join public.academy_student_access a on a.id=e.access_id and a.user_id=actor and a.product_id=p_product
   where e.access_id=proof.access_id and e.verified_order_id=b.order_id and e.revoked_at is null
 ) entitlements;
 return jsonb_build_object('payment','confirmed','access',case
   when total<>expected_count or training+review_count<>expected_count then 'none'
   when training=expected_count then 'training'
   when review_count=expected_count then 'review'
   else 'mixed' end);
end $$;
revoke all on function public.academy_evo360_my_test_checkout_status(uuid) from public,anon,authenticated,service_role;
grant execute on function public.academy_evo360_my_test_checkout_status(uuid) to authenticated;
commit;
