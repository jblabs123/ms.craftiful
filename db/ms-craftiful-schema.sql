-- =====================================================================
-- Ms. Craftiful Pins & Stickers — Supabase (PostgreSQL 15+) schema
-- Enums, 10 tables, triggers, tracking-number generator, views,
-- order-creation function, storage buckets, RLS and seed data.
--
-- Run once in the Supabase SQL editor (or psql) on an empty project.
-- BEFORE RUNNING: replace 'change-this-code' at the bottom with the
-- owner's private code.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------
create type order_status as enum
  ('pending', 'approved', 'in_production', 'ready_to_claim', 'claimed', 'rejected');

create type payment_status as enum ('unpaid', 'submitted', 'invalid', 'verified');

create type product_type as enum ('sticker', 'pin');

create type design_scope as enum ('sticker', 'pin', 'both');

create type message_sender as enum ('buyer', 'owner');

create type notification_type as enum ('new_order', 'payment_proof', 'new_message');

-- ---------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------
create or replace function set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- MC-XXXX-XXXX from a 32-character alphabet (no 0/O/1/I): 32^8 ≈ 1.1 trillion.
create or replace function generate_tracking_number() returns text
language plpgsql volatile as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea;
  result text;
  i int;
begin
  loop
    bytes := gen_random_bytes(8);
    result := 'MC-';
    for i in 0..7 loop
      if i = 4 then result := result || '-'; end if;
      result := result || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
    end loop;
    exit when not exists (select 1 from orders where tracking_number = result);
  end loop;
  return result;
end $$;

