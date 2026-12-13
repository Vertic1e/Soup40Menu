/**
 * Idempotent DDL, split so ordering can be added to an existing deployment
 * without creating empty menu tables (which would hide the built-in sample
 * menu before the owner runs setup).
 */
export const MENU_SCHEMA_SQL = `
create table if not exists restaurant_info (
  id serial primary key,
  name text not null,
  subtitle text,
  phone text,
  telegram_url text,
  location_url text,
  wifi_password text,
  logo_url text,
  footer_note text,
  discount_percent integer not null default 7,
  receipt_width integer not null default 80,
  updated_at timestamp default now()
);

-- upgrade path for databases created before branding existed
alter table restaurant_info add column if not exists logo_url text;
alter table restaurant_info add column if not exists footer_note text;

create table if not exists menu_options (
  id serial primary key,
  name text not null,
  icon text not null default '🍽️',
  image_url text,
  sort_order integer not null default 0,
  created_at timestamp default now()
);

create table if not exists categories (
  id serial primary key,
  name text not null,
  icon text not null default '🍽️',
  hidden boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamp default now()
);

create table if not exists category_options (
  category_id integer not null references categories(id) on delete cascade,
  option_id integer not null references menu_options(id) on delete cascade,
  primary key (category_id, option_id)
);

create table if not exists menu_items (
  id serial primary key,
  category_id integer not null references categories(id) on delete cascade,
  name text not null,
  description text,
  price text,
  image_url text,
  available boolean not null default true,
  hidden boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamp default now()
);

-- dishes a customer must add before the rest of the menu opens for an option
create table if not exists option_required_items (
  option_id integer not null references menu_options(id) on delete cascade,
  menu_item_id integer not null references menu_items(id) on delete cascade,
  primary key (option_id, menu_item_id)
);`;

export const ORDER_SCHEMA_SQL = `create table if not exists restaurant_tables (
  id serial primary key,
  number text not null unique,
  token text not null unique,
  sort_order integer not null default 0,
  created_at timestamp default now()
);

create table if not exists orders (
  id serial primary key,
  table_id integer not null references restaurant_tables(id) on delete cascade,
  status text not null default 'open',
  customer_token text,
  note text,
  total_cents integer not null default 0,
  exchange_rate integer not null default 4000,
  created_at timestamp default now(),
  updated_at timestamp default now(),
  served_at timestamp,
  paid_at timestamp,
  paid_currency text,
  paid_amount_cents integer,
  discount_percent integer not null default 0,
  discount_cents integer not null default 0
);

create table if not exists order_items (
  id serial primary key,
  order_id integer not null references orders(id) on delete cascade,
  menu_item_id integer,
  name text not null,
  unit_price_cents integer not null default 0,
  quantity integer not null default 1,
  note text,
  source text not null default 'customer',
  served_at timestamp,
  created_at timestamp default now()
);

create index if not exists orders_status_idx on orders (status);
create index if not exists orders_table_idx on orders (table_id);
create index if not exists order_items_order_idx on order_items (order_id);
`;

/**
 * Column upgrades for databases created by an older version. Guarded so it is a
 * no-op when the menu tables do not exist yet (fresh deploy).
 */
export const UPGRADE_SQL = `
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'restaurant_info') then
    alter table restaurant_info add column if not exists logo_url text;
    alter table restaurant_info add column if not exists footer_note text;
    alter table restaurant_info add column if not exists discount_percent integer not null default 7;
    alter table restaurant_info add column if not exists receipt_width integer not null default 80;
  end if;

  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'menu_items') then
    alter table menu_items add column if not exists hidden boolean not null default false;
  end if;

  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'categories') then
    alter table categories add column if not exists hidden boolean not null default false;

    create table if not exists menu_options (
      id serial primary key,
      name text not null,
      icon text not null default '🍽️',
      image_url text,
      sort_order integer not null default 0,
      created_at timestamp default now()
    );
    alter table menu_options add column if not exists image_url text;

    create table if not exists category_options (
      category_id integer not null references categories(id) on delete cascade,
      option_id integer not null references menu_options(id) on delete cascade,
      primary key (category_id, option_id)
    );

    -- Fold the old one-option-per-category column into the join table, then drop it.
    if exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'categories' and column_name = 'option_id'
    ) then
      insert into category_options (category_id, option_id)
      select id, option_id from categories where option_id is not null
      on conflict do nothing;
      alter table categories drop column option_id;
    end if;
  end if;

  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'orders') then
    alter table orders add column if not exists discount_percent integer not null default 0;
    alter table orders add column if not exists discount_cents integer not null default 0;
  end if;

  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'order_items') then
    alter table order_items add column if not exists source text not null default 'customer';
    alter table order_items add column if not exists served_at timestamp;
    -- the dining option ("Dine in", "Takeaway"…) the guest picked for this line
    alter table order_items add column if not exists option_id integer;
    alter table order_items add column if not exists option_name text;
  end if;

  -- "start with one of these" dishes per dining option
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'menu_options')
     and exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'menu_items') then
    create table if not exists option_required_items (
      option_id integer not null references menu_options(id) on delete cascade,
      menu_item_id integer not null references menu_items(id) on delete cascade,
      primary key (option_id, menu_item_id)
    );
  end if;
end $$;
`;

export const SCHEMA_SQL = MENU_SCHEMA_SQL + "\n" + ORDER_SCHEMA_SQL;
