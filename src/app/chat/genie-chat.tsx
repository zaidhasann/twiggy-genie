"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { useCallback, useEffect, useMemo, useState } from "react";
import { z } from "zod";
import { canConfirmPreview, isExplicitConfirmation, latestPriceLimit } from "@/lib/chat/controls";

const cartSchema = z.object({
  cart_id: z.string(),
  total: z.number(),
  budget_warning: z.string().nullable(),
  items: z.array(z.object({
    item_id: z.string(),
    quantity: z.number(),
    subtotal: z.number(),
    dish: z.object({ name: z.string() }),
  })),
});

const orderSchema = z.object({
  order_id: z.string().uuid(),
  status: z.string(),
  total: z.number(),
  eta_minutes: z.number(),
  placed_at: z.string(),
});

type Cart = z.infer<typeof cartSchema>;
type Order = z.infer<typeof orderSchema>;
type Preview = {
  confirmation_id: string;
  expires_at: string;
  total: number;
  max_total: number | null;
  eta_minutes: number;
  address: string;
  restaurant: { name: string };
  items: Array<{ name: string; quantity: number; subtotal: number }>;
};

function recordOf(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null
    ? value as Record<string, unknown>
    : null;
}

function toolNameOf(part: unknown): string | null {
  const record = recordOf(part);
  if (!record || typeof record.type !== "string") {
    return null;
  }
  if (record.type === "dynamic-tool") {
    return typeof record.toolName === "string" ? record.toolName : null;
  }
  return record.type.startsWith("tool-") ? record.type.slice(5) : null;
}

function toolOutputOf(part: unknown): unknown {
  const record = recordOf(part);
  if (record?.state !== "output-available") {
    return null;
  }

  let output: unknown = record.output;
  if (typeof output === "string") {
    try {
      output = JSON.parse(output) as unknown;
    } catch {
      return null;
    }
  }

  let result = recordOf(output);
  if (result && "structuredContent" in result) {
    result = recordOf(result.structuredContent);
  }
  if (result?.ok === true) {
    return result.data;
  }
  if (result && Array.isArray(result.content)) {
    const text = result.content
      .map((item) => recordOf(item))
      .find((item) => item?.type === "text" && typeof item.text === "string")?.text;
    if (typeof text === "string") {
      try {
        const parsed = recordOf(JSON.parse(text) as unknown);
        return parsed?.ok === true ? parsed.data : null;
      } catch {
        return null;
      }
    }
  }
  return output;
}

function previewOf(value: unknown): Preview | null {
  const result = recordOf(value);
  const restaurant = recordOf(result?.restaurant);
  if (
    !result ||
    typeof result.confirmation_id !== "string" ||
    typeof result.expires_at !== "string" ||
    typeof result.total !== "number" ||
    !(result.max_total === null || typeof result.max_total === "number") ||
    typeof result.eta_minutes !== "number" ||
    typeof result.address !== "string" ||
    typeof restaurant?.name !== "string" ||
    !Array.isArray(result.items)
  ) {
    return null;
  }

  const items = result.items.flatMap((item) => {
    const row = recordOf(item);
    return row && typeof row.name === "string" &&
      typeof row.quantity === "number" && typeof row.subtotal === "number"
      ? [{ name: row.name, quantity: row.quantity, subtotal: row.subtotal }]
      : [];
  });

  return {
    confirmation_id: result.confirmation_id,
    expires_at: result.expires_at,
    total: result.total,
    max_total: result.max_total,
    eta_minutes: result.eta_minutes,
    address: result.address,
    restaurant: { name: restaurant.name },
    items,
  };
}

function toolCallIdOf(part: unknown): string | null {
  const record = recordOf(part);
  return typeof record?.toolCallId === "string" ? record.toolCallId : null;
}

function previewIsExpired(preview: Preview): boolean {
  const expiresAt = Date.parse(preview.expires_at);
  return !Number.isFinite(expiresAt) || expiresAt <= Date.now();
}

