1. Supabase: new project > SQL Editor > run supabase/schema.sql.
2. Authentication > Users > Add user (your admin email+password). Copy its UUID, run the insert line at the bottom of schema.sql.
3. Copy .env.example to .env.local and fill in the 3 keys (Project Settings > API). Never expose the service role key.
4. Replace public/logo.svg with your real logo.
5. npm install && npm run dev  (open localhost:3000). Deploy to Vercel and add the same 3 env vars.
