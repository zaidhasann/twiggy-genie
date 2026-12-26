create extension if not exists pgcrypto;

create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  password_hash text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  user_id uuid primary key references public.users(id) on delete cascade,
  city text not null,
  address text not null default '',
  lat double precision not null,
  lng double precision not null,
  diet text not null check (diet in ('veg', 'jain', 'eggetarian', 'nonveg')),
  allergens text[] not null default '{}',
  budget integer check (budget is null or budget >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.restaurants (
  id text primary key,
  name text not null,
  city text not null,
  cuisine text not null,
  description text not null,
  lat double precision not null,
  lng double precision not null,
  rating double precision not null check (rating between 0 and 5),
  open_hours text not null,
  is_open boolean not null,
  price_band smallint not null check (price_band between 1 and 4)
);

create table if not exists public.dishes (
  id text primary key,
  restaurant_id text not null references public.restaurants(id) on delete cascade,
  name text not null,
  veg_type text not null check (veg_type in ('veg', 'egg', 'nonveg')),
  jain_friendly boolean not null,
  spice_level smallint not null check (spice_level between 0 and 5),
  allergens text[] not null default '{}',
  price integer not null check (price >= 0),
  prep_minutes smallint not null check (prep_minutes >= 0),
  rating double precision not null check (rating between 0 and 5)
);

alter table public.dishes
  drop constraint if exists dishes_spice_level_check;
alter table public.dishes
  add constraint dishes_spice_level_check check (spice_level between 0 and 5);

create table if not exists public.carts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.cart_items (
  id uuid primary key default gen_random_uuid(),
  cart_id uuid not null references public.carts(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  dish_id text not null references public.dishes(id),
  quantity integer not null check (quantity between 1 and 99),
  created_at timestamptz not null default now(),
  unique (cart_id, dish_id)
);

create table if not exists public.previews (
  confirmation_id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  cart_id uuid not null references public.carts(id) on delete cascade,
  cart_hash text not null,
  address_hash text not null,
  total integer not null check (total >= 0),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  cart_id uuid not null references public.carts(id),
  items jsonb not null,
  total integer not null check (total >= 0),
  city text not null,
  address text not null,
  lat double precision not null,
  lng double precision not null,
  status text not null default 'PLACED'
    check (status in ('PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED')),
  placed_at timestamptz not null default now(),
  cancelled_at timestamptz
);

create index if not exists dishes_restaurant_id_idx on public.dishes(restaurant_id);
create index if not exists restaurants_city_idx on public.restaurants(city);
create index if not exists cart_items_user_id_idx on public.cart_items(user_id);
create index if not exists previews_user_cart_expiry_idx on public.previews(user_id, cart_id, expires_at);
create index if not exists orders_user_placed_at_idx on public.orders(user_id, placed_at desc);

alter table public.users enable row level security;
alter table public.profiles enable row level security;
alter table public.restaurants enable row level security;
alter table public.dishes enable row level security;
alter table public.carts enable row level security;
alter table public.cart_items enable row level security;
alter table public.previews enable row level security;
alter table public.orders enable row level security;

-- Access is through trusted server routes using the service role. Never expose that key to clients.
grant usage on schema public to service_role;
grant all privileges on table
  public.users,
  public.profiles,
  public.restaurants,
  public.dishes,
  public.carts,
  public.cart_items,
  public.previews,
  public.orders
to service_role;
