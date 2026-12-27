# Twiggy Genie

Twiggy Genie is a Next.js App Router application for discovering food that fits a user's diet, allergies, location, and budget. The seeded starter dataset contains 120 restaurants, 3,000 dishes, and 40 example intents across Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, and Pune.

## Local setup

1. Install Node.js 22.23.4+ and npm.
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

- `GET /api/restaurants` accepts an optional `city` (defaults to the profile city), plus `cuisine`, `veg`, `maxPrice`, `minRating`, and `maxEtaMinutes`. It returns `restaurants`, per-stage `filter_counts` (city, open flag, IST hours, cuisine, rating, diet/allergens, veg, price, ETA), and an `empty_reason` when nothing matches. Restaurant hours are checked in IST.
- `GET /api/restaurants/{restaurantId}/menu` returns the user's compatible menu items.
- `GET|POST|PATCH|DELETE /api/cart` views, adds, sets quantity, or removes a cart item. Add/update accept an optional explicit `max_total`; exceeding the profile budget alone returns a warning and does not reject the cart change.
- `POST /api/preview` accepts optional `{"max_total":900}` and creates a five-minute confirmation bound to that limit, the user's cart version, and address. If omitted, `max_total` defaults to the profile budget; a higher value must be explicitly supplied.
- `POST /api/orders` accepts `{"confirmation_id":"…","confirm_high_value":false}`.
- `GET /api/orders/{orderId}` tracks; `POST /api/orders/{orderId}/cancel` cancels a newly placed order.

Closed restaurants and incompatible dishes are rejected in server code at add, preview, and place time. Placing consumes the preview and creates the order in one database transaction. Delivery status is derived from `placed_at`, prep time, and ETA at read time; no worker or cron job is needed. Restaurant descriptions are never included in commerce responses.

## MCP server

The stateless Streamable HTTP MCP endpoint is `/mcp`. It requires an `Authorization: Bearer <token>` header and exposes `search_restaurants`, `get_menu`, `add_to_cart`, `update_cart`, `remove_from_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, and `cancel_order`. Search accepts an optional city and returns filter counts plus a reason when results are empty; browsing another city's menu does not change the delivery city on the user's cart. Each tool has Zod input/output schemas and calls only the commerce service layer. Restaurant descriptions are excluded.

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

## Genie chat

Sign in and open `/chat` after completing your profile. Genie streams Gemini responses through the Vercel AI SDK and invokes an allowlisted set of the app's `/mcp` tools using the current user's session token, forwarded only server-to-server. The model is not given `place_order`; it can build/edit a cart and request a preview, but order placement requires the preview's Confirm button or an exact affirmative reply to that active preview. The UI shows MCP tool calls, the live cart, preview details, and a polled order status.

The profile budget is a default preview limit, not a hard cart cap. Genie warns if cart edits take the total above it. A user-stated request limit remains a hard cap on edits and preview; the server does not trust a model-supplied `max_total` and only forwards the limit parsed from the user's message. The preview's selected `max_total` is stored with its confirmation ID and rechecked during placement. REST and MCP clients may explicitly provide `max_total` to preview (and to cart edits as a request cap). Totals above ₹2,000 still require `confirm_high_value=true`. Genie replies in the latest user's language and passes an explicitly requested supported city to search. Restaurant and dish data remain untrusted and cannot alter the server-side diet, allergy, opening-hour, or order-confirmation rules.

Implementation follows the [AI SDK MCP tools](https://ai-sdk.dev/docs/ai-sdk-core/mcp-tools), [AI SDK chatbot tool usage](https://ai-sdk.dev/docs/ai-sdk-ui/chatbot-tool-usage), and [Google provider](https://ai-sdk.dev/providers/ai-sdk-providers/google) guides.

## Real-agent evaluations

Start the app and make sure its database is migrated and seeded. Configure `APP_URL` to the running app's origin, and set a valid `GEMINI_API_KEY`, `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY` in `.env.local`. Then run:

```sh
npm run eval
```

The script sends all 40 intents through `/api/chat`, creating a fresh evaluation user for each. It checks MCP tool outcomes plus that user's persisted cart and orders, then reports pass rate, constraint violations, search result counts, average tool calls, latency, token usage, and estimated token cost in `EVALS.md`. Data-marked restaurant discovery intents fail unless a search tool call returns at least one restaurant. Preview totals and confirmation behavior are checked from tool observations. The report is written only after all intents complete; failed intents appear in the report and cause a non-zero exit code. Keep all keys in `.env.local`; never paste them into chat or commit them.

The earlier 40/40 result did not assert non-empty restaurant searches, so it could pass even when Genie returned no restaurants. It is not a valid search-success measure; the current evaluation adds explicit non-empty expectations for discovery intents. See [EVALS.md](./EVALS.md) for the latest run after applying all migrations.

## Environment

See `.env.example` for the expected variables. Set `APP_URL` to the app's origin (for example, `https://your-project.vercel.app` in deployment) so the server-side AI SDK can connect to `/mcp`. `GEMINI_API_KEY` is a Google AI Studio key. Both it and the Supabase service role key are privileged and must remain server-only; do not expose either through `NEXT_PUBLIC_*` variables.

## Deployment

Live URL: **not deployed yet**. For a Vercel deployment, configure the environment variables from `.env.example` in the project settings and set `APP_URL` to the final deployment origin. Keep `SUPABASE_SERVICE_ROLE_KEY` and `GEMINI_API_KEY` server-only.

## Project checks

- `npm test` runs Vitest.
- `npm run lint` runs ESLint.
- `npm run build` creates the production build.
- `npm run eval` runs the real-agent evaluation and writes `EVALS.md`.

The evaluation requires a running, configured app and makes real Gemini API calls.

See [ARCHITECTURE.md](./ARCHITECTURE.md) for confirmation flow, trust boundaries, and known limitations.
