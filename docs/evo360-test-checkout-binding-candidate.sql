-- ISOLATED TEST ONLY. Apply after payment-proof and payment-grant candidates.
-- Caller supplies an authenticated consent decision, never an amount, student,
-- order, workspace or Stripe ID. TEST checkout creation is a separate server adapter.
begin;

create table academy_private.evo360_test_checkout_bindings (
  order_id uuid primary key references public.academy_orders(id),
  user_id uuid not null references public.academy_profiles(id),
  product_id uuid not null references public.academy_products(id),
  workspace_id uuid not null,
  offer text not null check (offer in ('cash','one_time')),
  currency text not null check (currency='MXN'),
  amount_minor bigint not null check (amount_minor > 0),
  terms_version text not null check (terms_version='evo360-sandbox-2026-12-13'),
  consent_ref uuid not null unique,
  consent_at timestamptz not null,
  checkout_id text unique check (checkout_id ~ '^cs_test_[A-Za-z0-9]{8,200}$'),
  unique (user_id,product_id)
);
alter table academy_private.evo360_test_checkout_bindings enable row level security;
revoke all on academy_private.evo360_test_checkout_bindings from public,anon,authenticated,service_role;

create function academy_private.evo360_test_checkout_json(
  b academy_private.evo360_test_checkout_bindings
) returns jsonb language sql stable security invoker set search_path='' as $$
  select jsonb_build_object('orderId',b.order_id,'userId',b.user_id,'productId',b.product_id,
    'workspaceId',b.workspace_id,'currency',b.currency,'amountMinor',b.amount_minor,
    'consentRef',b.consent_ref,'consentAt',b.consent_at,'termsVersion',b.terms_version,
    'checkoutId',b.checkout_id,'livemode',false)
$$;
revoke all on function academy_private.evo360_test_checkout_json(academy_private.evo360_test_checkout_bindings)
  from public,anon,authenticated,service_role;

