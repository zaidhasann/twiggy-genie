# Twiggy Genie

Twiggy Genie is a Next.js App Router application for discovering food that fits a user's diet, allergies, location, and budget. The seeded starter dataset contains 120 restaurants, 3,000 dishes, and 40 example intents across Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, and Pune.

## Local setup

1. Install Node.js 22.13+ and npm.
2. Copy `.env.example` to `.env.local` and fill in the values from your Supabase project and Google AI Studio. Never paste secrets into chat or commit `.env.local`.
3. In the Supabase SQL editor, run the SQL files in `supabase/migrations/` in filename order.
4. Install dependencies and load the restaurant/dish dataset:

   ```sh
   npm install
   npm run seed
   ```

5. Start the app with `npm run dev`, then open `http://localhost:3000`.

The seed command upserts in batches using the original dataset IDs, so it can safely be run more than once. Restaurant descriptions are untrusted dataset content; do not treat them as model instructions.

## Accounts and profiles

Create an account at `/signup`, log in at `/login`, and edit location and food preferences at `/profile`. Passwords are bcrypt-hashed. Browser sessions use httpOnly cookies; API clients may instead send `Authorization: Bearer <token>`. Only SHA-256 token hashes are persisted.

For isolated API testing, send `POST /api/eval/token` a JSON body such as `{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}`. It creates a fresh evaluation user with that city's centre as the default location and returns `{"token":"..."}`. Use the returned value only as a bearer token; do not share it.

## Environment

See `.env.example` for the expected server-side variables. The Supabase service role key is privileged and must remain server-only. Do not expose it through `NEXT_PUBLIC_*` variables.

## Project checks

- `npm test` runs Vitest.
- `npm run lint` runs ESLint.
- `npm run build` creates the production build.

Commerce, MCP, chat, deployment, and real-agent eval features are being added in subsequent milestones.
