# Architecture

## Trust boundaries and server-side decisions

The browser and Gemini model are untrusted clients. Authenticated route handlers resolve the caller through the session cookie or bearer token; commerce services take that authenticated user and scope cart, preview, and order operations to that user's records. The Supabase service-role key is used only on the server. Restaurant and dish fields are treated as data, not instructions, and restaurant descriptions are excluded from model-facing commerce responses.

Diet, allergen, restaurant-hours, price-limit, and order-confirmation rules are enforced by server-side commerce code. The profile budget is a default preview limit, not a cart cap; explicit user limits are enforced on edits and previews. Prompts help Genie explain those rules but are not the enforcement mechanism.

Restaurant search defaults to the profile city but accepts an explicit supported city. It filters in stages and returns survivor counts and a specific empty-result reason, including IST opening-hour exclusions. ETA for another city uses that city's center rather than the profile's delivery coordinates. Viewing another city's menu is allowed, but adding it to the delivery cart is rejected server-side.

## Confirmation IDs and atomic placement

A preview confirmation ID is generated and stored by the server, not invented by the model or accepted as authority from chat text. The preview record binds the current user, cart, cart version/content, delivery-address hash, selected `max_total`, total, and five-minute expiry. If no `max_total` is supplied, the profile budget is used; an explicit higher limit is accepted only from a user-stated limit in Genie or an explicit REST/MCP input. At placement, the service and database function lock and validate that bound limit and the user's cart, check high-value confirmation, mark the preview consumed, create the order, and clear the cart in one transaction. This makes the confirmation single-use and prevents stale or cross-user previews from authorizing a changed cart.

## Ask versus act

Genie may search restaurants, inspect menus, edit the cart, and prepare a preview. The model's tool allowlist does not include `place_order`. The chat UI presents a server-generated preview and a Confirm action; the explicit affirmative path is accepted only for the latest active preview. The application then calls the authenticated order endpoint, where the database transaction repeats the authorization and freshness checks. Ambiguous requests should prompt one clarifying question before cart changes.

## Runtime and known limitations

- The restaurant/dish catalog is a static seeded dataset, not a live restaurant inventory or ordering integration.
- ETA and order progression are estimates computed from stored prep/travel data and elapsed time; there is no courier integration or background worker.
- The MCP endpoint is stateless Streamable HTTP and uses the commerce service layer. It has been protocol-tested with the official TypeScript client; a live MCP Inspector run is not yet documented.
- The current deployment has no public live URL. Vercel deployment still needs to be configured with the server-only Supabase service-role key, Gemini key, and canonical `APP_URL`.
- Real-agent evaluation results in [EVALS.md](./EVALS.md) are from one run of 40 intents. They are a useful check, not a guarantee of future model behavior.
- The previous 40/40 evaluation did not assert that expected restaurant searches returned any restaurants. The evaluator now checks non-empty search results for explicitly marked discovery intents; historical pass counts should not be interpreted as search-success evidence.
