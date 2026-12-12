package com.dz.erp;

import com.dz.erp.oms.order.domain.model.Address;
import com.dz.erp.oms.order.domain.model.Order;
import com.dz.erp.oms.order.domain.model.OrderLine;
import com.dz.erp.oms.order.domain.model.OrderStatus;
import com.dz.erp.oms.order.domain.model.PaymentMethod;
import com.dz.erp.oms.order.domain.port.OrderRepositoryPort;
import com.dz.erp.pim.product.domain.model.ProductStatus;
import com.dz.erp.pim.product.domain.port.ProductRepository;
import com.dz.erp.shared.exception.BusinessException;
import com.dz.erp.shared.notification.application.NotificationService;
import com.dz.erp.shared.outbox.OutboxEventEntity;
import com.dz.erp.shared.outbox.OutboxJpaRepository;
import com.dz.erp.shared.outbox.OutboxRetentionJob;
import org.springframework.jdbc.core.JdbcTemplate;
import com.dz.erp.shared.notification.application.dto.NotificationCreateCommand;
import com.dz.erp.shared.security.SecurityUser;
import com.dz.erp.shared.security.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.data.domain.PageRequest;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Runs engine-a against a real PostgreSQL (the image Compose uses).
 * <p>
 * Starting the context already applies every Flyway migration and makes Hibernate
 * validate the entities against the resulting schema ({@code ddl-auto: validate}).
 * The tests then run the repository queries that only a real database checks:
 * parameter types, JSON/enum columns and native SQL.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@Testcontainers
@TestPropertySource(properties = {
        // The engine refuses to start without token validation. The keys are only
        // fetched when a request comes in, and these tests make no HTTP requests.
        "app.security.oidc.issuer-uri=http://localhost:1/realms/test",
        "app.security.oidc.jwk-set-uri=http://localhost:1/realms/test/certs",
})
class PostgresIntegrationTest {

    @Container
    @ServiceConnection
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:16-alpine");

    private static final String TENANT = "it-tenant";

    @Autowired ProductRepository products;
    @Autowired OrderRepositoryPort orders;
    // The order services call the repository inside a transaction (lines load lazily);
    // each step here gets its own, so the load really reads back from Postgres.
    @Autowired TransactionTemplate tx;
    @Autowired NotificationService notifications;
    @Autowired OutboxJpaRepository outbox;
    @Autowired OutboxRetentionJob outboxRetention;
    @Autowired JdbcTemplate jdbc;

