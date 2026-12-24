-- Uploaded product images, used when the server has no permanent disk (app.cluster.mode=postgres).
CREATE TABLE IF NOT EXISTS uploaded_images (
    file_name VARCHAR(100) PRIMARY KEY,
    content_type VARCHAR(50) NOT NULL,
    data BYTEA NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
