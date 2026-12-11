-- Baseline schema for engine-a, generated from the JPA entities (Hibernate schema
-- generation, PostgreSQL dialect) on 2026-12-11. From now on, change the schema only
-- with new migrations (V2__..., V3__...): never edit this file once it has run anywhere.
-- Hibernate runs with ddl-auto=validate and refuses to start if entities and tables differ.

create schema if not exists catalog_schema;

create schema if not exists inventory_schema;

create schema if not exists oms_schema;

create schema if not exists pim_schema;

create schema if not exists shared_schema;

create table catalog_schema.catalog_products (
    badge_stock_limit boolean not null,
    channel_marketplace boolean not null,
    channel_web boolean not null,
    channel_whatsapp boolean not null,
    featured_homepage boolean not null,
    include_in_sponsored_search boolean not null,
    stock_limit_threshold integer not null,
    visibility_score numeric(4,2),
    auto_unpublish_at timestamp(6),
    created_at timestamp(6) not null,
    scheduled_at timestamp(6),
    updated_at timestamp(6),
    category_id uuid not null,
    id uuid not null,
    masked_reason varchar(30) check ((masked_reason in ('AUTO_STOCK_ZERO','MANUAL','DISCONTINUED','PRICE_ZERO','OCR_DRAFT','NEGATIVE_STOCK','AUTO_UNPUBLISH_EXPIRED'))),
    publication_status varchar(30) not null check ((publication_status in ('DRAFT','PUBLISHED','MASKED_AUTO','MASKED_MANUAL','SCHEDULED','DISCONTINUED'))),
    sku_code varchar(50) not null,
    tenant_id varchar(50) not null,
    active_rules_json varchar(500),
    primary key (id),
    constraint uk_catprod_tenant_sku unique (tenant_id, sku_code)
);

create table catalog_schema.categories (
    is_active boolean not null,
    position integer not null,
    created_at timestamp(6) not null,
    updated_at timestamp(6),
    id uuid not null,
    parent_id uuid,
    code varchar(50) not null,
    tenant_id varchar(50) not null,
    tva_category_code varchar(50),
    meta_title_ar varchar(60),
    meta_title_fr varchar(60),
    created_by varchar(100) not null,
    name_ar varchar(255),
    name_fr varchar(255) not null,
    slug_ar varchar(255),
    slug_fr varchar(255) not null,
    channel_config jsonb,
    primary key (id),
    constraint uk_cat_tenant_code unique (tenant_id, code),
    constraint uk_cat_slug_fr unique (tenant_id, slug_fr),
    constraint uk_cat_slug_ar unique (tenant_id, slug_ar)
);

create table catalog_schema.sales_channels (
    auto_mask_on_zero_stock boolean not null,
    auto_republish_on_stock boolean not null,
    exclude_negative_stock boolean not null,
    exclude_ocr_draft boolean not null,
    exclude_variants_individual boolean not null,
    exclude_zero_price boolean not null,
    is_active boolean not null,
    last_sync_error_count integer,
    last_sync_product_count integer,
    max_price_dzd integer,
    min_price_dzd integer,
    sync_frequency_minutes integer not null,
    created_at timestamp(6) not null,
    last_sync_at timestamp(6),
    updated_at timestamp(6),
    version bigint,
    id uuid not null,
    channel_type varchar(20) not null check ((channel_type in ('WEB','WHATSAPP','MARKETPLACE'))),
    tenant_id varchar(50) not null,
    catalog_id varchar(100),
    opensearch_index varchar(100),
    welcome_message_ar TEXT,
    welcome_message_fr TEXT,
    primary key (id),
    constraint uk_channel_tenant_type unique (tenant_id, channel_type)
);

