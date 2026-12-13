-- TEST-only full reversal after confirmed refund from Stripe Sandbox.
-- Existing manual/direct grants and orders are not rewritten.
begin;
create table academy_private.evo360_test_full_refund_proofs (
 order_id uuid primary key references academy_private.evo360_test_purchase_proofs(order_id),
 event_id text not null unique,
 charge_id text not null unique,
 refund_minor bigint not null check (refund_minor>0),
 provider_refunded_at timestamptz not null,
 recorded_at timestamptz not null default transaction_timestamp()
);
alter table academy_private.evo360_test_full_refund_proofs enable row level security;
revoke all on academy_private.evo360_test_full_refund_proofs from public,anon,authenticated,service_role;
create function academy_private.evo360_revoke_test_full_refund(
 p_order uuid,p_checkout text,p_payment_intent text,p_charge text,p_event text,
 p_refund_minor bigint,p_currency text,p_livemode boolean,p_refunded_at timestamptz
) returns integer language plpgsql security definer set search_path='' as $$
declare
 proof academy_private.evo360_test_purchase_proofs%rowtype;
 reversal academy_private.evo360_test_full_refund_proofs%rowtype;
 a public.academy_student_access%rowtype;
 t timestamptz:=transaction_timestamp();
begin
 if p_livemode is distinct from false or p_order is null or p_currency is distinct from 'MXN'
 or p_checkout is null or p_checkout !~ '^cs_test_[A-Za-z0-9]{8,200}$'
 or p_payment_intent is null or p_payment_intent !~ '^pi_[A-Za-z0-9]{8,200}$'
 or p_charge is null or p_charge !~ '^ch_[A-Za-z0-9]{8,200}$'
 or p_event is null or p_event !~ '^evt_[A-Za-z0-9]{8,200}$'
 or p_refund_minor is null or p_refund_minor<=0 or p_refunded_at is null or not isfinite(p_refunded_at) or p_refunded_at>t
 then raise exception 'Invalid full-refund test evidence' using errcode='22023'; end if;
 -- Same lock ordering as the purchase writer: order first; access next.
 perform 1 from public.academy_orders where id=p_order for update;
 select * into proof from academy_private.evo360_test_purchase_proofs where order_id=p_order;
 if not found or (proof.checkout_id,proof.payment_intent_id,proof.amount_minor,proof.currency)
   is distinct from (p_checkout,p_payment_intent,p_refund_minor,p_currency)
   or p_refunded_at<proof.settled_at then raise exception 'Refund not bound to exact purchase or not full' using errcode='22023'; end if;
 select * into reversal from academy_private.evo360_test_full_refund_proofs where order_id=p_order;
 if found then
   if (reversal.event_id,reversal.charge_id,reversal.refund_minor,reversal.provider_refunded_at)
      is distinct from (p_event,p_charge,p_refund_minor,p_refunded_at)
   then raise exception 'Conflicting refund evidence' using errcode='22023'; end if;
   return proof.course_count;
 end if;
 select * into a from public.academy_student_access where id=proof.access_id for update;
 if not found then raise exception 'Missing purchase access' using errcode='22023'; end if;
 insert into academy_private.evo360_test_full_refund_proofs(order_id,event_id,charge_id,refund_minor,provider_refunded_at)
 values(p_order,p_event,p_charge,p_refund_minor,p_refunded_at);
 update academy_private.evo360_paid_course_entitlements
 set revoked_at=t where access_id=proof.access_id and verified_order_id=p_order and revoked_at is null;
 -- Do not revoke historical independent manual or third-party training grants.
 if a.source='stripe' and a.reference=p_checkout then
   update public.academy_student_access set status='revoked',updated_at=t where id=proof.access_id;
 end if;
 return proof.course_count;
end $$;
revoke all on function academy_private.evo360_revoke_test_full_refund(uuid,text,text,text,text,bigint,text,boolean,timestamptz) from public,anon,authenticated,service_role;
grant execute on function academy_private.evo360_revoke_test_full_refund(uuid,text,text,text,text,bigint,text,boolean,timestamptz) to service_role;
create function public.academy_evo360_revoke_test_full_refund(
 p_order uuid,p_checkout text,p_payment_intent text,p_charge text,p_event text,p_refund_minor bigint,p_currency text,p_livemode boolean,p_refunded_at timestamptz
) returns integer language sql security invoker set search_path='' as $$
 select academy_private.evo360_revoke_test_full_refund(p_order,p_checkout,p_payment_intent,p_charge,p_event,p_refund_minor,p_currency,p_livemode,p_refunded_at)
$$;
revoke all on function public.academy_evo360_revoke_test_full_refund(uuid,text,text,text,text,bigint,text,boolean,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.academy_evo360_revoke_test_full_refund(uuid,text,text,text,text,bigint,text,boolean,timestamptz) to service_role;
commit;