    @Test
    void retentionDeletesOldDeadEventsButKeepsRecentAndPendingOnes() {
        var oldDead = outbox.save(new OutboxEventEntity("t", "Order", "o-1", "E", "{}", "x"));
        var newDead = outbox.save(new OutboxEventEntity("t", "Order", "o-2", "E", "{}", "x"));
        var oldNew = outbox.save(new OutboxEventEntity("t", "Order", "o-3", "E", "{}", "x"));
        jdbc.update("update pim_schema.outbox_events set status = 'DEAD' where id in (?, ?)", oldDead.getId(), newDead.getId());
        jdbc.update("update pim_schema.outbox_events set created_at = now() - interval '40 days' where id in (?, ?)",
                oldDead.getId(), oldNew.getId());

        outboxRetention.cleanSentEvents();

        assertThat(outbox.findById(oldDead.getId())).isEmpty();
        assertThat(outbox.findById(newDead.getId())).isPresent();
        assertThat(outbox.findById(oldNew.getId())).isPresent(); // not delivered yet: never deleted
    }

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
        TenantContext.clear();
    }

    private static void signIn(String userId, String tenant, String... roles) {
        var user = new SecurityUser(userId, tenant, userId, Set.of(roles));
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(user, null, List.of()));
        TenantContext.setTenantId(tenant);
    }

    @Test
    void notificationReadStateIsPerUserAndScopedToTenantAndRole() {
        notifications.create(new NotificationCreateCommand("t-notif", "INVENTORY_MANAGER", "INVENTORY",
                "LOW_STOCK", "n.title", "n.body", Map.of(), "SR-1", "StockRecord"));

        signIn("alice", "t-notif", "INVENTORY_MANAGER");
        var id = notifications.getForCurrentUser(null, 0, 10).getContent().getFirst().notificationId();
        assertThat(notifications.countUnread().unread()).isEqualTo(1);
        notifications.markRead(id);
        notifications.markRead(id); // idempotent
        assertThat(notifications.countUnread().unread()).isZero();
        assertThat(notifications.getForCurrentUser(null, 0, 10).getContent().getFirst().read()).isTrue();
        assertThat(notifications.getForCurrentUser(true, 0, 10)).isEmpty();

        // Someone else with the same role still has it unread.
        signIn("bob", "t-notif", "INVENTORY_MANAGER");
        assertThat(notifications.countUnread().unread()).isEqualTo(1);
        notifications.markAllRead();
        assertThat(notifications.countUnread().unread()).isZero();

        // Another tenant, or a role it does not target, cannot see or mark it.
        signIn("mallory", "other-tenant", "INVENTORY_MANAGER");
        assertThatThrownBy(() -> notifications.markRead(id)).isInstanceOf(BusinessException.class);
        assertThat(notifications.getForCurrentUser(null, 0, 10)).isEmpty();
        signIn("carol", "t-notif", "CS_AGENT");
        assertThatThrownBy(() -> notifications.markRead(id)).isInstanceOf(BusinessException.class);
        assertThat(notifications.countUnread().unread()).isZero();
    }

    @Test
    void productSearchRunsWithEveryFilter() {
        var page = PageRequest.of(0, 10);
        // The status filter used to fail on every call: the enum went in as a String.
        for (ProductStatus status : ProductStatus.values()) {
            assertThat(products.search(null, null, status, null, TENANT, page).getTotalElements()).isZero();
        }
        assertThat(products.search("galaxy", "CAT", ProductStatus.ACTIVE, "SUP", TENANT, page)).isEmpty();
        assertThat(products.search(null, null, null, null, TENANT, page)).isEmpty();
    }

    @Test
    void anOrderRoundTripsAndShowsUpInTheTenantQueries() {
        var now = LocalDateTime.now();
        var address = new Address("Test", "0550000000", "16", "Alger", "Rue 1", null, null, null);
        var order = Order.place(TENANT, "WEB", null, "it-key-1", "CUST-1", PaymentMethod.COD, "DZD",
                new BigDecimal("2000"), new BigDecimal("380"), new BigDecimal("400"), new BigDecimal("2780"),
                address, null,
                List.of(OrderLine.create("SKU-1", null, "A", "A", new BigDecimal("1000"), new BigDecimal("1190"), "TVA_19", 2)),
                "it-user", now);
        order.drainEvents();
        var saved = tx.execute(s -> orders.save(order));

        tx.executeWithoutResult(s -> {
            var loaded = orders.findById(TENANT, saved.getOrderId()).orElseThrow();
            assertThat(loaded.getGrandTotalTtc()).isEqualByComparingTo("2780");
            assertThat(loaded.getLines()).hasSize(1);
            assertThat(loaded.getLines().getFirst().getQuantity()).isEqualTo(2);
            assertThat(loaded.getStatus()).isEqualTo(OrderStatus.RECEIVED);
        });

        tx.executeWithoutResult(s -> {
        assertThat(orders.findByIdempotencyKey(TENANT, "WEB", "it-key-1")).isPresent();
        assertThat(orders.findById("other-tenant", saved.getOrderId())).isEmpty();

        assertThat(orders.countByStatus(TENANT)).containsEntry(OrderStatus.RECEIVED, 1L);
        assertThat(orders.findPage(TENANT, EnumSet.of(OrderStatus.RECEIVED), 0, 10).total()).isEqualTo(1);
        assertThat(orders.findRecent(TENANT, 0, 10)).hasSize(1);
        assertThat(orders.countByCarrier(TENANT, EnumSet.allOf(OrderStatus.class))).isNotNull();
        assertThat(orders.analyticsGroups(TENANT, now.minusDays(30))).isNotNull();
        assertThat(orders.findStaleReceived(now.plusMinutes(1), 10)).isNotEmpty();
        });
    }
}