create table inventory_schema.fifo_layers (
    initial_quantity integer not null,
    layer_number integer not null,
    remaining_quantity integer not null,
    unit_cost numeric(15,4) not null,
    created_at timestamp(6) with time zone not null,
    depleted_at timestamp(6) with time zone,
    reception_date timestamp(6) with time zone not null,
    status varchar(20) not null check ((status in ('ACTIVE','DEPLETED'))),
    layer_id varchar(36) not null,
    stock_record_id varchar(36) not null,
    purchase_order_ref varchar(50),
    sku_code varchar(50) not null,
    supplier_code varchar(50),
    tenant_id varchar(50) not null,
    primary key (layer_id)
);

create table inventory_schema.reservations (
    quantity integer not null,
    created_at timestamp(6) with time zone not null,
    expires_at timestamp(6) with time zone,
    released_at timestamp(6) with time zone,
    upgraded_at timestamp(6) with time zone,
    version bigint not null,
    reservation_type varchar(10) not null check ((reservation_type in ('SOFT','HARD'))),
    status varchar(20) not null check ((status in ('ACTIVE','UPGRADED','RELEASED','EXPIRED','SHIPPED'))),
    oms_status varchar(30),
    reservation_id varchar(36) not null,
    stock_record_id varchar(36) not null,
    order_id varchar(50) not null,
    sku_code varchar(50) not null,
    tenant_id varchar(50) not null,
    client_ref varchar(100),
    created_by varchar(100) not null,
    primary key (reservation_id)
);

create table inventory_schema.return_inspections (
    quantity integer not null,
    created_at timestamp(6) with time zone not null,
    inspected_at timestamp(6) with time zone,
    return_date timestamp(6) with time zone not null,
    version bigint not null,
    disposition varchar(20) check ((disposition in ('RESTOCK','LOSS','SUPPLIER_RETURN'))),
    inspection_status varchar(20) not null check ((inspection_status in ('PENDING','APPROVED','REJECTED'))),
    product_condition varchar(20) not null check ((product_condition in ('NEW','USED','DAMAGED'))),
    fifo_layer_id varchar(36),
    inspection_id varchar(36) not null,
    stock_record_id varchar(36) not null,
    order_id varchar(50) not null,
    return_reason varchar(50) not null check ((return_reason in ('WRONG_SIZE','DEFECTIVE','CHANGED_MIND','DAMAGED_IN_TRANSIT'))),
    sku_code varchar(50) not null,
    tenant_id varchar(50) not null,
    created_by varchar(100) not null,
    customer_ref varchar(100),
    inspector_id varchar(100),
    rejection_reason TEXT,
    primary key (inspection_id)
);

create table inventory_schema.stock_alerts (
    is_active boolean not null,
    suggested_quantity integer,
    supplier_lead_days integer,
    resolved_at timestamp(6) with time zone,
    triggered_at timestamp(6) with time zone not null,
    severity varchar(10) not null check ((severity in ('INFO','WARNING','CRITICAL'))),
    alert_type varchar(30) not null check ((alert_type in ('BELOW_THRESHOLD','OUT_OF_STOCK','STALE_SOFT_RESERVE'))),
    alert_id varchar(36) not null,
    stock_record_id varchar(36) not null,
    sku_code varchar(50) not null,
    supplier_code varchar(50),
    tenant_id varchar(50) not null,
    resolved_by varchar(100),
    message TEXT not null,
    primary key (alert_id)
);

create table inventory_schema.stock_movements (
    quantity_after integer not null,
    quantity_before integer not null,
    quantity_change integer not null,
    total_cost numeric(15,2),
    unit_cost numeric(15,4),
    performed_at timestamp(6) with time zone not null,
    movement_type varchar(30) not null check ((movement_type in ('RECEPTION','SOFT_RESERVE','HARD_RESERVE','RESERVE_RELEASE','SOFT_TO_HARD_UPGRADE','EXPEDITION','RETURN_QUARANTINE','RETURN_APPROVED','RETURN_REJECTED','ADJUSTMENT_IN','ADJUSTMENT_OUT'))),
    reference_type varchar(30),
    fifo_layer_id varchar(36),
    movement_id varchar(36) not null,
    stock_record_id varchar(36) not null,
    reference_id varchar(50),
    sku_code varchar(50) not null,
    tenant_id varchar(50) not null,
    audit_hash varchar(64) not null,
    previous_hash varchar(64),
    performed_by varchar(100) not null,
    reason TEXT,
    primary key (movement_id)
);

