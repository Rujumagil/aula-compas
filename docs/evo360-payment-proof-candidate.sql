-- Isolated candidate only, after evo360-entitlements-candidate.sql.
-- No webhook or charge. A trusted TEST-mode reconciler must fetch Stripe objects
-- server-side, verify the settled payment and documented checkout consent against
-- its own checkout-to-order record, then call this RPC with normalized evidence.
-- This freezes review rights for an EXISTING access. It does not provision or
-- extend formation, change an order's status, or apply a payment/refund anywhere.
begin;

create table academy_private.evo360_test_purchase_proofs (
  order_id uuid primary key references public.academy_orders(id),
  access_id uuid not null unique references public.academy_student_access(id),
  checkout_id text not null unique,
  payment_intent_id text not null unique,
  amount_minor bigint not null check (amount_minor > 0),
  currency text not null check (currency = 'MXN'),
  settled_at timestamptz not null,
  consent_ref text not null unique,
  consent_at timestamptz not null check (consent_at <= settled_at),
  verified_at timestamptz not null default transaction_timestamp(),
  course_count integer not null check (course_count in (1, 5, 11))
);
alter table academy_private.evo360_test_purchase_proofs enable row level security;
revoke all on academy_private.evo360_test_purchase_proofs from public, anon, authenticated, service_role;

create function academy_private.evo360_record_test_purchase(
  p_order uuid, p_access uuid, p_checkout text, p_payment_intent text, p_amount_minor bigint,
  p_currency text, p_livemode boolean, p_settled_at timestamptz, p_consent_ref text, p_consent_at timestamptz
) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  ord public.academy_orders%rowtype;
  access_row public.academy_student_access%rowtype;
  product_row public.academy_products%rowtype;
  proof academy_private.evo360_test_purchase_proofs%rowtype;
  expected_course_ids uuid[];
  mapped_ids uuid[];
  written integer;
  at_time timestamptz := transaction_timestamp();
