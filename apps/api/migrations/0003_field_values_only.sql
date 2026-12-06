-- items.field_values becomes the only store of item values; item_field_values (the per-field
-- copy kept so the Go API could filter and sort) is dropped. See docs/architecture/postgres-json-plan.md.

-- Reconcile first: reads trusted item_field_values, so field_values may have drifted. Rebuild it
-- from the live rows of live fields, typed like the API's `typed()` (a number that does not
-- parse stays text). Every item gets an object, so NULL and non-object values are backfilled
-- to '{}' here.
UPDATE items i SET field_values = COALESCE((
    SELECT jsonb_object_agg(f.key, CASE
        WHEN f.field_type = 'number'
             AND v.value ~ '^[+-]?([0-9]+\.?[0-9]*|\.[0-9]+)([eE][+-]?[0-9]{1,3})?$'
            -- beyond f64 the API reads it as text (`typed()`), and serde_json could not read it
            THEN CASE WHEN abs(v.value::numeric) < 1e308
                      THEN to_jsonb(v.value::numeric) ELSE to_jsonb(v.value) END
        WHEN f.field_type = 'checkbox' THEN to_jsonb(v.value IN ('true', '1'))
        ELSE to_jsonb(v.value)
    END)
    FROM item_field_values v
    JOIN item_type_fields f
      ON f.id = v.field_id AND f.schema_id = i.schema_id AND f.deleted_at IS NULL
    WHERE v.item_id = i.id AND v.deleted_at IS NULL AND v.value IS NOT NULL
), '{}'::jsonb);

ALTER TABLE items
    ALTER COLUMN field_values SET DEFAULT '{}',
    ALTER COLUMN field_values SET NOT NULL,
    ADD CONSTRAINT items_field_values_object CHECK (jsonb_typeof(field_values) = 'object');

DROP TABLE item_field_values;

-- One JSON type everywhere. jsonb normalizes key order and spacing, so every schema ETag
-- (a hash over `schema_versions.fields::text`) changes once.
ALTER TABLE item_type_fields
    ALTER COLUMN display TYPE jsonb USING display::jsonb,
    ALTER COLUMN options TYPE jsonb USING options::jsonb;
ALTER TABLE schema_versions ALTER COLUMN fields TYPE jsonb USING fields::jsonb;

CREATE INDEX idx_items_field_values ON items USING gin (field_values jsonb_path_ops);
