package safqa.app.controller;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;
import safqa.app.dto.ImageUploadResponse;

import java.nio.file.Files;
import java.nio.file.Path;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ImageUploadControllerTest {

    @Test
    @DisplayName("رفع صورة صالحة creates a static URL")
    void upload_ValidImage_StoresFileAndReturnsUrl() throws Exception {
        Path dir = Files.createTempDirectory("safqa-upload-test");
        ImageUploadController controller = new ImageUploadController(dir.toString(), "/uploads/", 1);

        MockMultipartFile file = new MockMultipartFile(
                "file", "camera.png", "image/png", new byte[]{1, 2, 3, 4});

        var response = controller.upload(file, null);

        assertThat(response.getStatusCode().value()).isEqualTo(201);
        ImageUploadResponse body = response.getBody();
        assertThat(body).isNotNull();
        assertThat(body.getUrl()).startsWith("/uploads/").endsWith(".png");
        assertThat(body.getSize()).isEqualTo(4);
        assertThat(Files.exists(dir.resolve(body.getFileName()))).isTrue();
    }

    @Test
    @DisplayName("رفض ملف غير صورة")
    void upload_NonImage_Throws() throws Exception {
        Path dir = Files.createTempDirectory("safqa-upload-test");
        ImageUploadController controller = new ImageUploadController(dir.toString(), "/uploads", 1);
        MockMultipartFile file = new MockMultipartFile(
                "file", "notes.txt", "text/plain", "hello".getBytes());

        assertThatThrownBy(() -> controller.upload(file, null))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("الصور فقط");
    }

    @Test
    @DisplayName("رفض صورة أكبر من الحد المسموح")
    void upload_TooLarge_Throws() throws Exception {
        Path dir = Files.createTempDirectory("safqa-upload-test");
        ImageUploadController controller = new ImageUploadController(dir.toString(), "/uploads", 1);
        byte[] bytes = new byte[1024 * 1024 + 1];
        MockMultipartFile file = new MockMultipartFile("file", "big.png", "image/png", bytes);

        assertThatThrownBy(() -> controller.upload(file, null))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("حجم الصورة");
    }
}
