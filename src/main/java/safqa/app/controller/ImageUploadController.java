package safqa.app.controller;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import safqa.app.cluster.UploadedImageController;
import safqa.app.dto.ImageUploadResponse;
import safqa.app.security.CustomUserDetails;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.Locale;
import java.util.UUID;

@Slf4j
@RestController
@RequestMapping("/api/v1/images")
public class ImageUploadController {

    private final Path uploadDir;
    private final String baseUrl;
    private final long maxBytes;

    /** Set only when app.cluster.mode=postgres; images then go to the database instead of the disk. */
    @Autowired(required = false)
    private UploadedImageController databaseImages;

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

        String extension = resolveVerifiedExtension(file);
        String fileName = UUID.randomUUID() + extension;
        Path target = uploadDir.resolve(fileName).normalize();

        try {
            if (databaseImages != null) {
                databaseImages.save(fileName, file.getBytes());
            } else {
                Files.createDirectories(uploadDir);
                Files.copy(file.getInputStream(), target, StandardCopyOption.REPLACE_EXISTING);
            }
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

    private String resolveVerifiedExtension(MultipartFile file) {
        byte[] signature;
        try (InputStream input = file.getInputStream()) {
            signature = input.readNBytes(12);
        } catch (IOException exception) {
            throw new IllegalArgumentException("تعذر قراءة الصورة، يرجى المحاولة مجدداً");
        }

        if (matches(signature, 0, new byte[]{(byte) 0xFF, (byte) 0xD8, (byte) 0xFF})) {
            return ".jpg";
        }
        if (matches(signature, 0, new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A})) {
            return ".png";
        }
        if (matches(signature, 0, new byte[]{'R', 'I', 'F', 'F'})
                && matches(signature, 8, new byte[]{'W', 'E', 'B', 'P'})) {
            return ".webp";
        }
        throw new IllegalArgumentException("يُسمح برفع صور JPEG أو PNG أو WebP فقط");
    }

    private boolean matches(byte[] actual, int offset, byte[] expected) {
        if (actual.length < offset + expected.length) return false;
        for (int i = 0; i < expected.length; i++) {
            if (actual[offset + i] != expected[i]) return false;
        }
        return true;
    }
}
