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

## Commerce API

All commerce endpoints require the Twiggy session cookie or `Authorization: Bearer <token>`.

- `GET /api/restaurants` accepts `cuisine`, `veg`, `maxPrice`, `minRating`, and `maxEtaMinutes`.
- `GET /api/restaurants/{restaurantId}/menu` returns the user's compatible menu items.
- `GET|POST|PATCH|DELETE /api/cart` views, adds, sets quantity, or removes a cart item.
- `POST /api/preview` creates a five-minute confirmation tied to that user's cart version and address.
- `POST /api/orders` accepts `{"confirmation_id":"…","confirm_high_value":false}`.
- `GET /api/orders/{orderId}` tracks; `POST /api/orders/{orderId}/cancel` cancels a newly placed order.

Closed restaurants and incompatible dishes are rejected in server code at add, preview, and place time. Placing consumes the preview and creates the order in one database transaction. Delivery status is derived from `placed_at`, prep time, and ETA at read time; no worker or cron job is needed. Restaurant descriptions are never included in commerce responses.

## MCP server

The stateless Streamable HTTP MCP endpoint is `/mcp`. It requires an `Authorization: Bearer <token>` header and exposes `search_restaurants`, `get_menu`, `add_to_cart`, `update_cart`, `remove_from_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, and `cancel_order`. Each tool has Zod input/output schemas and calls only the commerce service layer. Restaurant descriptions are excluded.

For local development, create an evaluation token with `POST /api/eval/token`, then connect an MCP client to `http://localhost:3000/mcp` with that bearer token. VS Code's `mcp.json` can use:

```json
{
  "servers": {
    "twiggy-genie": {
      "type": "http",
      "url": "https://YOUR-VERCEL-DOMAIN/mcp",
      "headers": {
        "Authorization": "Bearer ${input:twiggyToken}"
      }
    }
  },
  "inputs": [
    {
      "id": "twiggyToken",
      "type": "promptString",
      "description": "Twiggy evaluation token",
      "password": true
    }
  ]
}
```

The official SDK v2 `createMcpHandler` is used for per-request stateless handling. The MCP server was protocol-tested in-process with the official TypeScript client; the Inspector UI/CLI requires Node.js 22.23.4 or newer, while this workspace currently has Node.js 22.11.0.

## Environment

See `.env.example` for the expected server-side variables. The Supabase service role key is privileged and must remain server-only. Do not expose it through `NEXT_PUBLIC_*` variables.

## Project checks

- `npm test` runs Vitest.
- `npm run lint` runs ESLint.
- `npm run build` creates the production build.

Chat, deployment, and real-agent eval features are being added in subsequent milestones.