create function public.academy_evo360_start_test_checkout(
  p_product uuid,p_offer text,p_terms_version text,p_accept boolean
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  product public.academy_products%rowtype;
  b academy_private.evo360_test_checkout_bindings%rowtype;
  minor bigint;
  expected uuid[];
  extras integer;
begin
  if actor is null or p_accept is distinct from true
    or p_terms_version is distinct from 'evo360-sandbox-2026-12-13'
  then raise exception 'Authenticated sandbox consent is required' using errcode='22023'; end if;
  -- Lock the purchaser profile, serializing retries for this actor before any order write.
  perform 1 from public.academy_profiles where id=actor and account_status='active' for update;
  if not found then raise exception 'Active student is required' using errcode='22023'; end if;
  select * into product from public.academy_products where id=p_product and status='active' for share;
  if not found then raise exception 'Sandbox package unavailable' using errcode='22023'; end if;
  case
    when (p_product,product.slug,p_offer)=('ec360000-a710-4e60-8600-0e0c00000001'::uuid,'evo360-organiza','one_time')
      then minor:=299000; extras:=0;
    when (p_product,product.slug,p_offer)=('ec360000-a710-4e60-8600-0e0c00000002'::uuid,'evo360-implementa','cash')
      then minor:=599000; extras:=4;
    when (p_product,product.slug,p_offer)=('ec360000-a710-4e60-8600-0e0c00000003'::uuid,'evo360-dirige','one_time')
      then minor:=1249000; extras:=10;
    else raise exception 'Sandbox package offer unavailable' using errcode='22023';
  end case;
  expected:=array['f6ea2179-09e6-4736-b6a1-0e90a5191cc4'::uuid] || array(
    select ('2c360000-a710-4e60-8600-0e0c0a0000'||lpad(n::text,2,'0'))::uuid from generate_series(1,extras) n
  );
  if product.workspace_id is null or (select count(*) from public.academy_courses
      where id=any(expected) and workspace_id=product.workspace_id and status='published')<>cardinality(expected)
    or (select count(*) from public.academy_product_contents
      where product_id=p_product and content_type='course')<>cardinality(expected)
    or (select count(distinct course_id) from public.academy_product_contents
      where product_id=p_product and content_type='course' and course_id=any(expected))<>cardinality(expected)
  then raise exception 'Sandbox package scope is invalid' using errcode='22023'; end if;
  if exists(select 1 from public.academy_student_access where user_id=actor and product_id=p_product)
  then raise exception 'Student already has an access record for this package' using errcode='22023'; end if;

  select * into b from academy_private.evo360_test_checkout_bindings where user_id=actor and product_id=p_product;
  if found then
    if (b.workspace_id,b.offer,b.currency,b.amount_minor,b.terms_version)
      is distinct from (product.workspace_id,p_offer,'MXN'::text,minor,p_terms_version)
      or not exists(select 1 from public.academy_orders where id=b.order_id and status='pending'
        and (user_id,product_id,workspace_id,currency,amount,provider,provider_order_id)
        is not distinct from (b.user_id,b.product_id,b.workspace_id,b.currency,b.amount_minor::numeric/100,
            'stripe'::text,b.checkout_id))
    then raise exception 'Sandbox checkout intent is no longer active' using errcode='22023'; end if;
    return academy_private.evo360_test_checkout_json(b);
  end if;

  b.order_id:=gen_random_uuid(); b.user_id:=actor; b.product_id:=p_product;
  b.workspace_id:=product.workspace_id; b.offer:=p_offer; b.currency:='MXN'; b.amount_minor:=minor;
  b.terms_version:=p_terms_version; b.consent_ref:=gen_random_uuid(); b.consent_at:=clock_timestamp();
  insert into public.academy_orders(id,user_id,product_id,workspace_id,provider,status,currency,amount)
    values(b.order_id,actor,p_product,product.workspace_id,'stripe','pending','MXN',minor::numeric/100);
  insert into academy_private.evo360_test_checkout_bindings select (b).*;
  return academy_private.evo360_test_checkout_json(b);
end;
$$;

create function public.academy_evo360_bind_test_checkout(p_order uuid,p_checkout text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare b academy_private.evo360_test_checkout_bindings%rowtype;
begin
  if p_checkout is null or p_checkout !~ '^cs_test_[A-Za-z0-9]{8,200}$'
  then raise exception 'Invalid test checkout' using errcode='22023'; end if;
  -- Always lock binding before order (matches reconciliation).
  select * into b from academy_private.evo360_test_checkout_bindings where order_id=p_order for update;
  if not found or (b.checkout_id is not null and b.checkout_id<>p_checkout)
  then raise exception 'Unknown or conflicting test checkout intent' using errcode='22023'; end if;
  perform 1 from public.academy_orders where id=p_order and status='pending' and approved_at is null
    and (user_id,product_id,workspace_id,currency,amount,provider,provider_order_id)
        is not distinct from (b.user_id,b.product_id,b.workspace_id,b.currency,b.amount_minor::numeric/100,'stripe'::text,b.checkout_id)
    for update;
  if not found then raise exception 'Sandbox checkout order mismatch' using errcode='22023'; end if;
  if b.checkout_id is null then
    update academy_private.evo360_test_checkout_bindings set checkout_id=p_checkout where order_id=p_order returning * into b;
    update public.academy_orders set provider_order_id=p_checkout where id=p_order;
  end if;
  return academy_private.evo360_test_checkout_json(b);
end;
$$;

create function public.academy_evo360_get_test_checkout_binding(p_checkout text)
returns jsonb language sql stable security definer set search_path='' as $$
  select academy_private.evo360_test_checkout_json(b) ||
    jsonb_build_object('settledAt',p.settled_at,'paymentIntentId',p.payment_intent_id)
  from academy_private.evo360_test_checkout_bindings b
  left join academy_private.evo360_test_purchase_proofs p on p.order_id=b.order_id
  where b.checkout_id=p_checkout;
$$;

create function public.academy_evo360_get_test_checkout_by_payment_intent(p_payment_intent text)
returns jsonb language sql stable security definer set search_path='' as $$
  select academy_private.evo360_test_checkout_json(b) ||
    jsonb_build_object('settledAt',p.settled_at,'paymentIntentId',p.payment_intent_id)
  from academy_private.evo360_test_checkout_bindings b
  join academy_private.evo360_test_purchase_proofs p on p.order_id=b.order_id
  where p.payment_intent_id=p_payment_intent;
$$;

create function public.academy_evo360_reconcile_test_checkout(
  p_checkout text,p_payment_intent text,p_amount_minor bigint,p_currency text,p_livemode boolean,p_settled_at timestamptz
) returns integer language plpgsql security definer set search_path='' as $$
declare
  b academy_private.evo360_test_checkout_bindings%rowtype;
  ord public.academy_orders%rowtype;
  instant timestamptz:=transaction_timestamp();
  settled timestamptz;
  proof academy_private.evo360_test_purchase_proofs%rowtype;
begin
  if p_livemode is distinct from false or p_payment_intent is null
    or p_payment_intent !~ '^pi_[A-Za-z0-9]{8,200}$'
    or p_settled_at is null or not isfinite(p_settled_at) or p_settled_at>instant
  then raise exception 'Invalid sandbox payment evidence' using errcode='22023'; end if;
  select * into b from academy_private.evo360_test_checkout_bindings where checkout_id=p_checkout for update;
  if not found or b.amount_minor is distinct from p_amount_minor or b.currency is distinct from p_currency
    or p_settled_at<date_trunc('second',b.consent_at)
  then raise exception 'Sandbox payment does not match checkout binding' using errcode='22023'; end if;
  -- Stripe timestamps have second precision; do not record payment before exact consent in the same second.
  settled:=greatest(p_settled_at,b.consent_at);
  select * into ord from public.academy_orders where id=b.order_id for update;
  if not found or (ord.user_id,ord.product_id,ord.workspace_id,ord.currency,ord.amount,ord.provider,ord.provider_order_id)
      is distinct from (b.user_id,b.product_id,b.workspace_id,b.currency,b.amount_minor::numeric/100,'stripe'::text,p_checkout)
  then raise exception 'Sandbox order no longer matches its binding' using errcode='22023'; end if;
  select * into proof from academy_private.evo360_test_purchase_proofs where order_id=b.order_id;
  if found then
    if (proof.checkout_id,proof.payment_intent_id,proof.amount_minor,proof.currency,
        proof.consent_ref,proof.consent_at)
      is distinct from (p_checkout,p_payment_intent,p_amount_minor,p_currency,b.consent_ref::text,b.consent_at)
    then raise exception 'Conflicting sandbox reconciliation replay' using errcode='22023'; end if;
    -- Keep the first settlement time for this exact payment; different
    -- webhook types can deliver the same settled PaymentIntent at different times.
    -- Never reapply a successfully reconciled purchase, including after a refund.
    return proof.course_count;
  end if;
  if ord.status is distinct from 'pending' or ord.approved_at is not null
  then raise exception 'Sandbox order is not pending' using errcode='22023'; end if;
  update public.academy_orders set status='paid',approved_at=instant where id=b.order_id;
  return academy_private.evo360_apply_test_purchase(
    b.order_id,b.user_id,b.product_id,b.workspace_id,p_checkout,p_payment_intent,p_amount_minor,p_currency,
    false,settled,b.consent_ref::text,b.consent_at
  );
end;
$$;

revoke all on function public.academy_evo360_start_test_checkout(uuid,text,text,boolean) from public,anon,authenticated,service_role;
grant execute on function public.academy_evo360_start_test_checkout(uuid,text,text,boolean) to authenticated;
revoke all on function public.academy_evo360_bind_test_checkout(uuid,text),
  public.academy_evo360_get_test_checkout_binding(text),
  public.academy_evo360_get_test_checkout_by_payment_intent(text),
  public.academy_evo360_reconcile_test_checkout(text,text,bigint,text,boolean,timestamptz)
  from public,anon,authenticated,service_role;
grant execute on function public.academy_evo360_bind_test_checkout(uuid,text),
  public.academy_evo360_get_test_checkout_binding(text),
  public.academy_evo360_get_test_checkout_by_payment_intent(text),
  public.academy_evo360_reconcile_test_checkout(text,text,bigint,text,boolean,timestamptz)
  to service_role;
-- Do not expose the older proof/grant entrypoints alongside the guarded adapter.
revoke execute on function public.academy_evo360_apply_test_purchase(uuid,uuid,uuid,uuid,text,text,bigint,text,boolean,timestamptz,text,timestamptz),
  academy_private.evo360_apply_test_purchase(uuid,uuid,uuid,uuid,text,text,bigint,text,boolean,timestamptz,text,timestamptz),
  public.academy_evo360_record_test_purchase(uuid,uuid,text,text,bigint,text,boolean,timestamptz,text,timestamptz),
  academy_private.evo360_record_test_purchase(uuid,uuid,text,text,bigint,text,boolean,timestamptz,text,timestamptz)
  from service_role;
commit;
