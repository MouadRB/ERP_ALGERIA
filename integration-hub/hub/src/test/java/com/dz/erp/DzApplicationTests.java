package com.dz.erp;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;

// The hub has no persistence code and no datasource configured yet, so the
// database auto-configuration is left out. Remove the exclusion once it gets one.
@SpringBootTest(properties = "spring.autoconfigure.exclude="
        + "org.springframework.boot.jdbc.autoconfigure.DataSourceAutoConfiguration,"
        + "org.springframework.boot.hibernate.autoconfigure.HibernateJpaAutoConfiguration,"
        + "org.springframework.boot.flyway.autoconfigure.FlywayAutoConfiguration")
class DzApplicationTests {

	@Test
	void contextLoads() {
	}

}
