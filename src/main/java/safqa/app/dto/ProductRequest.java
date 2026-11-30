package safqa.app.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.ArrayList;
import java.util.List;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ProductRequest {

    @NotBlank(message = "عنوان المنتج مطلوب")
    @Size(max = 255, message = "عنوان المنتج طويل جداً")
    private String title;

    private String description;

    @NotBlank(message = "فئة المنتج مطلوبة")
    @Size(max = 100, message = "فئة المنتج طويلة جداً")
    private String category;

    @Builder.Default
    private List<@NotBlank(message = "رابط الصورة لا يمكن أن يكون فارغاً") String> images = new ArrayList<>();
}
