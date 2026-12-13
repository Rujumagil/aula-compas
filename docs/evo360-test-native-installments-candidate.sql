-- Isolated TEST only. One purchase total, not a subscription or three Compás charges.
-- Apply after the checkout binding/status candidates. Never rewrite old proofs or amounts.
begin;
create table academy_private.evo360_test_checkout_terms (
  order_id uuid primary key references academy_private.evo360_test_checkout_bindings(order_id),
  allowed_months smallint not null check(allowed_months in(0,3)),
  paid_months smallint check(paid_months in(0,3)),
  check(paid_months is null or paid_months=0 or paid_months=allowed_months)
);
alter table academy_private.evo360_test_checkout_terms enable row level security;
revoke all on academy_private.evo360_test_checkout_terms from public,anon,authenticated,service_role;

create function public.academy_evo360_ensure_test_checkout_terms(p_order uuid,p_allowed_months integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare b academy_private.evo360_test_checkout_bindings%rowtype;
terms academy_private.evo360_test_checkout_terms%rowtype;
begin
 if p_allowed_months is null or p_allowed_months not in (0,3) then
   raise exception 'Allowed installments invalid' using errcode='22023';end if;
 select * into b from academy_private.evo360_test_checkout_bindings where order_id=p_order for update;
 if not found or (p_allowed_months=3 and (b.product_id<>'ec360000-a710-4e60-8600-0e0c00000002'::uuid or b.amount_minor<>599000))
 then raise exception 'Invalid three-month policy' using errcode='22023';end if;
 select * into terms from academy_private.evo360_test_checkout_terms where order_id=p_order;
 if not found then
  -- Existing sessions predate this feature; they can never become financed by a flag change.
  insert into academy_private.evo360_test_checkout_terms(order_id,allowed_months)
  values(p_order,case when b.checkout_id is null then p_allowed_months else 0 end) returning * into terms;
 end if;
 return jsonb_build_object('allowedMonths',terms.allowed_months,'paidMonths',terms.paid_months);
end $$;

create function public.academy_evo360_get_test_checkout_terms(p_checkout text)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('allowedMonths',coalesce(t.allowed_months,0),'paidMonths',t.paid_months)
 from academy_private.evo360_test_checkout_bindings b
 left join academy_private.evo360_test_checkout_terms t on t.order_id=b.order_id
 where b.checkout_id=p_checkout;
$$;

create function public.academy_evo360_reconcile_test_checkout_terms(
 p_checkout text,p_payment_intent text,p_amount_minor bigint,p_currency text,p_livemode boolean,
 p_settled_at timestamptz,p_paid_months integer
) returns integer language plpgsql security definer set search_path='' as $$
declare b academy_private.evo360_test_checkout_bindings%rowtype;
terms academy_private.evo360_test_checkout_terms%rowtype;
n integer;
begin
 if p_livemode is distinct from false or p_paid_months is null or p_paid_months not in (0,3)
 then raise exception 'Invalid settled installment terms' using errcode='22023';end if;
 select * into b from academy_private.evo360_test_checkout_bindings where checkout_id=p_checkout for update;
 if not found then raise exception 'Unknown checkout terms' using errcode='22023';end if;
 select * into terms from academy_private.evo360_test_checkout_terms where order_id=b.order_id for update;
 if not found then
  insert into academy_private.evo360_test_checkout_terms(order_id,allowed_months) values(b.order_id,0) returning * into terms;
 end if;
 if (p_paid_months=3 and (terms.allowed_months<>3 or b.product_id<>'ec360000-a710-4e60-8600-0e0c00000002'::uuid or b.amount_minor<>599000))
 or (terms.paid_months is not null and terms.paid_months<>p_paid_months)
 then raise exception 'Unexpected or conflicting settled installment terms' using errcode='22023';end if;
 -- The existing protected transaction verifies the full amount, order, exact PI,
 -- consent and scope, then writes the single purchase and grants its exact courses.
 n:=public.academy_evo360_reconcile_test_checkout(p_checkout,p_payment_intent,p_amount_minor,p_currency,p_livemode,p_settled_at);
 update academy_private.evo360_test_checkout_terms set paid_months=p_paid_months where order_id=b.order_id;
 return n;
end $$;
revoke all on function public.academy_evo360_ensure_test_checkout_terms(uuid,integer),
 public.academy_evo360_get_test_checkout_terms(text),
 public.academy_evo360_reconcile_test_checkout_terms(text,text,bigint,text,boolean,timestamptz,integer)
 from public,anon,authenticated,service_role;
grant execute on function public.academy_evo360_ensure_test_checkout_terms(uuid,integer),
 public.academy_evo360_get_test_checkout_terms(text),
 public.academy_evo360_reconcile_test_checkout_terms(text,text,bigint,text,boolean,timestamptz,integer) to service_role;
revoke execute on function public.academy_evo360_reconcile_test_checkout(text,text,bigint,text,boolean,timestamptz) from service_role;
commit;
