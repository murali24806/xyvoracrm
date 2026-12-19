# XyvorA Client Portal & Agency CRM

## Setup
1. **Supabase Database & Storage**:
   - Open your Supabase project -> **SQL Editor** and run `supabase/schema.sql`.
   - This creates/upgrades all 19 tables (`profiles`, `projects`, `project_secrets`, `leads`, `lead_stages`, `client_details`, `project_members`, `milestones`, `tasks`, `files`, `comments`, `proposals`, `invoices`, `invoice_items`, `payments`, `renewals`, `activities`, `reminders`, `agency_settings`), sets up strict per-role RLS policies, and creates the private `client-files` Storage bucket.
2. **Admin Account**:
   - In Supabase -> **Authentication > Users**, add your admin user, copy its UUID, and run:
     ```sql
     insert into profiles (id, email, name, role, active)
     values ('YOUR-USER-UUID', 'you@email.com', 'Admin', 'admin', true)
     on conflict (id) do update set role = 'admin', active = true;
     ```
3. **Environment Variables**:
   - Copy `.env.example` to `.env.local` and fill in your Supabase keys (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`). Never expose the service role key.
   - Optional integrations (work automatically once added):
     - `RESEND_API_KEY` and `RESEND_FROM` for transactional emails, invites, overdue notices, and daily follow-up digests.
     - `CRON_SECRET` to protect `/api/cron/daily` (configured in `vercel.json`).
   - Payments use UPI deep links (`upi://pay?...`) configured via Agency Settings, plus manual payment recording.
4. **Run Locally / Deploy**:
   - `npm install && npm run dev` (open `http://localhost:3000`).
   - Deploy to Vercel and add the same environment variables in Project Settings.
