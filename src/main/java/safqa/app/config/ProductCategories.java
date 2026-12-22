package safqa.app.config;

import java.util.List;

/** Shared category ids used by seed data, validation and the frontend chips. */
public final class ProductCategories {

    public static final List<String> ALL = List.of(
            "Electronics",
            "Photography",
            "Home & Decor",
            "Watches",
            "Real Estate",
            "Test",
            "Other"
    );

    private ProductCategories() {
    }

    public static boolean isValid(String category) {
        return category != null && ALL.contains(category.trim());
    }
}