create table inventory_schema.stock_records (
    fifo_valuation numeric(15,2) not null,
    hard_reserved integer not null,
    is_frozen boolean not null,
    is_trackable boolean not null,
    quarantine integer not null,
    reorder_quantity integer not null,
    reorder_threshold integer not null,
    soft_reserved integer not null,
    total_quantity integer not null,
    weighted_avg_cost numeric(15,4) not null,
    created_at timestamp(6) with time zone not null,
    updated_at timestamp(6) with time zone,
    version bigint not null,
    status varchar(20) not null check ((status in ('IN_STOCK','LOW_STOCK','OUT_OF_STOCK'))),
    product_id varchar(36),
    stock_record_id varchar(36) not null,
    variant_id varchar(36),
    sku_code varchar(50) not null,
    tenant_id varchar(50) not null,
    created_by varchar(100) not null,
    updated_by varchar(100),
    primary key (stock_record_id)
);

create table oms_schema.carrier_router_rules (
    active boolean not null,
    priority integer not null,
    wilaya_code varchar(2) not null,
    created_at timestamp(6) not null,
    updated_at timestamp(6) not null,
    id uuid not null,
    carrier_code varchar(30) not null,
    tenant_id varchar(50) not null,
    primary key (id),
    constraint uq_oms_carrier_router_tenant_wilaya unique (tenant_id, wilaya_code)
);

create table oms_schema.carrier_shipments (
    created_at timestamp(6) not null,
    delivered_at timestamp(6),
    picked_up_at timestamp(6),
    submitted_at timestamp(6),
    updated_at timestamp(6) not null,
    version bigint not null,
    order_id uuid not null,
    shipment_id uuid not null,
    status varchar(24) not null check ((status in ('CREATED','SUBMITTED','HANDED_TO_CARRIER','IN_TRANSIT','DELIVERED','FAILED','CANCELLED'))),
    carrier_code varchar(40) not null,
    tenant_id varchar(50) not null,
    failure_reason_code varchar(60),
    tracking_number varchar(80),
    failure_reason_message varchar(500),
    label_url varchar(500),
    primary key (shipment_id),
    constraint uq_oms_shipment_carrier_tracking unique (carrier_code, tracking_number)
);

create table oms_schema.carrier_webhook_events (
    received_at timestamp(6) not null,
    carrier_code varchar(40) not null,
    event_id varchar(120) not null,
    primary key (carrier_code, event_id)
);

create table oms_schema.order_lines (
    line_total_ttc numeric(14,2) not null,
    quantity integer not null,
    unit_price_ht numeric(14,2) not null,
    unit_price_ttc numeric(14,2) not null,
    order_id uuid not null,
    order_line_id uuid not null,
    reservation_id uuid,
    variant_id uuid,
    tax_rule_code varchar(40),
    sku_code varchar(80) not null,
    product_name_ar varchar(300),
    product_name_fr varchar(300),
    primary key (order_line_id)
);

create table oms_schema.order_status_history (
    at timestamp(6) not null,
    id uuid not null,
    order_id uuid not null,
    from_status varchar(30) check ((from_status in ('RECEIVED','VALIDATED','REJECTED','RESERVED','AWAITING_STOCK','CONFIRMED','PACKED','SHIPMENT_REQUESTED','HANDED_TO_CARRIER','IN_TRANSIT','DELIVERED','DELIVERY_FAILED','RETURN_REQUESTED','RETURN_IN_INSPECTION','RETURNED','COMPLETED','CANCELLED'))),
    to_status varchar(30) not null check ((to_status in ('RECEIVED','VALIDATED','REJECTED','RESERVED','AWAITING_STOCK','CONFIRMED','PACKED','SHIPMENT_REQUESTED','HANDED_TO_CARRIER','IN_TRANSIT','DELIVERED','DELIVERY_FAILED','RETURN_REQUESTED','RETURN_IN_INSPECTION','RETURNED','COMPLETED','CANCELLED'))),
    actor_user_id varchar(60) not null,
    event varchar(60) not null,
    primary key (id)
);

