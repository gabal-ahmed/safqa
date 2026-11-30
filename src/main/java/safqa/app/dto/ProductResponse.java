package safqa.app.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;
import java.util.List;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ProductResponse {
    private Long id;
    private Long sellerId;
    private String sellerName;
    private String title;
    private String description;
    private String category;
    private List<String> images;
    private LocalDateTime createdAt;
}
