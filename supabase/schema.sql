create table profiles (id uuid primary key references auth.users on delete cascade, email text, name text, role text not null default 'client');
create table projects (id uuid primary key default gen_random_uuid(), client_id uuid references profiles(id) on delete cascade, title text not null, status text default 'Active', progress int default 0, notes text, created_at timestamptz default now());
-- prototype links live here; no policy = browsers can never read it, only the server can
create table project_secrets (project_id uuid primary key references projects(id) on delete cascade, prototype_url text);
alter table profiles enable row level security;
alter table projects enable row level security;
alter table project_secrets enable row level security;
create policy "own profile" on profiles for select using (id = auth.uid());
create policy "own projects" on projects for select using (client_id = auth.uid());
-- AFTER creating your own admin user in Supabase > Authentication > Users, run:
-- insert into profiles (id,email,name,role) values ('YOUR-USER-UUID','you@email.com','Admin','admin');