create table oms_schema.orders (
    bill_wilaya_code varchar(2),
    currency varchar(3) not null,
    grand_total_ttc numeric(14,2) not null,
    ship_wilaya_code varchar(2),
    shipping_fee numeric(14,2) not null,
    subtotal_ht numeric(14,2) not null,
    tax_total numeric(14,2) not null,
    closed_at timestamp(6),
    confirmed_at timestamp(6),
    delivered_at timestamp(6),
    placed_at timestamp(6) not null,
    shipped_at timestamp(6),
    updated_at timestamp(6) not null,
    validated_at timestamp(6),
    version bigint,
    payment_method varchar(10) not null check ((payment_method in ('COD','PREPAID'))),
    order_id uuid not null,
    bill_postal_code varchar(20),
    ship_postal_code varchar(20),
    status varchar(30) not null check ((status in ('RECEIVED','VALIDATED','REJECTED','RESERVED','AWAITING_STOCK','CONFIRMED','PACKED','SHIPMENT_REQUESTED','HANDED_TO_CARRIER','IN_TRANSIT','DELIVERED','DELIVERY_FAILED','RETURN_REQUESTED','RETURN_IN_INSPECTION','RETURNED','COMPLETED','CANCELLED'))),
    bill_phone varchar(40),
    ship_phone varchar(40),
    channel_code varchar(50) not null,
    tenant_id varchar(50) not null,
    rejection_reason_code varchar(60),
    bill_commune varchar(100),
    customer_id varchar(100) not null,
    external_order_ref varchar(100),
    idempotency_key varchar(100) not null,
    ship_commune varchar(100),
    bill_recipient_name varchar(200),
    ship_recipient_name varchar(200),
    bill_notes varchar(500),
    rejection_reason_message varchar(500),
    ship_notes varchar(500),
    bill_line1 varchar(255),
    bill_line2 varchar(255),
    ship_line1 varchar(255),
    ship_line2 varchar(255),
    primary key (order_id),
    constraint uq_oms_orders_tenant_channel_idempotency unique (tenant_id, channel_code, idempotency_key)
);

create table oms_schema.return_lines (
    quantity integer not null,
    refund_amount numeric(18,2),
    line_id uuid not null,
    return_id uuid not null,
    variant_id uuid,
    reason_code varchar(60),
    sku_code varchar(80) not null,
    primary key (line_id)
);

create table oms_schema.return_requests (
    closed_at timestamp(6),
    created_at timestamp(6) not null,
    pickup_arranged_at timestamp(6),
    updated_at timestamp(6) not null,
    version bigint not null,
    order_id uuid not null,
    return_id uuid not null,
    status varchar(24) not null check ((status in ('REQUESTED','PICKUP_ARRANGED','IN_INSPECTION','CLOSED_APPROVED','CLOSED_REJECTED','CANCELLED'))),
    carrier_code varchar(40),
    tenant_id varchar(50) not null,
    reason_code varchar(60),
    requested_by varchar(60),
    inspection_id varchar(80),
    reason_message varchar(500),
    primary key (return_id)
);

create index idx_oms_carrier_router_tenant 
   on oms_schema.carrier_router_rules (tenant_id);

create index idx_oms_shipment_tenant_status 
   on oms_schema.carrier_shipments (tenant_id, status);

create index idx_oms_shipment_order_id 
   on oms_schema.carrier_shipments (order_id);

create index idx_oms_order_lines_order_id 
   on oms_schema.order_lines (order_id);

create index idx_oms_order_history_order_id 
   on oms_schema.order_status_history (order_id, at);

create index idx_oms_orders_tenant_status 
   on oms_schema.orders (tenant_id, status);