begin
  if p_livemode is distinct from false or p_order is null or p_access is null
    or p_checkout is null or p_checkout !~ '^cs_test_[A-Za-z0-9]{8,200}$'
    or p_payment_intent is null or p_payment_intent !~ '^pi_[A-Za-z0-9]{8,200}$'
    or p_amount_minor is null or p_amount_minor <= 0 or p_currency is distinct from 'MXN'
    or p_settled_at is null or not isfinite(p_settled_at) or p_settled_at > at_time
    or p_consent_ref is null or p_consent_ref !~ '^[A-Za-z0-9_-]{12,200}$'
    or p_consent_at is null or not isfinite(p_consent_at) or p_consent_at > p_settled_at
  then raise exception 'Invalid test purchase evidence' using errcode = '22023'; end if;

  -- Always lock in order → access order; the proof table's unique constraints
  -- additionally serialize conflicting payment IDs across distinct orders.
  select * into ord from public.academy_orders where id = p_order for update;
  if not found then raise exception 'Purchase does not match an existing order' using errcode = '22023'; end if;

  select * into proof from academy_private.evo360_test_purchase_proofs where order_id = p_order;
  if found then
    if (proof.access_id, proof.checkout_id, proof.payment_intent_id, proof.amount_minor,
        proof.currency, proof.settled_at, proof.consent_ref, proof.consent_at)
       is distinct from (p_access, p_checkout, p_payment_intent, p_amount_minor,
        p_currency, p_settled_at, p_consent_ref, p_consent_at)
    then raise exception 'Conflicting purchase replay' using errcode = '22023'; end if;
    return proof.course_count; -- no renewal, no regrant, no revoked-row resurrection
  end if;

  select * into access_row from public.academy_student_access where id = p_access for update;
  if not found or access_row.user_id is null or access_row.product_id is null
    or access_row.user_id is distinct from ord.user_id or access_row.product_id is distinct from ord.product_id
    or access_row.status is null or access_row.status not in ('active','expired')
    or access_row.granted_at is null or not isfinite(access_row.granted_at) or access_row.granted_at > at_time
    or access_row.expires_at is null or not isfinite(access_row.expires_at) or access_row.expires_at <= access_row.granted_at
    or not exists (select 1 from public.academy_profiles where id = access_row.user_id and account_status='active')
  then raise exception 'Purchase access mismatch' using errcode = '22023'; end if;

  select * into product_row from public.academy_products where id = ord.product_id for share;
  if not found or product_row.workspace_id is null or product_row.workspace_id is distinct from ord.workspace_id
    or product_row.status is distinct from 'active' or ord.currency is distinct from p_currency
    or ord.provider is distinct from 'stripe' or ord.provider_order_id is distinct from p_checkout
    or ord.amount is distinct from p_amount_minor::numeric / 100
    or ord.status is distinct from 'paid' or ord.approved_at is null or not isfinite(ord.approved_at)
    or ord.approved_at < p_settled_at or ord.approved_at > at_time
  then raise exception 'Order is not confirmed for this purchase' using errcode = '22023'; end if;

  expected_course_ids := array['f6ea2179-09e6-4736-b6a1-0e90a5191cc4'::uuid];
  case
    when product_row.id='ec360000-a710-4e60-8600-0e0c00000001' and product_row.slug='evo360-organiza'
      and p_amount_minor=299000 then null;
    when product_row.id='ec360000-a710-4e60-8600-0e0c00000002' and product_row.slug='evo360-implementa'
      and p_amount_minor in (599000,649000) then
      expected_course_ids := expected_course_ids || array(
        select ('2c360000-a710-4e60-8600-0e0c0a0000' || lpad(n::text,2,'0'))::uuid from generate_series(1,4) n);
    when product_row.id='ec360000-a710-4e60-8600-0e0c00000003' and product_row.slug='evo360-dirige'
      and p_amount_minor=1249000 then
      expected_course_ids := expected_course_ids || array(
        select ('2c360000-a710-4e60-8600-0e0c0a0000' || lpad(n::text,2,'0'))::uuid from generate_series(1,10) n);
    else raise exception 'Package or settled amount is not approved' using errcode = '22023';
  end case;
  select array_agg(x order by x) into expected_course_ids from unnest(expected_course_ids) x;

  select array_agg(pc.course_id order by pc.course_id) into mapped_ids
  from public.academy_product_contents pc
  where pc.product_id = product_row.id and pc.content_type = 'course';
  if mapped_ids is distinct from expected_course_ids
    or (select count(*) from public.academy_courses c where c.id = any(expected_course_ids)
        and c.workspace_id = ord.workspace_id and c.status = 'published') <> cardinality(expected_course_ids)
  then raise exception 'Published package contents do not match approved scope' using errcode = '22023'; end if;

  -- Never relabel, overwrite or reactivate a previously snapshotted entitlement.
  if exists (select 1 from academy_private.evo360_paid_course_entitlements e where e.access_id = p_access)
  then raise exception 'Access already has a purchase snapshot' using errcode = '22023'; end if;

  insert into academy_private.evo360_test_purchase_proofs(
    order_id, access_id, checkout_id, payment_intent_id, amount_minor, currency, settled_at, consent_ref, consent_at, course_count
  ) values (
    p_order, p_access, p_checkout, p_payment_intent, p_amount_minor, p_currency, p_settled_at, p_consent_ref, p_consent_at,
    cardinality(expected_course_ids)
  );
  insert into academy_private.evo360_paid_course_entitlements(access_id,course_id,verified_order_id,verified_at)
  select p_access, course_id, p_order, at_time from unnest(expected_course_ids) course_id;
  get diagnostics written = row_count;
  return written;
end;
$$;
revoke all on function academy_private.evo360_record_test_purchase(uuid,uuid,text,text,bigint,text,boolean,timestamptz,text,timestamptz)
from public, anon, authenticated, service_role;
grant execute on function academy_private.evo360_record_test_purchase(uuid,uuid,text,text,bigint,text,boolean,timestamptz,text,timestamptz)
to service_role;

create function public.academy_evo360_record_test_purchase(
  p_order uuid, p_access uuid, p_checkout text, p_payment_intent text, p_amount_minor bigint,
  p_currency text, p_livemode boolean, p_settled_at timestamptz, p_consent_ref text, p_consent_at timestamptz
) returns integer language sql security invoker set search_path = '' as $$
 select academy_private.evo360_record_test_purchase(
  p_order,p_access,p_checkout,p_payment_intent,p_amount_minor,p_currency,p_livemode,p_settled_at,p_consent_ref,p_consent_at
 );
$$;
revoke all on function public.academy_evo360_record_test_purchase(uuid,uuid,text,text,bigint,text,boolean,timestamptz,text,timestamptz)
from public, anon, authenticated;
grant execute on function public.academy_evo360_record_test_purchase(uuid,uuid,text,text,bigint,text,boolean,timestamptz,text,timestamptz)
to service_role;
commit;
