package safqa.app.controller;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import safqa.app.dto.ImageUploadResponse;
import safqa.app.security.CustomUserDetails;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

@Slf4j
@RestController
@RequestMapping("/api/v1/images")
public class ImageUploadController {

    private static final Set<String> ALLOWED_EXTENSIONS = Set.of(".jpg", ".jpeg", ".png", ".webp", ".gif");

    private final Path uploadDir;
    private final String baseUrl;
    private final long maxBytes;

    public ImageUploadController(
            @Value("${app.upload.dir:./uploads}") String uploadDir,
            @Value("${app.upload.base-url:/uploads}") String baseUrl,
            @Value("${app.upload.max-size-mb:5}") long maxSizeMb
    ) {
        this.uploadDir = Paths.get(uploadDir).toAbsolutePath().normalize();
        String normalizedBase = baseUrl.endsWith("/") ? baseUrl.substring(0, baseUrl.length() - 1) : baseUrl;
        this.baseUrl = normalizedBase.isEmpty() ? "/uploads" : normalizedBase;
        this.maxBytes = maxSizeMb * 1024L * 1024L;
    }

    @PostMapping("/upload")
    public ResponseEntity<ImageUploadResponse> upload(
            @RequestParam("file") MultipartFile file,
            @AuthenticationPrincipal CustomUserDetails userDetails
    ) {
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("يرجى اختيار ملف صورة");
        }
        if (file.getSize() > maxBytes) {
            throw new IllegalArgumentException("حجم الصورة يتجاوز الحد المسموح");
        }
        String contentType = file.getContentType();
        if (contentType == null || !contentType.toLowerCase(Locale.ROOT).startsWith("image/")) {
            throw new IllegalArgumentException("يُسمح برفع الصور فقط");
        }

        String extension = resolveExtension(file.getOriginalFilename(), contentType);
        String fileName = UUID.randomUUID() + extension;
        Path target = uploadDir.resolve(fileName).normalize();

        try {
            Files.createDirectories(uploadDir);
            Files.copy(file.getInputStream(), target, StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException exception) {
            log.error("Failed to store uploaded image for user {}", userDetails == null ? null : userDetails.getUser().getId(), exception);
            throw new IllegalStateException("تعذر حفظ الصورة، يرجى المحاولة لاحقاً");
        }

        return ResponseEntity.status(HttpStatus.CREATED).body(ImageUploadResponse.builder()
                .url(baseUrl + "/" + fileName)
                .fileName(fileName)
                .size(file.getSize())
                .build());
    }

    private String resolveExtension(String originalFilename, String contentType) {
        String name = originalFilename == null ? "" : Paths.get(originalFilename).getFileName().toString();
        int dot = name.lastIndexOf('.');
        String extension = dot >= 0 ? name.substring(dot).toLowerCase(Locale.ROOT) : "";
        if (ALLOWED_EXTENSIONS.contains(extension)) {
            return extension;
        }
        return switch (contentType.toLowerCase(Locale.ROOT)) {
            case "image/jpeg" -> ".jpg";
            case "image/png" -> ".png";
            case "image/webp" -> ".webp";
            case "image/gif" -> ".gif";
            default -> throw new IllegalArgumentException("صيغة الصورة غير مدعومة");
        };
    }
}