create index idx_oms_orders_tenant_placed_at 
   on oms_schema.orders (tenant_id, placed_at);

create index idx_oms_return_line_return_id 
   on oms_schema.return_lines (return_id);

create index idx_oms_return_tenant_status 
   on oms_schema.return_requests (tenant_id, status);

create index idx_oms_return_order_id 
   on oms_schema.return_requests (order_id);

create table pim_schema.audit_journal (
    occurred_at timestamp(6) with time zone not null,
    audit_id varchar(36) not null,
    product_id varchar(36) not null,
    action varchar(50) not null,
    tenant_id varchar(50) not null,
    current_hash varchar(64) not null,
    previous_hash varchar(64),
    actor_id varchar(100) not null,
    actor_name varchar(100),
    description TEXT,
    primary key (audit_id)
);

create table pim_schema.outbox_events (
    event_version integer not null,
    retry_count integer not null,
    created_at timestamp(6) with time zone not null,
    next_retry_at timestamp(6) with time zone,
    published_at timestamp(6) with time zone,
    status varchar(10) not null check ((status in ('NEW','SENT','FAILED','DEAD'))),
    event_id uuid not null,
    id uuid not null,
    tenant_id varchar(50) not null,
    aggregate_type varchar(100) not null,
    event_type varchar(100) not null,
    target_name varchar(100) not null,
    aggregate_id varchar(255) not null,
    last_error TEXT,
    payload jsonb not null,
    primary key (id)
);

create table pim_schema.price_history (
    new_value numeric(15,2),
    old_value numeric(15,2),
    currency varchar(5),
    changed_at timestamp(6) with time zone not null,
    change_type varchar(30) not null,
    history_id varchar(36) not null,
    product_id varchar(36) not null,
    tenant_id varchar(50) not null,
    changed_by varchar(100) not null,
    primary key (history_id)
);

create table pim_schema.product_attributes (
    unit varchar(20),
    attribute_id varchar(36) not null,
    product_id varchar(36) not null,
    key varchar(100) not null,
    value_ar varchar(500),
    value_fr varchar(500) not null,
    primary key (attribute_id)
);

create table pim_schema.product_logistics (
    auto_reorder_enabled boolean not null,
    fragile boolean not null,
    height_cm numeric(10,2),
    length_cm numeric(10,2),
    packaging_weight_grams numeric(10,2),
    reorder_lead_days integer not null,
    reorder_quantity integer not null,
    stock_alert_threshold integer not null,
    weight_grams numeric(10,2),
    width_cm numeric(10,2),
    version bigint not null,
    packaging_type varchar(30),
    product_id varchar(36) not null,
    tenant_id varchar(50) not null,
    primary key (product_id)
);

create table pim_schema.product_media (
    sort_order integer not null,
    created_at timestamp(6) with time zone not null,
    file_size_bytes bigint not null,
    media_type varchar(20) not null check ((media_type in ('PRINCIPAL','GALLERY'))),
    status varchar(20) not null check ((status in ('PENDING','VALIDATED','REJECTED'))),
    media_id varchar(36) not null,
    product_id varchar(36) not null,
    mime_type varchar(50),
    tenant_id varchar(50) not null,
    file_name varchar(200) not null,
    file_url varchar(500) not null,
    primary key (media_id)
);

create table pim_schema.product_prices (
    cost_fifo numeric(15,2),
    cost_weighted_avg numeric(15,2),
    margin_amount numeric(15,2),
    margin_percent numeric(5,1),
    price_ht numeric(15,2),
    price_ttc numeric(15,2),
    tax_rate numeric(5,2),
    tva_amount numeric(15,2),
    updated_at timestamp(6) with time zone,
    version bigint not null,
    product_id varchar(36) not null,
    last_purchase_order_ref varchar(50),
    tax_rule_code varchar(50),
    tenant_id varchar(50) not null,
    updated_by varchar(100),
    primary key (product_id)
);

