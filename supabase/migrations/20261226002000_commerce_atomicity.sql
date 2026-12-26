alter table public.carts
  add column if not exists version integer not null default 0;

alter table public.previews
  add column if not exists cart_version integer not null default 0;

alter table public.orders
  add column if not exists restaurant_id text references public.restaurants(id),
  add column if not exists prep_minutes integer not null default 0,
  add column if not exists eta_minutes integer not null default 0;

create or replace function public.bump_cart_version()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    update public.carts set version = version + 1 where id = old.cart_id;
    return old;
  end if;

  update public.carts set version = version + 1 where id = new.cart_id;
  return new;
end;
$$;

drop trigger if exists cart_items_bump_version on public.cart_items;
create trigger cart_items_bump_version
after insert or update or delete on public.cart_items
for each row execute function public.bump_cart_version();

create or replace function public.consume_order_preview(
  p_confirmation_id uuid,
  p_user_id uuid,
  p_cart_id uuid,
  p_cart_version integer,
  p_cart_hash text,
  p_address_hash text,
  p_total integer,
  p_items jsonb,
  p_city text,
  p_address text,
  p_lat double precision,
  p_lng double precision,
  p_restaurant_id text,
  p_prep_minutes integer,
  p_eta_minutes integer,
  p_confirm_high_value boolean
)
returns table(order_id uuid, status text, total integer, placed_at timestamptz, eta_minutes integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_preview public.previews%rowtype;
  v_cart_version integer;
  v_order_id uuid;
  v_placed_at timestamptz;
begin
  select * into v_preview
  from public.previews
  where confirmation_id = p_confirmation_id
    and user_id = p_user_id
    and cart_id = p_cart_id
  for update;

  if not found or v_preview.consumed_at is not null or v_preview.expires_at <= now() then
    raise exception 'PREVIEW_INVALID_OR_EXPIRED';
  end if;

  select version into v_cart_version
  from public.carts
  where id = p_cart_id and user_id = p_user_id
  for update;

  if not found
    or v_cart_version <> p_cart_version
    or v_preview.cart_version <> p_cart_version
    or v_preview.cart_hash <> p_cart_hash
    or v_preview.address_hash <> p_address_hash
    or v_preview.total <> p_total
  then
    raise exception 'PREVIEW_CONTENT_CHANGED';
  end if;

  if p_total > 2000 and not p_confirm_high_value then
    raise exception 'HIGH_VALUE_CONFIRMATION_REQUIRED';
  end if;

  update public.previews
  set consumed_at = now()
  where confirmation_id = p_confirmation_id;

  insert into public.orders as new_order (
    user_id, cart_id, items, total, city, address, lat, lng,
    restaurant_id, prep_minutes, eta_minutes
  )
  values (
    p_user_id, p_cart_id, p_items, p_total, p_city, p_address, p_lat, p_lng,
    p_restaurant_id, p_prep_minutes, p_eta_minutes
  )
  returning new_order.id, new_order.placed_at into v_order_id, v_placed_at;

  delete from public.cart_items
  where cart_id = p_cart_id and user_id = p_user_id;

  return query
  select v_order_id, 'PLACED'::text, p_total, v_placed_at, p_eta_minutes;
end;
$$;

revoke all on function public.consume_order_preview(
  uuid, uuid, uuid, integer, text, text, integer, jsonb, text, text,
  double precision, double precision, text, integer, integer, boolean
) from public, anon, authenticated;

grant execute on function public.consume_order_preview(
  uuid, uuid, uuid, integer, text, text, integer, jsonb, text, text,
  double precision, double precision, text, integer, integer, boolean
) to service_role;
