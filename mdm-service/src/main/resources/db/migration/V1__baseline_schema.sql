-- Baseline schema for mdm-service, generated from the JPA entities (Hibernate schema
-- generation, PostgreSQL dialect) on 2026-12-11. From now on, change the schema only
-- with new migrations (V2__..., V3__...): never edit this file once it has run anywhere.
-- Hibernate runs with ddl-auto=validate and refuses to start if entities and tables differ.

create schema if not exists mdm_schema;

create table mdm_schema.bins (
    current_occupancy integer not null,
    max_capacity integer not null,
    reserved_capacity integer not null,
    created_at timestamp(6) with time zone not null,
    updated_at timestamp(6) with time zone,
    version bigint not null,
    rack varchar(10),
    shelf varchar(10),
    bin_code varchar(20) not null,
    bin_type varchar(20) not null check ((bin_type in ('STANDARD','COLD_STORAGE','BULK','FRAGILE'))),
    status varchar(20) not null check ((status in ('DRAFT','ACTIVE','INACTIVE'))),
    zone varchar(20) not null,
    tenant_id varchar(50) not null,
    created_by varchar(100) not null,
    updated_by varchar(100),
    notes TEXT,
    primary key (bin_code)
);

create table mdm_schema.outbox_events (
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

create table mdm_schema.skus (
    created_at timestamp(6) with time zone not null,
    updated_at timestamp(6) with time zone,
    version bigint not null,
    base_uom varchar(20) not null,
    product_type varchar(20) not null check ((product_type in ('SIMPLE','VARIABLE','BUNDLE'))),
    status varchar(20) not null check ((status in ('DRAFT','ACTIVE','DISCONTINUED'))),
    sku_code varchar(50) not null,
    tenant_id varchar(50) not null,
    created_by varchar(100) not null,
    updated_by varchar(100),
    primary key (sku_code)
);

create table mdm_schema.suppliers (
    payment_term_days integer not null,
    wilaya_code varchar(2),
    created_at timestamp(6) with time zone not null,
    updated_at timestamp(6) with time zone,
    version bigint not null,
    phone varchar(20) not null,
    status varchar(20) not null check ((status in ('DRAFT','ACTIVE','SUSPENDED','BLACKLISTED'))),
    tax_id varchar(30),
    supplier_code varchar(50) not null,
    tenant_id varchar(50) not null,
    contact_name varchar(100),
    created_by varchar(100) not null,
    email varchar(100),
    updated_by varchar(100),
    company_name varchar(200) not null,
    address TEXT,
    notes TEXT,
    primary key (supplier_code)
);

create table mdm_schema.tax_rules (
    effective_from date not null,
    effective_to date,
    tax_rate numeric(5,2) not null,
    created_at timestamp(6) with time zone not null,
    updated_at timestamp(6) with time zone,
    version bigint not null,
    status varchar(20) not null check ((status in ('DRAFT','ACTIVE','ARCHIVED'))),
    category_code varchar(50) not null,
    tax_rule_code varchar(50) not null,
    tenant_id varchar(50) not null,
    created_by varchar(100) not null,
    updated_by varchar(100),
    description varchar(200),
    primary key (tax_rule_code)
);

create table mdm_schema.wilayas (
    deliverable boolean not null,
    delivery_cost_dzd integer not null,
    wilaya_code varchar(2) not null,
    created_at timestamp(6) with time zone not null,
    updated_at timestamp(6) with time zone,
    version bigint not null,
    estimated_days varchar(10),
    status varchar(20) not null check ((status in ('DRAFT','ACTIVE','INACTIVE'))),
    zone varchar(20),
    tenant_id varchar(50) not null,
    created_by varchar(100) not null,
    name varchar(100) not null,
    name_ar varchar(100),
    updated_by varchar(100),
    notes TEXT,
    primary key (wilaya_code)
);