create table pim_schema.product_seo (
    version bigint not null,
    product_id varchar(36) not null,
    tenant_id varchar(50) not null,
    meta_title_ar varchar(60),
    meta_title_fr varchar(60),
    slug_ar varchar(300),
    slug_fr varchar(300),
    meta_description_ar TEXT,
    meta_description_fr TEXT,
    keywords jsonb,
    primary key (product_id)
);

create table pim_schema.products (
    orders_last30_days integer not null,
    quality_score numeric(3,1),
    return_rate numeric(5,2),
    sales_last30_days numeric(15,2),
    total_stock integer not null,
    variant_count integer not null,
    created_at timestamp(6) with time zone not null,
    updated_at timestamp(6) with time zone,
    version bigint not null,
    barcode varchar(20),
    origin varchar(20) check ((origin in ('LOCAL','IMPORTED'))),
    return_policy varchar(20) not null check ((return_policy in ('RETURNABLE_7D','RETURNABLE_15D','NON_RETURNABLE','PARTIAL_RETURN'))),
    sku_status varchar(20),
    status varchar(20) not null check ((status in ('DRAFT','ACTIVE','DISCONTINUED','OCR_IMPORT'))),
    product_id varchar(36) not null,
    category_code varchar(50),
    sku_code varchar(50),
    supplier_code varchar(50),
    supplier_ref varchar(50),
    tenant_id varchar(50) not null,
    brand varchar(100),
    created_by varchar(100) not null,
    model varchar(100),
    updated_by varchar(100),
    name_ar varchar(300),
    name_fr varchar(300) not null,
    description_ar TEXT,
    description_fr TEXT,
    primary key (product_id)
);

create table pim_schema.variant_attributes (
    sort_order integer not null,
    unit varchar(20),
    attribute_id varchar(36) not null,
    variant_id varchar(36) not null,
    tenant_id varchar(50) not null,
    key varchar(100) not null,
    value_ar varchar(500),
    value_fr varchar(500) not null,
    primary key (attribute_id)
);

create table pim_schema.variants (
    cost_override numeric(15,2),
    price_override numeric(15,2),
    stock_quantity integer not null,
    stock_threshold integer not null,
    created_at timestamp(6) with time zone not null,
    updated_at timestamp(6) with time zone,
    version bigint not null,
    barcode varchar(20),
    status varchar(20) not null check ((status in ('ACTIVE','OUT_OF_STOCK','DISCONTINUED'))),
    product_id varchar(36) not null,
    variant_id varchar(36) not null,
    sku_code varchar(50) not null,
    tenant_id varchar(50) not null,
    created_by varchar(100) not null,
    updated_by varchar(100),
    label varchar(200),
    primary key (variant_id)
);

create table pim_schema.wilaya_restrictions (
    wilaya_code varchar(2) not null,
    restricted_at timestamp(6) with time zone not null,
    product_id varchar(36) not null,
    restriction_id varchar(36) not null,
    tenant_id varchar(50) not null,
    restricted_by varchar(100) not null,
    reason varchar(200),
    primary key (restriction_id)
);

create table shared_schema.notifications (
    read boolean not null,
    occurred_at timestamp(6) with time zone not null,
    module varchar(30) not null,
    reference_type varchar(30),
    notification_id varchar(36) not null,
    reference_id varchar(50),
    target_role varchar(50) not null,
    tenant_id varchar(50) not null,
    event_type varchar(80) not null,
    body_key varchar(120) not null,
    title_key varchar(120) not null,
    params jsonb not null,
    primary key (notification_id)
);

alter table if exists oms_schema.order_lines 
   add constraint fk_oms_order_lines_order 
   foreign key (order_id) 
   references oms_schema.orders;

alter table if exists oms_schema.order_status_history 
   add constraint fk_oms_order_history_order 
   foreign key (order_id) 
   references oms_schema.orders;

alter table if exists oms_schema.return_lines 
   add constraint fk_oms_return_line_request 
   foreign key (return_id) 
   references oms_schema.return_requests;
