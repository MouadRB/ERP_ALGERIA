-- Read state per user. Notifications target a role, and the single "read" flag made a
-- notification disappear for everyone with that role as soon as one person read it.
-- The old flags cannot be attributed to a person, so every user starts with all unread.
create table shared_schema.notification_reads (
    notification_id varchar(36) not null
        references shared_schema.notifications (notification_id) on delete cascade,
    user_id varchar(64) not null,
    read_at timestamp(6) with time zone not null,
    primary key (notification_id, user_id)
);

alter table shared_schema.notifications drop column read;

create index if not exists idx_notifications_tenant_role_time
    on shared_schema.notifications (tenant_id, target_role, occurred_at desc);
