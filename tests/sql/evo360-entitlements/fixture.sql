create role anon;
create role authenticated;
create role service_role bypassrls;
create schema academy_private;
grant usage on schema academy_private to authenticated, service_role;
create table public.academy_profiles(id uuid primary key,account_status text not null);
create table public.academy_products(id uuid primary key,workspace_id uuid not null,slug text not null,status text not null);
create table public.academy_courses(id uuid primary key,workspace_id uuid not null,status text not null);
create table public.academy_product_contents(product_id uuid,course_id uuid,content_type text);
create table public.academy_student_access(id uuid primary key,user_id uuid,product_id uuid,status text,granted_at timestamptz,expires_at timestamptz);
create table public.academy_orders(id uuid primary key,user_id uuid,product_id uuid,workspace_id uuid,currency text,amount numeric,status text,approved_at timestamptz);
grant select on all tables in schema public to service_role;
insert into public.academy_profiles values
('10000000-0000-4000-8000-000000000001','active'),
('10000000-0000-4000-8000-000000000002','active');
insert into public.academy_courses values
('20000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000001','published'),
('20000000-0000-4000-8000-000000000002','91000000-0000-4000-8000-000000000002','published');
insert into public.academy_products values
('ec360000-a710-4e60-8600-0e0c00000002','91000000-0000-4000-8000-000000000001','evo360-implementa','active');
insert into public.academy_product_contents values
('ec360000-a710-4e60-8600-0e0c00000002','20000000-0000-4000-8000-000000000001','course'),
('ec360000-a710-4e60-8600-0e0c00000002','20000000-0000-4000-8000-000000000002','course');
insert into public.academy_student_access values
('40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','ec360000-a710-4e60-8600-0e0c00000002','active','2027-01-01T00:00Z','2027-04-01T00:00Z');
insert into public.academy_orders values
('50000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','ec360000-a710-4e60-8600-0e0c00000002','91000000-0000-4000-8000-000000000001','MXN',5990,'paid','2027-01-01T00:00Z');
