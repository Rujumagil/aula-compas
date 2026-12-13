-- Test-only, after evo360-payment-proof-candidate.sql. Caller is the
-- verified reconciliation adapter, not a browser or workspace manager.
-- The three binding IDs come from its private server checkout record.
begin;
create function academy_private.evo360_apply_test_purchase(
  p_order uuid, p_bound_user uuid, p_bound_product uuid, p_bound_workspace uuid,
  p_checkout text, p_payment_intent text, p_amount_minor bigint, p_currency text,
  p_livemode boolean, p_settled_at timestamptz, p_consent_ref text, p_consent_at timestamptz
) returns integer language plpgsql security definer set search_path = '' as $$
declare
  ord public.academy_orders%rowtype;
  existing_access uuid;
  at_time timestamptz := transaction_timestamp();
begin
  if p_livemode is distinct from false
    or p_order is null or p_bound_user is null or p_bound_product is null or p_bound_workspace is null
  then raise exception 'Missing verified test checkout binding' using errcode = '22023'; end if;

  select * into ord from public.academy_orders where id=p_order for update;
  if not found or (ord.user_id,ord.product_id,ord.workspace_id)
    is distinct from (p_bound_user,p_bound_product,p_bound_workspace)
  then raise exception 'Order differs from verified checkout binding' using errcode = '22023'; end if;

  select a.id into existing_access from public.academy_student_access a
    where a.user_id=p_bound_user and a.product_id=p_bound_product for update;
  if existing_access is null then
    insert into public.academy_student_access(
      id,user_id,product_id,status,source,reference,granted_at,expires_at,updated_at
    ) values (
      gen_random_uuid(),p_bound_user,p_bound_product,'active','stripe',p_checkout,at_time,
      at_time+interval '2160 hours',at_time
    ) on conflict (user_id,product_id) do nothing returning id into existing_access;
    if existing_access is null then
      select a.id into strict existing_access from public.academy_student_access a
      where a.user_id=p_bound_user and a.product_id=p_bound_product for update;
    end if;
  end if;
  -- Same transaction: rejecting any payment, product, membership or evidence
  -- condition rolls back a new grant as well as any attempted snapshot.
  return academy_private.evo360_record_test_purchase(
    p_order,existing_access,p_checkout,p_payment_intent,p_amount_minor,p_currency,
    p_livemode,p_settled_at,p_consent_ref,p_consent_at
  );
end;
$$;
revoke all on function academy_private.evo360_apply_test_purchase(uuid,uuid,uuid,uuid,text,text,bigint,text,boolean,timestamptz,text,timestamptz)
from public,anon,authenticated,service_role;
grant execute on function academy_private.evo360_apply_test_purchase(uuid,uuid,uuid,uuid,text,text,bigint,text,boolean,timestamptz,text,timestamptz)
to service_role;

create function public.academy_evo360_apply_test_purchase(
  p_order uuid,p_bound_user uuid,p_bound_product uuid,p_bound_workspace uuid,
  p_checkout text,p_payment_intent text,p_amount_minor bigint,p_currency text,
  p_livemode boolean,p_settled_at timestamptz,p_consent_ref text,p_consent_at timestamptz
) returns integer language sql security invoker set search_path = '' as $$
  select academy_private.evo360_apply_test_purchase(
    p_order,p_bound_user,p_bound_product,p_bound_workspace,p_checkout,p_payment_intent,p_amount_minor,p_currency,
    p_livemode,p_settled_at,p_consent_ref,p_consent_at
  );
$$;
revoke all on function public.academy_evo360_apply_test_purchase(uuid,uuid,uuid,uuid,text,text,bigint,text,boolean,timestamptz,text,timestamptz)
from public,anon,authenticated;
grant execute on function public.academy_evo360_apply_test_purchase(uuid,uuid,uuid,uuid,text,text,bigint,text,boolean,timestamptz,text,timestamptz)
to service_role;
commit;
