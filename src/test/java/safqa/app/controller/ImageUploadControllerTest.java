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

        byte[] pngSignature = new byte[]{
                (byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0};
        MockMultipartFile file = new MockMultipartFile(
                "file", "camera.png", "image/png", pngSignature);

        var response = controller.upload(file, null);

        assertThat(response.getStatusCode().value()).isEqualTo(201);
        ImageUploadResponse body = response.getBody();
        assertThat(body).isNotNull();
        assertThat(body.getUrl()).startsWith("/uploads/").endsWith(".png");
        assertThat(body.getSize()).isEqualTo(12);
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
    @DisplayName("رفض ملف ينتحل صيغة JPEG بدون توقيع صورة حقيقي")
    void upload_SpoofedJpeg_Throws() throws Exception {
        Path dir = Files.createTempDirectory("safqa-upload-test");
        ImageUploadController controller = new ImageUploadController(dir.toString(), "/uploads", 1);
        MockMultipartFile file = new MockMultipartFile(
                "file", "fake.jpg", "image/jpeg", "not a real jpeg".getBytes());

        assertThatThrownBy(() -> controller.upload(file, null))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("JPEG أو PNG أو WebP");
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