-- ---------------------------------------------------------------------
-- Catalog tables
-- ---------------------------------------------------------------------
create table sticker_sets (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique check (code ~ '^[A-Z]$'),
  size_label  text not null,
  pieces      int  not null check (pieces > 0),
  common_use  text,
  price       numeric(10,2) not null check (price >= 0),
  is_active   boolean not null default true,
  sort_order  int not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table pin_options (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  size_label  text not null,
  pieces      int  not null default 1 check (pieces > 0),
  price       numeric(10,2) not null check (price >= 0),
  is_active   boolean not null default true,
  sort_order  int not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table designs (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (length(trim(title)) > 0),
  category    text,
  scope       design_scope not null default 'both',
  image_path  text not null,            -- path inside bucket design-catalog
  is_active   boolean not null default true,  -- false = hidden from buyers
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Orders
-- ---------------------------------------------------------------------
create table orders (
  id                      uuid primary key default gen_random_uuid(),
  tracking_number         text not null unique default generate_tracking_number()
                            check (tracking_number ~ '^MC-[A-Z2-9]{4}-[A-Z2-9]{4}$'),
  customer_name           text not null check (length(trim(customer_name)) > 0),
  customer_email          text not null check (customer_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  customer_phone          text not null check (customer_phone ~ '^09[0-9]{9}$'),
  status                  order_status not null default 'pending',
  payment_status          payment_status not null default 'unpaid',
  payment_ref_no          text,
  payment_proof_path      text,          -- path inside bucket payment-proofs
  payment_invalid_reason  text,
  rejection_reason        text,
  total                   numeric(10,2) not null default 0 check (total >= 0),
  created_at              timestamptz not null default now(),
  approved_at             timestamptz,
  payment_submitted_at    timestamptz,
  in_production_at        timestamptz,
  ready_at                timestamptz,
  claimed_at              timestamptz,
  rejected_at             timestamptz,
  updated_at              timestamptz not null default now()
);

create index orders_status_idx on orders (status, created_at desc);

create table order_items (
  id                    uuid primary key default gen_random_uuid(),
  order_id              uuid not null references orders(id) on delete cascade,
  product               product_type not null,
  design_id             uuid references designs(id) on delete set null,
  design_title          text,            -- snapshot of catalog design title
  design_image_path     text,            -- snapshot of catalog image path
  uploaded_design_path  text,            -- path inside bucket buyer-designs
  sticker_set_id        uuid references sticker_sets(id),
  pin_option_id         uuid references pin_options(id),
  option_label          text not null,   -- snapshot, e.g. 'Set A · 1.5" x 1.5" · 20 pcs'
  unit_price            numeric(10,2) not null check (unit_price >= 0),
  quantity              int not null check (quantity between 1 and 1000),
  line_total            numeric(10,2) not null check (line_total >= 0),
  note                  text check (note is null or length(note) <= 500),
  created_at            timestamptz not null default now(),
  constraint order_items_option_matches_product check (
    (product = 'sticker' and sticker_set_id is not null and pin_option_id is null) or
    (product = 'pin'     and pin_option_id  is not null and sticker_set_id is null)
  ),
  constraint order_items_has_design check (
    (uploaded_design_path is not null) <> (design_image_path is not null)
  ),
  constraint order_items_line_total check (line_total = unit_price * quantity)
);

create index order_items_order_idx on order_items (order_id);

create table order_status_history (
  id           bigint generated always as identity primary key,
  order_id     uuid not null references orders(id) on delete cascade,
  from_status  order_status,
  to_status    order_status not null,
  changed_by   text not null default 'owner' check (changed_by in ('buyer', 'owner', 'system')),
  note         text,
  created_at   timestamptz not null default now()
);

create index order_status_history_order_idx on order_status_history (order_id, created_at);

create table messages (
  id               uuid primary key default gen_random_uuid(),
  order_id         uuid not null references orders(id) on delete cascade,
  sender           message_sender not null,
  body             text check (body is null or length(body) <= 2000),
  attachment_path  text,               -- path inside bucket chat-files
  read_at          timestamptz,
  created_at       timestamptz not null default now(),
  constraint messages_not_empty check (
    (body is not null and length(trim(body)) > 0) or attachment_path is not null
  )
);

create index messages_order_idx on messages (order_id, created_at);

create table notifications (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid references orders(id) on delete cascade,
  type        notification_type not null,
  title       text not null,
  body        text,
  is_read     boolean not null default false,
  created_at  timestamptz not null default now()
);

create index notifications_created_idx on notifications (created_at desc);

-- ---------------------------------------------------------------------
-- Owner-only tables
-- ---------------------------------------------------------------------
create table owner_settings (
  id               int primary key default 1 check (id = 1),  -- exactly one row
  code_hash        text not null,       -- bcrypt hash of the private code
  session_version  int  not null default 1,  -- bump to log out every device
  payment_qr_path  text,                -- path inside bucket owner-assets
  payment_method   text,                -- e.g. 'GCash'
  account_name     text,
  account_number   text,
  contact_email    text,
  contact_phone    text,
  updated_at       timestamptz not null default now()
);

create table owner_devices (
  id            uuid primary key default gen_random_uuid(),
  push_token    text not null unique,
  platform      text not null check (platform in ('android', 'ios', 'web')),
  last_seen_at  timestamptz not null default now(),
  created_at    timestamptz not null default now()
);

-- updated_at triggers
create trigger sticker_sets_updated_at   before update on sticker_sets   for each row execute function set_updated_at();
create trigger pin_options_updated_at    before update on pin_options    for each row execute function set_updated_at();
create trigger designs_updated_at        before update on designs        for each row execute function set_updated_at();
create trigger orders_updated_at         before update on orders         for each row execute function set_updated_at();
create trigger owner_settings_updated_at before update on owner_settings for each row execute function set_updated_at();

-- ---------------------------------------------------------------------
-- Status rules (enforced even if the API has a bug)
-- ---------------------------------------------------------------------
create or replace function orders_enforce_rules() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'pending' or new.payment_status <> 'unpaid' then
      raise exception 'New orders must start as pending / unpaid';
    end if;
    return new;
  end if;

  -- Identity and contact details are frozen after checkout.
  if new.tracking_number <> old.tracking_number or new.created_at <> old.created_at then
    raise exception 'tracking_number and created_at cannot change';
  end if;

  -- Payment fields may only change while the order is Approved
  -- (or at the moment it moves Approved -> In production).
  if (new.payment_status, new.payment_ref_no, new.payment_proof_path)
       is distinct from (old.payment_status, old.payment_ref_no, old.payment_proof_path)
     and old.status <> 'approved' then
    raise exception 'Payment can only change while the order is approved (current: %)', old.status;
  end if;

  if new.payment_status = 'submitted' and old.payment_status is distinct from 'submitted' then
    if new.payment_proof_path is null or coalesce(trim(new.payment_ref_no), '') = '' then
      raise exception 'Payment proof and reference number are required';
    end if;
    new.payment_submitted_at := now();
    new.payment_invalid_reason := null;
  end if;

  if new.payment_status = 'invalid' and old.payment_status is distinct from 'invalid' then
    if old.payment_status <> 'submitted' then
      raise exception 'Only submitted payment proof can be marked invalid';
    end if;
    if coalesce(trim(new.payment_invalid_reason), '') = '' then
      raise exception 'A reason is required when marking payment proof invalid';
    end if;
  end if;

  if new.payment_status = 'verified' and old.payment_status <> 'verified'
     and not (old.status = 'approved' and new.status = 'in_production') then
    raise exception 'Payment is verified only by moving the order to in production';
  end if;

  if new.status is distinct from old.status then
    if not (
      (old.status = 'pending'        and new.status in ('approved', 'rejected')) or
      (old.status = 'approved'       and new.status = 'in_production') or
      (old.status = 'in_production'  and new.status = 'ready_to_claim') or
      (old.status = 'ready_to_claim' and new.status = 'claimed')
    ) then
      raise exception 'Invalid status change: % -> %', old.status, new.status;
    end if;

    case new.status
      when 'approved' then
        new.approved_at := now();
      when 'rejected' then
        if coalesce(trim(new.rejection_reason), '') = '' then
          raise exception 'A reason is required to reject an order';
        end if;
        new.rejected_at := now();
      when 'in_production' then
        if old.payment_status <> 'submitted' or old.payment_proof_path is null then
          raise exception 'Production cannot start until the buyer has uploaded payment proof';
        end if;
        new.payment_status := 'verified';
        new.in_production_at := now();
      when 'ready_to_claim' then
        new.ready_at := now();
      when 'claimed' then
        new.claimed_at := now();
      else null;
    end case;
  end if;

  return new;
end $$;

create trigger orders_enforce_rules
  before insert or update on orders
  for each row execute function orders_enforce_rules();

-- History + owner notifications
create or replace function orders_after_change() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    insert into order_status_history (order_id, from_status, to_status, changed_by, note)
    values (new.id, null, new.status, 'buyer', 'Order placed');

    insert into notifications (order_id, type, title, body)
    values (new.id, 'new_order', 'New order ' || new.tracking_number,
            new.customer_name || ' placed an order (PHP ' || to_char(new.total, 'FM999,999,990.00') || ')');
    return new;
  end if;

  if new.status is distinct from old.status then
    insert into order_status_history (order_id, from_status, to_status, changed_by, note)
    values (new.id, old.status, new.status, 'owner',
            case when new.status = 'rejected' then new.rejection_reason end);
  end if;

  if new.payment_status = 'submitted' and old.payment_status is distinct from 'submitted' then
    insert into notifications (order_id, type, title, body)
    values (new.id, 'payment_proof', 'Payment proof for ' || new.tracking_number,
            new.customer_name || ' uploaded payment proof (ref. ' || new.payment_ref_no || ')');
  end if;

  return new;
end $$;

-- The insert trigger fires after order_items exist only when the order is created
-- through create_order(); the total in the notification therefore comes from there.
create trigger orders_after_change
  after insert or update on orders
  for each row execute function orders_after_change();

create or replace function messages_after_insert() returns trigger
language plpgsql as $$
declare
  o orders%rowtype;
begin
  if new.sender = 'buyer' then
    select * into o from orders where id = new.order_id;
    insert into notifications (order_id, type, title, body)
    values (new.order_id, 'new_message', 'Message from ' || o.customer_name,
            coalesce(left(new.body, 140), 'Sent an attachment'));
  end if;
  return new;
end $$;

create trigger messages_after_insert
  after insert on messages
  for each row execute function messages_after_insert();

-- Order items are frozen once written (prices never change on old orders).
create or replace function order_items_frozen() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' and (
       new.order_id, new.product, new.sticker_set_id, new.pin_option_id,
       new.option_label, new.unit_price, new.quantity, new.line_total,
       new.uploaded_design_path, new.design_image_path
     ) is distinct from (
       old.order_id, old.product, old.sticker_set_id, old.pin_option_id,
       old.option_label, old.unit_price, old.quantity, old.line_total,
       old.uploaded_design_path, old.design_image_path
     ) then
    raise exception 'Order items cannot be changed after checkout';
  end if;
  return new;
end $$;

create trigger order_items_frozen
  before update on order_items
  for each row execute function order_items_frozen();

-- ---------------------------------------------------------------------
-- create_order(): one transaction, prices loaded from the database.
--
-- p_customer: {"name": "...", "email": "...", "phone": "09XXXXXXXXX"}
-- p_items:    [{"product": "sticker"|"pin",
--               "design_id": uuid | null,
--               "uploaded_design_path": text | null,
--               "sticker_set_id": uuid | null,
--               "pin_option_id": uuid | null,
--               "quantity": int,
--               "note": text | null}, ...]
-- Any price sent by a client is ignored.
-- ---------------------------------------------------------------------
create or replace function create_order(p_customer jsonb, p_items jsonb)
returns table (order_id uuid, tracking_number text, total numeric)
language plpgsql as $$
declare
  v_order   orders%rowtype;
  v_item    jsonb;
  v_product product_type;
  v_qty     int;
  v_design  designs%rowtype;
  v_set     sticker_sets%rowtype;
  v_pin     pin_options%rowtype;
  v_label   text;
  v_price   numeric(10,2);
  v_upload  text;
  v_total   numeric(10,2) := 0;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'The cart is empty';
  end if;
  if jsonb_array_length(p_items) > 50 then
    raise exception 'Too many items in one order (max 50)';
  end if;

  -- Insert with total 0 first; the new_order notification is written by the
  -- trigger, then corrected below once the real total is known.
  insert into orders (customer_name, customer_email, customer_phone)
  values (trim(p_customer->>'name'), lower(trim(p_customer->>'email')),
          regexp_replace(p_customer->>'phone', '[^0-9]', '', 'g'))
  returning * into v_order;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_product := (v_item->>'product')::product_type;
    v_qty     := (v_item->>'quantity')::int;
    v_upload  := nullif(v_item->>'uploaded_design_path', '');
    v_design  := null;

    if v_qty is null or v_qty < 1 or v_qty > 1000 then
      raise exception 'Quantity must be between 1 and 1000';
    end if;

    if (v_upload is null) = (nullif(v_item->>'design_id', '') is null) then
      raise exception 'Each item needs exactly one design: an upload or a catalog design';
    end if;

    if v_upload is null then
      select * into v_design from designs
       where id = (v_item->>'design_id')::uuid and is_active
         and (scope = 'both' or scope::text = v_product::text);
      if not found then
        raise exception 'Design is not available for %', v_product;
      end if;
    end if;

    if v_product = 'sticker' then
      select * into v_set from sticker_sets
       where id = (v_item->>'sticker_set_id')::uuid and is_active;
      if not found then raise exception 'Sticker set is not available'; end if;
      v_price := v_set.price;
      v_label := 'Set ' || v_set.code || ' · ' || v_set.size_label || ' · ' || v_set.pieces || ' pcs';
    else
      select * into v_pin from pin_options
       where id = (v_item->>'pin_option_id')::uuid and is_active;
      if not found then raise exception 'Pin option is not available'; end if;
      v_price := v_pin.price;
      v_label := v_pin.name || ' · ' || v_pin.size_label;
    end if;

    insert into order_items (order_id, product, design_id, design_title, design_image_path,
                             uploaded_design_path, sticker_set_id, pin_option_id,
                             option_label, unit_price, quantity, line_total, note)
    values (v_order.id, v_product, v_design.id, v_design.title, v_design.image_path,
            v_upload,
            case when v_product = 'sticker' then v_set.id end,
            case when v_product = 'pin' then v_pin.id end,
            v_label, v_price, v_qty, v_price * v_qty,
            nullif(trim(v_item->>'note'), ''));

    v_total := v_total + v_price * v_qty;
  end loop;

  update orders set total = v_total where id = v_order.id;
  update notifications
     set body = v_order.customer_name || ' placed an order (PHP ' || to_char(v_total, 'FM999,999,990.00') || ')'
   where notifications.order_id = v_order.id and type = 'new_order';

  return query select v_order.id, v_order.tracking_number, v_total;
end $$;

-- ---------------------------------------------------------------------
-- Views (security_invoker so RLS still applies to non-service roles)
-- ---------------------------------------------------------------------
create view order_status_summary with (security_invoker = true) as
select s.status, count(o.id)::int as count
from unnest(enum_range(null::order_status)) as s(status)
left join orders o on o.status = s.status
group by s.status
order by array_position(enum_range(null::order_status), s.status);

create view conversation_summary with (security_invoker = true) as
select o.id as order_id,
       o.tracking_number,
       o.customer_name,
       o.status,
       last_msg.body        as last_body,
       last_msg.sender      as last_sender,
       last_msg.created_at  as last_message_at,
       (select count(*)::int from messages m
         where m.order_id = o.id and m.sender = 'buyer' and m.read_at is null) as unread_count
from orders o
join lateral (
  select body, sender, created_at from messages m
   where m.order_id = o.id order by created_at desc limit 1
) last_msg on true;

-- ---------------------------------------------------------------------
-- Row Level Security: on for every table, no policies.
-- The public (anon) key reads nothing; only the API's service-role key works.
-- ---------------------------------------------------------------------
alter table sticker_sets         enable row level security;
alter table pin_options          enable row level security;
alter table designs              enable row level security;
alter table orders               enable row level security;
alter table order_items          enable row level security;
alter table order_status_history enable row level security;
alter table messages             enable row level security;
alter table notifications        enable row level security;
alter table owner_settings       enable row level security;
alter table owner_devices        enable row level security;

-- Functions must not be callable through the public REST endpoint.
revoke execute on function create_order(jsonb, jsonb) from public;
revoke execute on function generate_tracking_number() from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke execute on function create_order(jsonb, jsonb) from anon, authenticated';
    execute 'revoke execute on function generate_tracking_number() from anon, authenticated';
    execute 'revoke all on order_status_summary, conversation_summary from anon, authenticated';
    execute 'grant execute on function create_order(jsonb, jsonb) to service_role';
    execute 'grant execute on function generate_tracking_number() to service_role';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Storage buckets (Supabase only; skipped on plain PostgreSQL)
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from information_schema.tables
             where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
      ('design-catalog', 'design-catalog', true,  10485760, array['image/png','image/jpeg','image/webp']),
      ('owner-assets',   'owner-assets',   false, 10485760, array['image/png','image/jpeg','image/webp']),
      ('buyer-designs',  'buyer-designs',  false, 10485760, array['image/png','image/jpeg','image/webp','application/pdf']),
      ('payment-proofs', 'payment-proofs', false, 10485760, array['image/png','image/jpeg','image/webp','application/pdf']),
      ('chat-files',     'chat-files',     false, 10485760, array['image/png','image/jpeg','image/webp','application/pdf'])
    on conflict (id) do nothing;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Seed data
-- ---------------------------------------------------------------------
insert into sticker_sets (code, size_label, pieces, common_use, price, sort_order) values
  ('A', '1.5" x 1.5"', 20, 'Mini / Logo / Phone case',      50.00, 1),
  ('B', '2.0" x 2.0"', 12, 'Standard / Planner / Souvenir', 50.00, 2),
  ('C', '2.5" x 2.5"',  8, 'Medium / Tumbler / Flask',      40.00, 3),
  ('D', '3.0" x 3.0"',  6, 'Large / Laptop / Notebook',     40.00, 4),
  ('E', '4.0" x 4.0"',  4, 'Extra large / Helmet / Motor',  70.00, 5);

insert into pin_options (name, size_label, pieces, price, sort_order) values
  ('Button pin', '37 mm (1.46")', 1, 30.00, 1);

-- >>> Replace change-this-code with the owner's private code before running. <<<
insert into owner_settings (id, code_hash, payment_method)
values (1, crypt('change-this-code', gen_salt('bf', 10)), 'GCash');
