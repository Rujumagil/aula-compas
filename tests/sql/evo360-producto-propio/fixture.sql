create role anon;
create role authenticated;
create schema auth;
create schema academy_private;
grant usage on schema auth,academy_private to authenticated;
create function auth.uid() returns uuid language sql stable as
$$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table public.academy_profiles(id uuid primary key,account_status text);
create table public.academy_products(id uuid primary key,status text);
create table public.academy_student_access(user_id uuid,product_id uuid references public.academy_products,status text,expires_at timestamptz);
alter table public.academy_products enable row level security;
alter table public.academy_student_access enable row level security;
grant select on public.academy_products,public.academy_student_access to authenticated;
create policy own on public.academy_student_access for select to authenticated
  using (user_id=(select auth.uid()));
create policy manager_guard on public.academy_student_access for select to authenticated
  using (exists(select 1 from public.academy_products p where p.id=product_id and false));
insert into public.academy_profiles values
('10000000-0000-4000-8000-000000000001','active'),('10000000-0000-4000-8000-000000000002','active'),('10000000-0000-4000-8000-000000000003','suspended');
insert into public.academy_products values
('ec360000-a710-4e60-8600-0e0c00000001','active'),('ec360000-a710-4e60-8600-0e0c00000002','active'),
('ec360000-a710-4e60-8600-0e0c00000003','inactive'),('ec360000-a710-4e60-8600-0e0c00000004','active');
insert into public.academy_student_access values
('10000000-0000-4000-8000-000000000001','ec360000-a710-4e60-8600-0e0c00000001','active',now()+interval '1 day'),
('10000000-0000-4000-8000-000000000001','ec360000-a710-4e60-8600-0e0c00000002','active',now()-interval '1 day'),
('10000000-0000-4000-8000-000000000001','ec360000-a710-4e60-8600-0e0c00000003','active',now()+interval '1 day'),
('10000000-0000-4000-8000-000000000001','ec360000-a710-4e60-8600-0e0c00000004','active',now()+interval '1 day'),
('10000000-0000-4000-8000-000000000002','ec360000-a710-4e60-8600-0e0c00000001','revoked',now()+interval '1 day'),
('10000000-0000-4000-8000-000000000003','ec360000-a710-4e60-8600-0e0c00000001','active',now()+interval '1 day');
