-- Schema texts become per-locale maps (docs/architecture/schema-localization-plan.md, PR B).
-- Lossy and one way: back up first (docs/operations/api-rollback.md). display_name, plural_name
-- and field label become {"fr": ..., "en": ...} (the current text in both locales; the five
-- built-in types and ten built-in categories get the former catalog text), free field groups
-- become schema-level `groups` referenced by key, options become [{value: slug, label}] and
-- items.field_values stores the slug. Version snapshots are rewritten the same way (best effort).

-- Slug of a label: lowercase, accents stripped, runs of non-alphanumerics to `_`. Mirrors
-- `schemas::rules::slug`. Accents are mapped for both cases because lower() is locale bound.
CREATE FUNCTION pg_temp.slug(s text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
    SELECT COALESCE(NULLIF(trim(BOTH '_' FROM regexp_replace(
        lower(replace(replace(replace(replace(replace(
            translate(s,
                'ÀÁÂÃÄÅàáâãäåÇçÈÉÊËèéêëÌÍÎÏìíîïÑñÒÓÔÕÖòóôõöÙÚÛÜùúûüÝýÿ',
                'aaaaaaaaaaaaccEEEEeeeeIIIIiiiiNnOOOOOoooooUUUUuuuuYyy'),
            'Œ', 'oe'), 'œ', 'oe'), 'Æ', 'ae'), 'æ', 'ae'), 'ß', 'ss')),
        '[^a-z0-9]+', '_', 'g')), ''), 'option')
$$;

ALTER TABLE item_type_schemas
    ALTER COLUMN display_name TYPE jsonb USING jsonb_build_object('fr', display_name, 'en', display_name),
    ALTER COLUMN plural_name TYPE jsonb USING jsonb_build_object('fr', plural_name, 'en', plural_name),
    ADD COLUMN groups jsonb NOT NULL DEFAULT '[]';
ALTER TABLE item_type_fields
    ALTER COLUMN label TYPE jsonb USING jsonb_build_object('fr', label, 'en', label);

-- Built-in types and categories: the catalog text (plural: the current English plural, a French
-- plural written here). Everything else keeps its text in both locales: admin fixes the wrong
-- side afterwards.
UPDATE item_type_schemas s SET
    display_name = jsonb_build_object('fr', c.fr, 'en', c.en),
    plural_name = jsonb_build_object('fr', c.fr_plural, 'en', s.plural_name->>'en')
FROM (VALUES
    ('cheese', 'Fromage', 'Cheese', 'Fromages'), ('gin', 'Gin', 'Gin', 'Gins'),
    ('wine', 'Vin', 'Wine', 'Vins'), ('coffee', 'Café', 'Coffee', 'Cafés'),
    ('chili-sauce', 'Sauce pimentée', 'Chili Sauce', 'Sauces pimentées')
) AS c(name, fr, en, fr_plural)
WHERE s.name = c.name;

UPDATE item_type_fields f SET label = jsonb_build_object('fr', c.fr, 'en', c.en)
FROM (VALUES
    ('type', 'Type', 'Type'), ('origin', 'Origine', 'Origin'), ('producer', 'Producteur', 'Producer'),
    ('profile', 'Profil', 'Profile'), ('color', 'Couleur', 'Color'), ('country', 'Pays', 'Country'),
    ('region', 'Région', 'Region'), ('roaster', 'Torréfacteur', 'Roaster'),
    ('processing_method', 'Méthode de traitement', 'Processing Method'),
    ('roast_level', 'Niveau de torréfaction', 'Roast Level')
) AS c(key, fr, en)
WHERE f.key = c.key AND f.field_type IN ('select', 'enum');

-- Groups: the distinct group strings of a schema's live fields, in field order, keyed by slug
-- (`__2`, `__3` on a clash: the slug function never yields `__`, so it cannot meet another slug). A blank group is no group.
CREATE TEMP TABLE group_map ON COMMIT DROP AS
SELECT schema_id, grp, base || CASE WHEN n > 1 THEN '__' || n ELSE '' END AS key, pos
FROM (
    SELECT schema_id, grp, base, pos,
           row_number() OVER (PARTITION BY schema_id, base ORDER BY pos) AS n
    FROM (
        SELECT schema_id, "group" AS grp, pg_temp.slug("group") AS base,
               min("order" * 1000000 + id) AS pos
        FROM item_type_fields
        WHERE deleted_at IS NULL AND "group" IS NOT NULL AND btrim("group") <> ''
        GROUP BY schema_id, "group"
    ) g
) g;

UPDATE item_type_schemas s SET groups = COALESCE((
    SELECT jsonb_agg(jsonb_build_object('key', g.key, 'label', jsonb_build_object('fr', g.grp, 'en', g.grp))
                     ORDER BY g.pos)
    FROM group_map g WHERE g.schema_id = s.id
), '[]');

UPDATE item_type_fields f SET "group" = (
    SELECT g.key FROM group_map g WHERE g.schema_id = f.schema_id AND g.grp = f."group"
) WHERE "group" IS NOT NULL;

-- Options: one slug per distinct string of a field (`__2` on a clash), in option order.
CREATE TEMP TABLE option_map ON COMMIT DROP AS
SELECT field_id, old, base || CASE WHEN n > 1 THEN '__' || n ELSE '' END AS slug, pos
FROM (
    SELECT field_id, old, base, pos,
           row_number() OVER (PARTITION BY field_id, base ORDER BY pos) AS n
    FROM (
        SELECT f.id AS field_id, o.value AS old, pg_temp.slug(o.value) AS base, min(o.ord) AS pos
        FROM item_type_fields f, jsonb_array_elements_text(CASE WHEN jsonb_typeof(f.options) = 'array' THEN f.options ELSE '[]' END)
             WITH ORDINALITY AS o(value, ord)
        WHERE jsonb_typeof(f.options) = 'array' AND o.value IS NOT NULL
        GROUP BY f.id, o.value
    ) o
) o;

-- Items first: it reads the field options the next statement replaces.
UPDATE items i SET field_values = i.field_values || p.patch
FROM (
    SELECT i.id, jsonb_object_agg(f.key, to_jsonb(m.slug)) AS patch
    FROM items i
    JOIN item_type_fields f ON f.schema_id = i.schema_id AND f.deleted_at IS NULL
                           AND f.field_type IN ('select', 'enum')
    JOIN option_map m ON m.field_id = f.id AND m.old = i.field_values ->> f.key
    GROUP BY i.id
) p
WHERE i.id = p.id;

UPDATE item_type_fields f SET options = CASE WHEN jsonb_typeof(options) = 'array' THEN COALESCE((
    SELECT jsonb_agg(jsonb_build_object('value', m.slug, 'label', jsonb_build_object('fr', m.old, 'en', m.old))
                     ORDER BY m.pos)
    FROM option_map m WHERE m.field_id = f.id
), '[]') END
WHERE options IS NOT NULL;

-- Versions snapshot display_name, plural_name and groups with the fields (the ETag covers them).
-- Old snapshots get the schema's current texts; their fields are converted like the live ones,
-- options slugged without the clash suffix.
ALTER TABLE schema_versions
    ADD COLUMN display_name jsonb, ADD COLUMN plural_name jsonb, ADD COLUMN groups jsonb;
UPDATE schema_versions v SET display_name = s.display_name, plural_name = s.plural_name, groups = s.groups
FROM item_type_schemas s WHERE s.id = v.schema_id;
ALTER TABLE schema_versions
    ALTER COLUMN display_name SET NOT NULL, ALTER COLUMN plural_name SET NOT NULL,
    ALTER COLUMN groups SET NOT NULL;

CREATE FUNCTION pg_temp.snapshot_field(e jsonb, sid bigint) RETURNS jsonb LANGUAGE sql AS $$
    SELECT CASE WHEN jsonb_typeof(e) <> 'object' THEN e ELSE e
        || CASE WHEN jsonb_typeof(e->'label') = 'string'
                THEN jsonb_build_object('label', jsonb_build_object('fr', e->>'label', 'en', e->>'label'))
                ELSE '{}' END
        || CASE WHEN jsonb_typeof(e->'group') = 'string'
                THEN jsonb_build_object('group', (
                    SELECT g.key FROM group_map g WHERE g.schema_id = sid AND g.grp = e->>'group'))
                ELSE '{}' END
        || CASE WHEN jsonb_typeof(e->'options') = 'array'
                THEN jsonb_build_object('options', COALESCE((
                    SELECT jsonb_agg(jsonb_build_object('value', pg_temp.slug(t.v),
                                     'label', jsonb_build_object('fr', t.v, 'en', t.v)) ORDER BY t.ord)
                    FROM (SELECT CASE jsonb_typeof(o.value) WHEN 'string' THEN o.value #>> '{}'
                                      WHEN 'object' THEN o.value->>'value' END AS v, o.ord
                          FROM jsonb_array_elements(e->'options') WITH ORDINALITY AS o(value, ord)) t
                    WHERE t.v IS NOT NULL), '[]'))
                ELSE '{}' END
    END
$$;

UPDATE schema_versions v SET fields = COALESCE((
    SELECT jsonb_agg(pg_temp.snapshot_field(e.value, v.schema_id) ORDER BY e.ord)
    FROM jsonb_array_elements(v.fields) WITH ORDINALITY AS e(value, ord)
), '[]')
WHERE jsonb_typeof(v.fields) = 'array';
