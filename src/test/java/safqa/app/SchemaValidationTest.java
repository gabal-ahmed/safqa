package safqa.app;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import jakarta.persistence.EntityManagerFactory;

import static org.junit.jupiter.api.Assertions.assertNotNull;

import org.springframework.context.annotation.Import;

@Import(TestcontainersConfiguration.class)
@SpringBootTest
class SchemaValidationTest {

    @Autowired(required = false)
    private EntityManagerFactory entityManagerFactory;

    @Test
    void testHibernateSchemaValidation() {
        assertNotNull(entityManagerFactory, "EntityManagerFactory must be created and validated against database");
    }
}
