package safqa.app.cluster;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;

/** Keeps uploaded images in the database, for hosts whose disk is private to one copy and temporary. */
@RestController
@ConditionalOnProperty(name = "app.cluster.mode", havingValue = "postgres")
public class UploadedImageController {

    private final JdbcTemplate jdbcTemplate;

    public UploadedImageController(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public void save(String fileName, byte[] data) {
        String extension = fileName.substring(fileName.lastIndexOf('.') + 1);
        String contentType = "image/" + (extension.equals("jpg") ? "jpeg" : extension);
        jdbcTemplate.update("INSERT INTO uploaded_images (file_name, content_type, data) VALUES (?, ?, ?)",
                fileName, contentType, data);
    }

    @GetMapping("/uploads/{fileName}")
    public ResponseEntity<byte[]> get(@PathVariable String fileName) {
        return jdbcTemplate.query("SELECT content_type, data FROM uploaded_images WHERE file_name = ?",
                        (row, index) -> ResponseEntity.ok()
                                .contentType(MediaType.parseMediaType(row.getString("content_type")))
                                .cacheControl(CacheControl.maxAge(Duration.ofDays(365)).cachePublic().immutable())
                                .header("X-Content-Type-Options", "nosniff")
                                .body(row.getBytes("data")), fileName)
                .stream().findFirst().orElseGet(() -> ResponseEntity.notFound().build());
    }
}
