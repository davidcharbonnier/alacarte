-- Baseline of the production schema, as created by the Go API (GORM AutoMigrate of
-- legacy/api-go/models). Marked applied in prod, never executed there: see docs/api/rust-api.md.

CREATE TABLE users (
    id bigserial PRIMARY KEY,
    created_at timestamptz,
    updated_at timestamptz,
    deleted_at timestamptz,
    google_id varchar(255),
    email varchar(255),
    full_name varchar(255),
    avatar varchar(500),
    display_name varchar(100),
    discoverable boolean DEFAULT true,
    profile_completed boolean DEFAULT false,
    is_admin boolean DEFAULT false,
    last_login_at timestamptz
);
CREATE INDEX idx_users_deleted_at ON users (deleted_at);
CREATE UNIQUE INDEX idx_users_display_name ON users (display_name);
CREATE UNIQUE INDEX idx_users_email ON users (email);
CREATE UNIQUE INDEX idx_users_google_id ON users (google_id);

CREATE TABLE item_type_schemas (
    id bigserial PRIMARY KEY,
    created_at timestamptz,
    updated_at timestamptz,
    deleted_at timestamptz,
    name varchar(50) NOT NULL,
    display_name varchar(100) NOT NULL,
    plural_name varchar(100) NOT NULL,
    icon varchar(50) NOT NULL,
    color varchar(7) NOT NULL,
    is_active boolean DEFAULT true,
    unique_fields jsonb
);
CREATE INDEX idx_item_type_schemas_deleted_at ON item_type_schemas (deleted_at);
CREATE UNIQUE INDEX idx_item_type_schemas_name ON item_type_schemas (name);

CREATE TABLE item_type_fields (
    id bigserial PRIMARY KEY,
    created_at timestamptz,
    updated_at timestamptz,
    deleted_at timestamptz,
    schema_id bigint NOT NULL,
    key varchar(50) NOT NULL,
    label varchar(100) NOT NULL,
    field_type varchar(20) NOT NULL,
    required boolean DEFAULT false,
    "order" bigint NOT NULL DEFAULT 0,
    "group" varchar(50),
    validation jsonb,
    display json,
    options json,
    CONSTRAINT fk_item_type_schemas_fields FOREIGN KEY (schema_id) REFERENCES item_type_schemas (id)
);
CREATE INDEX idx_item_type_fields_deleted_at ON item_type_fields (deleted_at);
CREATE INDEX idx_order ON item_type_fields (schema_id, "order");

CREATE TABLE schema_versions (
    id bigserial PRIMARY KEY,
    created_at timestamptz,
    updated_at timestamptz,
    deleted_at timestamptz,
    schema_id bigint NOT NULL,
    version bigint NOT NULL,
    fields json NOT NULL,
    is_active boolean DEFAULT true,
    CONSTRAINT fk_item_type_schemas_versions FOREIGN KEY (schema_id) REFERENCES item_type_schemas (id)
);
CREATE INDEX idx_schema_versions_deleted_at ON schema_versions (deleted_at);
CREATE UNIQUE INDEX uk_schema_version ON schema_versions (schema_id, version);

CREATE TABLE items (
    id bigserial PRIMARY KEY,
    created_at timestamptz,
    updated_at timestamptz,
    deleted_at timestamptz,
    name varchar(255),
    schema_id bigint NOT NULL,
    image_url varchar(500),
    field_values jsonb,
    user_id bigint NOT NULL,
    schema_version_id bigint,
    CONSTRAINT fk_item_type_schemas_items FOREIGN KEY (schema_id) REFERENCES item_type_schemas (id),
    CONSTRAINT fk_items_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX idx_items_deleted_at ON items (deleted_at);
CREATE INDEX idx_items_name ON items (name);
CREATE INDEX idx_items_schema_id ON items (schema_id);
CREATE INDEX idx_items_schema_version_id ON items (schema_version_id);
CREATE INDEX idx_items_user_id ON items (user_id);

CREATE TABLE item_field_values (
    id bigserial PRIMARY KEY,
    created_at timestamptz,
    updated_at timestamptz,
    deleted_at timestamptz,
    item_id bigint NOT NULL,
    field_id bigint NOT NULL,
    value text,
    CONSTRAINT fk_item_field_values_field FOREIGN KEY (field_id) REFERENCES item_type_fields (id) ON DELETE CASCADE,
    CONSTRAINT fk_items_field_values_rows FOREIGN KEY (item_id) REFERENCES items (id) ON DELETE CASCADE
);
CREATE INDEX idx_field_value ON item_field_values (field_id);
CREATE INDEX idx_item_field_values_deleted_at ON item_field_values (deleted_at);
CREATE UNIQUE INDEX uk_item_field ON item_field_values (item_id, field_id);

CREATE TABLE ratings (
    id bigserial PRIMARY KEY,
    created_at timestamptz,
    updated_at timestamptz,
    deleted_at timestamptz,
    grade numeric,
    note text,
    user_id bigint,
    item_id bigint,
    CONSTRAINT fk_items_ratings FOREIGN KEY (item_id) REFERENCES items (id) ON DELETE CASCADE,
    CONSTRAINT fk_users_ratings FOREIGN KEY (user_id) REFERENCES users (id)
);
CREATE INDEX idx_ratings_deleted_at ON ratings (deleted_at);
CREATE INDEX idx_ratings_item ON ratings (item_id);
CREATE UNIQUE INDEX idx_ratings_user_item ON ratings (user_id, item_id);

CREATE TABLE rating_viewers (
    rating_id bigint NOT NULL,
    user_id bigint NOT NULL,
    PRIMARY KEY (rating_id, user_id),
    CONSTRAINT fk_rating_viewers_rating FOREIGN KEY (rating_id) REFERENCES ratings (id),
    CONSTRAINT fk_rating_viewers_user FOREIGN KEY (user_id) REFERENCES users (id)
);
