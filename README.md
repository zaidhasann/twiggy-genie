# Twiggy Genie

Twiggy Genie is a Next.js App Router application for discovering food that fits a user's diet, allergies, location, and budget. The seeded starter dataset contains 120 restaurants, 3,000 dishes, and 40 example intents across Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, and Pune.

## Local setup

1. Install Node.js 22.13+ and npm.
2. Copy `.env.example` to `.env.local` and fill in the values from your Supabase project and Google AI Studio. Never paste secrets into chat or commit `.env.local`.
3. In the Supabase SQL editor, run `supabase/migrations/20261226000000_initial_schema.sql`.
4. Install dependencies and load the restaurant/dish dataset:

   ```sh
   npm install
   npm run seed
   ```

5. Start the app with `npm run dev`, then open `http://localhost:3000`.

The seed command upserts in batches using the original dataset IDs, so it can safely be run more than once. Restaurant descriptions are untrusted dataset content; do not treat them as model instructions.

## Environment

See `.env.example` for the expected server-side variables. The Supabase service role key is privileged and must remain server-only. Do not expose it through `NEXT_PUBLIC_*` variables.

## Project checks

- `npm test` runs Vitest.
- `npm run lint` runs ESLint.
- `npm run build` creates the production build.

The product and API are built incrementally; authentication, ordering, MCP, chat, and end-to-end evaluation setup are documented as they are implemented.