export default function GenieChat() {
  const [cart, setCart] = useState<Cart | null>(null);
  const [cartError, setCartError] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  const [actionError, setActionError] = useState("");
  const [actionNotice, setActionNotice] = useState("");
  const [placing, setPlacing] = useState(false);
  const [clock, setClock] = useState(0);

  const refreshCart = useCallback(async () => {
    try {
      const response = await fetch("/api/cart", { cache: "no-store" });
      const payload: unknown = await response.json();
      if (!response.ok) {
        const errorBody = recordOf(payload);
        throw new Error(typeof errorBody?.error === "string" ? errorBody.error : "Cart could not be loaded.");
      }
      const parsed = cartSchema.safeParse(payload);
      if (!parsed.success) {
        throw new Error("Cart response was invalid.");
      }
      setCart(parsed.data);
      setCartError("");
    } catch (loadError) {
      setCartError(loadError instanceof Error ? loadError.message : "Cart could not be loaded.");
    }
  }, []);

  const handleChatFinish = useCallback(({ message }: { message: { parts: unknown[] } }) => {
    let shouldRefreshCart = false;
    for (const part of message.parts) {
      const toolName = toolNameOf(part);
      if (!toolName) {
        continue;
      }

      const output = toolOutputOf(part);
      if (output === null) {
        continue;
      }

      if (toolName === "preview_order") {
        setPreview(previewOf(output));
        shouldRefreshCart = true;
      } else if (
        toolName === "add_to_cart" ||
        toolName === "update_cart" ||
        toolName === "remove_from_cart"
      ) {
        setPreview(null);
        shouldRefreshCart = true;
      }

      if (toolName === "track_order" || toolName === "cancel_order") {
        const result = recordOf(output);
        if (typeof result?.order_id === "string") {
          setOrder(null);
          setActiveOrderId(result.order_id);
        }
      }
    }
    if (shouldRefreshCart) {
      void refreshCart();
    }
  }, [refreshCart]);

  const { messages, sendMessage, status, error } = useChat({
    transport: new DefaultChatTransport({ api: "/api/chat" }),
    onFinish: handleChatFinish,
  });
  const [input, setInput] = useState("");

  const priceLimit = useMemo(() => latestPriceLimit(messages), [messages]);
  const isStreaming = status === "streaming" || status === "submitted";

  useEffect(() => {
    const timer = window.setTimeout(() => void refreshCart(), 0);
    return () => window.clearTimeout(timer);
  }, [refreshCart]);

  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!activeOrderId) {
      return;
    }

    let cancelled = false;
    const loadOrder = async () => {
      try {
        const response = await fetch(`/api/orders/${activeOrderId}`, { cache: "no-store" });
        const payload: unknown = await response.json();
        const parsed = orderSchema.safeParse(payload);
        if (response.ok && parsed.success && !cancelled) {
          setOrder(parsed.data);
        }
      } catch (loadError) {
        if (!cancelled) {
          setActionError(loadError instanceof Error ? loadError.message : "Order status could not be refreshed.");
        }
      }
    };

    void loadOrder();
    const timer = window.setInterval(() => void loadOrder(), 8000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activeOrderId]);

  const confirmPreview = useCallback(async (candidate: Preview) => {
    if (placing) {
      return;
    }
    if (!preview || preview.confirmation_id !== candidate.confirmation_id) {
      setActionError("That preview is no longer current. Ask Genie for a fresh preview before confirming.");
      return;
    }
    if (previewIsExpired(candidate)) {
      setPreview(null);
      setActionError("That preview has expired. Ask Genie for a fresh preview before confirming.");
      return;
    }
    if (priceLimit !== null && candidate.total > priceLimit) {
      setActionError(`This preview is ₹${candidate.total}, above your ₹${priceLimit} limit. Ask Genie to adjust the cart.`);
      return;
    }

    setPlacing(true);
    setActionError("");
    setActionNotice("");
    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirmation_id: candidate.confirmation_id,
          confirm_high_value: candidate.total > 2000,
        }),
      });
      const payload: unknown = await response.json();
      const parsed = orderSchema.safeParse(payload);
      if (!response.ok || !parsed.success) {
        const errorBody = recordOf(payload);
        throw new Error(typeof errorBody?.error === "string" ? errorBody.error : "Order could not be placed.");
      }
      setOrder(null);
      setActiveOrderId(parsed.data.order_id);
      setPreview(null);
      setActionNotice(`Order placed. Tracking ${parsed.data.order_id}.`);
      await refreshCart();
    } catch (placeError) {
      setActionError(placeError instanceof Error ? placeError.message : "Order could not be placed.");
    } finally {
      setPlacing(false);
    }
  }, [placing, preview, priceLimit, refreshCart]);

  function submitMessage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = input.trim();
    if (!text || isStreaming || placing) {
      return;
    }
    setInput("");
    setActionError("");
    setActionNotice("");

    if (preview && isExplicitConfirmation(text)) {
      if (canConfirmPreview(text, preview, priceLimit)) {
        void confirmPreview(preview);
        return;
      }
      if (previewIsExpired(preview)) {
        setPreview(null);
        setActionError("That preview has expired. Ask Genie for a fresh preview before confirming.");
        return;
      }
      if (priceLimit !== null && preview.total > priceLimit) {
        setActionError(`This preview is ₹${preview.total}, above your ₹${priceLimit} limit. Ask Genie to adjust the cart.`);
        return;
      }
      return;
    }

    void sendMessage({ text });
  }

  const previewExpired = preview ? Date.parse(preview.expires_at) <= clock : false;
  const previewOverLimit = preview !== null && priceLimit !== null && preview.total > priceLimit;

  return (
    <div className="mt-7 grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <section className="flex min-h-[72vh] flex-col overflow-hidden rounded-3xl border border-[#eadfce] bg-white shadow-sm">
        <div className="border-b border-[#f0e9df] px-5 py-4">
          <p className="font-bold">Genie</p>
          <p className="mt-1 text-sm text-[#77756d]">Diet and allergy checks happen in the commerce service.</p>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6" aria-live="polite">
          {messages.length === 0 && (
            <div className="rounded-2xl bg-[#fff7ed] p-5 text-sm leading-6 text-[#67665e]">
              Tell Genie what sounds good. For example: “Find a veg dinner under ₹500” or “Make that two and remove the dessert.”
            </div>
          )}
          {messages.map((message) => (
            <article
              key={message.id}
              className={`max-w-[95%] rounded-2xl px-4 py-3 sm:max-w-[85%] ${
                message.role === "user"
                  ? "ml-auto bg-[#25251f] text-white"
                  : "mr-auto bg-[#fff7ed]"
              }`}
            >
              <p className="mb-2 text-xs font-bold uppercase tracking-wide opacity-60">
                {message.role === "user" ? "You" : "Genie"}
              </p>
              <div className="space-y-2 break-words text-sm leading-6">
                {message.parts.map((part, index) => {
                  if (part.type === "text") {
                    return <p key={`${message.id}-text-${index}`}>{part.text}</p>;
                  }
                  const name = toolNameOf(part);
                  if (!name) {
                    return null;
                  }
                  const detail = recordOf(part);
                  const state = typeof detail?.state === "string" ? detail.state : "running";
                  return (
                    <details key={toolCallIdOf(part) ?? `${message.id}-tool-${index}`} className="rounded-xl border border-black/10 bg-white/70 px-3 py-2">
                      <summary className="cursor-pointer font-semibold">
                        {name.replaceAll("_", " ")} · {state.replaceAll("-", " ")}
                      </summary>
                      <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap break-words text-xs leading-5">
                        {JSON.stringify(part, null, 2)}
                      </pre>
                    </details>
                  );
                })}
              </div>
            </article>
          ))}
          {isStreaming && <p className="text-sm text-[#77756d]">Genie is thinking…</p>}
        </div>

        <div className="border-t border-[#f0e9df] p-4">
          {(actionError || error) && (
            <p className="mb-3 rounded-xl bg-[#fff0eb] px-3 py-2 text-sm text-[#9d3e2c]">
              {actionError || error?.message}
            </p>
          )}
          {actionNotice && (
            <p className="mb-3 rounded-xl bg-[#edf6e9] px-3 py-2 text-sm text-[#456b3d]">{actionNotice}</p>
          )}
          <form onSubmit={submitMessage} className="flex gap-2">
            <label className="sr-only" htmlFor="genie-message">Message Genie</label>
            <input
              id="genie-message"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Ask for a dish, edit your cart, or track an order…"
              maxLength={4000}
              className="min-w-0 flex-1 rounded-full border border-[#e4d8c8] px-4 py-3 text-sm outline-none focus:border-[#e85d2a]"
              disabled={isStreaming || placing}
            />
            <button
              type="submit"
              disabled={!input.trim() || isStreaming || placing}
              className="rounded-full bg-[#e85d2a] px-5 py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              Send
            </button>
          </form>
        </div>
      </section>

      <aside className="space-y-5">
        <section className="rounded-3xl border border-[#eadfce] bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-black">Your cart</h2>
            <button onClick={() => void refreshCart()} className="text-sm font-semibold text-[#ae5533]">Refresh</button>
          </div>
          {cartError && <p className="mt-3 text-sm text-[#9d3e2c]">{cartError}</p>}
          {!cart && !cartError && <p className="mt-3 text-sm text-[#77756d]">Loading cart…</p>}
          {cart && (
            <>
              {cart.items.length === 0 ? (
                <p className="mt-3 text-sm text-[#77756d]">Your cart is empty.</p>
              ) : (
                <ul className="mt-3 space-y-3">
                  {cart.items.map((item) => (
                    <li key={item.item_id} className="flex justify-between gap-3 text-sm">
                      <span>{item.quantity} × {item.dish.name}</span>
                      <span className="font-semibold">₹{item.subtotal}</span>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-4 flex justify-between border-t border-[#f0e9df] pt-3 font-bold">
                <span>Total</span><span>₹{cart.total}</span>
              </div>
              {cart.budget_warning && (
                <p className="mt-2 text-xs text-[#9d3e2c]">{cart.budget_warning}</p>
              )}
              {priceLimit !== null && (
                <p className={`mt-2 text-xs ${cart.total > priceLimit ? "text-[#9d3e2c]" : "text-[#77756d]"}`}>
                  Request limit: ₹{priceLimit}
                </p>
              )}
            </>
          )}
        </section>

        {preview && (
          <section className="rounded-3xl border border-[#e7c7a8] bg-[#fff7ed] p-5 shadow-sm">
            <h2 className="text-lg font-black">Order preview</h2>
            <p className="mt-1 text-sm text-[#77756d]">{preview.restaurant.name} · ETA {preview.eta_minutes} min</p>
            <ul className="mt-3 space-y-2 text-sm">
              {preview.items.map((item, index) => (
                <li key={`${item.name}-${index}`} className="flex justify-between gap-3">
                  <span>{item.quantity} × {item.name}</span><span>₹{item.subtotal}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm text-[#67665e]">Deliver to: {preview.address}</p>
            <p className="mt-2 flex justify-between border-t border-[#eadfce] pt-3 font-bold">
              <span>Total</span><span>₹{preview.total}</span>
            </p>
            <p className="mt-2 text-xs text-[#77756d]">
              Preview limit: {preview.max_total === null ? "none" : `₹${preview.max_total}`}
            </p>
            {previewExpired ? (
              <p className="mt-3 text-sm font-semibold text-[#9d3e2c]">Preview expired. Ask Genie to create a new one.</p>
            ) : previewOverLimit ? (
              <p className="mt-3 text-sm font-semibold text-[#9d3e2c]">
                Above your stated ₹{priceLimit} limit. Ask Genie to adjust the cart.
              </p>
            ) : (
              <button
                onClick={() => void confirmPreview(preview)}
                disabled={placing}
                className="mt-4 w-full rounded-full bg-[#25251f] px-4 py-3 text-sm font-bold text-white disabled:opacity-50"
              >
                {placing ? "Placing…" : `Confirm and place · ₹${preview.total}`}
              </button>
            )}
          </section>
        )}

        <section className="rounded-3xl border border-[#eadfce] bg-white p-5 shadow-sm">
          <h2 className="text-lg font-black">Order status</h2>
          {!order && <p className="mt-2 text-sm text-[#77756d]">Track an order in chat or confirm a preview to see live status.</p>}
          {order && (
            <div className="mt-3 space-y-2 text-sm">
              <p className="rounded-full bg-[#edf6e9] px-3 py-2 font-bold text-[#456b3d]">{order.status.replaceAll("_", " ")}</p>
              <p>Order total: ₹{order.total}</p>
              <p>ETA: {order.eta_minutes} min from placement</p>
              <p className="break-all text-xs text-[#77756d]">{order.order_id}</p>
            </div>
          )}
        </section>
      </aside>
    </div>
  );
}
