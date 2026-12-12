package com.dz.erp.shared.security;

import lombok.AccessLevel;
import lombok.NoArgsConstructor;

@NoArgsConstructor(access = AccessLevel.PRIVATE)
public final class TenantContext {
    /** Used when nothing set a tenant (single-tenant setups, tokens without tenant_id). */
    public static final String DEFAULT_TENANT = "default";
    private static final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(TenantContext.class);
    private static final ThreadLocal<String> CURRENT = new ThreadLocal<>();
    private static final ThreadLocal<Boolean> WARNED = new ThreadLocal<>();

    /**
     * The tenant of the current request or job. When none was set, this still answers
     * {@value #DEFAULT_TENANT} (as before), but now says so in the log once per thread,
     * so code that runs outside a request without choosing a tenant is visible.
     */
    public static String getTenantId() {
        String id = CURRENT.get();
        if (id != null) return id;
        if (WARNED.get() == null) {
            WARNED.set(Boolean.TRUE);
            log.warn("No tenant set on thread '{}'; using '{}'", Thread.currentThread().getName(), DEFAULT_TENANT,
                    new IllegalStateException("tenant not set (stack trace shows the caller)"));
        }
        return DEFAULT_TENANT;
    }
    /** The tenant set on this thread, or null: for code that saves and restores it. */
    public static String peek()                 { return CURRENT.get(); }
    public static void   setTenantId(String id) { CURRENT.set(id); }
    public static void   clear()                { CURRENT.remove(); }
}
