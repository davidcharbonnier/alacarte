-- LOCAL DEVELOPMENT ONLY: the five default item types on a fresh database. Production and the
-- Neon staging branch already have them. Run once the API has applied its migrations
-- (docs/getting-started/local-development.md). Safe to run again: a type whose name exists
-- (soft-deleted ones too) is left untouched.
--
-- Source: `apps/api/utils/test_seed.go` at tag `api-v3.0.0`, in today's schema model: icon and
-- colour converted as migration 0004 does (no `cheese`, `gin` or `chili-sauce` icon exists:
-- `utensils`), texts and option slugs as migration 0005 does (French only where it has a
-- catalog text, else the English or option text in both locales).
WITH seed AS (
    SELECT value AS s FROM jsonb_array_elements($seed$[
  {"name": "cheese", "display_name": {"fr": "Fromage", "en": "Cheese"}, "plural_name": {"fr": "Fromages", "en": "Cheeses"},
   "icon": "utensils", "color": "butter", "unique_fields": ["name"],
   "groups": [
     {"key": "basic_info", "label": {"fr": "Basic Info", "en": "Basic Info"}}],
   "fields": [
     {"key": "name", "label": {"fr": "Name", "en": "Name"}, "field_type": "text", "required": true, "order": 0, "group": "basic_info"},
     {"key": "type", "label": {"fr": "Type", "en": "Type"}, "field_type": "text", "required": true, "order": 1, "group": "basic_info"},
     {"key": "origin", "label": {"fr": "Origin", "en": "Origin"}, "field_type": "text", "required": false, "order": 2, "group": "basic_info"},
     {"key": "producer", "label": {"fr": "Producer", "en": "Producer"}, "field_type": "text", "required": false, "order": 3, "group": "basic_info"},
     {"key": "description", "label": {"fr": "Description", "en": "Description"}, "field_type": "textarea", "required": false, "order": 4, "group": "basic_info"}]},
  {"name": "gin", "display_name": {"fr": "Gin", "en": "Gin"}, "plural_name": {"fr": "Gins", "en": "Gins"},
   "icon": "utensils", "color": "ocean", "unique_fields": ["name", "producer"],
   "groups": [
     {"key": "basic_info", "label": {"fr": "Basic Info", "en": "Basic Info"}}],
   "fields": [
     {"key": "name", "label": {"fr": "Name", "en": "Name"}, "field_type": "text", "required": true, "order": 0, "group": "basic_info"},
     {"key": "producer", "label": {"fr": "Producer", "en": "Producer"}, "field_type": "text", "required": true, "order": 1, "group": "basic_info"},
     {"key": "origin", "label": {"fr": "Origin", "en": "Origin"}, "field_type": "text", "required": false, "order": 2, "group": "basic_info"},
     {"key": "profile", "label": {"fr": "Profile", "en": "Profile"}, "field_type": "text", "required": true, "order": 3, "group": "basic_info"},
     {"key": "description", "label": {"fr": "Description", "en": "Description"}, "field_type": "textarea", "required": false, "order": 4, "group": "basic_info"}]},
  {"name": "wine", "display_name": {"fr": "Vin", "en": "Wine"}, "plural_name": {"fr": "Vins", "en": "Wines"},
   "icon": "wine", "color": "roast", "unique_fields": ["name", "color"],
   "groups": [
     {"key": "basic_info", "label": {"fr": "Basic Info", "en": "Basic Info"}},
     {"key": "wine_details", "label": {"fr": "Wine Details", "en": "Wine Details"}},
     {"key": "certifications", "label": {"fr": "Certifications", "en": "Certifications"}}],
   "fields": [
     {"key": "name", "label": {"fr": "Name", "en": "Name"}, "field_type": "text", "required": true, "order": 0, "group": "basic_info"},
     {"key": "producer", "label": {"fr": "Producer", "en": "Producer"}, "field_type": "text", "required": false, "order": 1, "group": "basic_info"},
     {"key": "country", "label": {"fr": "Country", "en": "Country"}, "field_type": "text", "required": true, "order": 2, "group": "basic_info"},
     {"key": "region", "label": {"fr": "Region", "en": "Region"}, "field_type": "text", "required": false, "order": 3, "group": "basic_info"},
     {"key": "color", "label": {"fr": "Couleur", "en": "Color"}, "field_type": "enum", "required": true, "order": 4, "group": "basic_info", "options": [{"value": "rouge", "label": {"fr": "Rouge", "en": "Rouge"}}, {"value": "blanc", "label": {"fr": "Blanc", "en": "Blanc"}}, {"value": "rose", "label": {"fr": "Rosé", "en": "Rosé"}}, {"value": "mousseux", "label": {"fr": "Mousseux", "en": "Mousseux"}}, {"value": "orange", "label": {"fr": "Orange", "en": "Orange"}}]},
     {"key": "grape", "label": {"fr": "Grape", "en": "Grape"}, "field_type": "text", "required": false, "order": 5, "group": "wine_details"},
     {"key": "alcohol", "label": {"fr": "Alcohol (%)", "en": "Alcohol (%)"}, "field_type": "number", "required": false, "order": 6, "group": "wine_details"},
     {"key": "designation", "label": {"fr": "Designation", "en": "Designation"}, "field_type": "text", "required": false, "order": 7, "group": "wine_details"},
     {"key": "sugar", "label": {"fr": "Sugar (g/L)", "en": "Sugar (g/L)"}, "field_type": "number", "required": false, "order": 8, "group": "wine_details"},
     {"key": "organic", "label": {"fr": "Organic", "en": "Organic"}, "field_type": "checkbox", "required": false, "order": 9, "group": "certifications"},
     {"key": "description", "label": {"fr": "Description", "en": "Description"}, "field_type": "textarea", "required": false, "order": 10, "group": "basic_info"}]},
  {"name": "coffee", "display_name": {"fr": "Café", "en": "Coffee"}, "plural_name": {"fr": "Cafés", "en": "Coffees"},
   "icon": "coffee", "color": "roast", "unique_fields": ["name", "roaster"],
   "groups": [
     {"key": "basic_info", "label": {"fr": "Basic Info", "en": "Basic Info"}},
     {"key": "origin", "label": {"fr": "Origin", "en": "Origin"}},
     {"key": "bean_characteristics", "label": {"fr": "Bean Characteristics", "en": "Bean Characteristics"}},
     {"key": "roasting", "label": {"fr": "Roasting", "en": "Roasting"}},
     {"key": "flavor_profile", "label": {"fr": "Flavor Profile", "en": "Flavor Profile"}},
     {"key": "certifications", "label": {"fr": "Certifications", "en": "Certifications"}}],
   "fields": [
     {"key": "name", "label": {"fr": "Name", "en": "Name"}, "field_type": "text", "required": true, "order": 0, "group": "basic_info"},
     {"key": "roaster", "label": {"fr": "Roaster", "en": "Roaster"}, "field_type": "text", "required": true, "order": 1, "group": "basic_info"},
     {"key": "country", "label": {"fr": "Country", "en": "Country"}, "field_type": "text", "required": false, "order": 2, "group": "origin"},
     {"key": "region", "label": {"fr": "Region", "en": "Region"}, "field_type": "text", "required": false, "order": 3, "group": "origin"},
     {"key": "farm", "label": {"fr": "Farm", "en": "Farm"}, "field_type": "text", "required": false, "order": 4, "group": "origin"},
     {"key": "altitude", "label": {"fr": "Altitude", "en": "Altitude"}, "field_type": "text", "required": false, "order": 5, "group": "origin"},
     {"key": "species", "label": {"fr": "Species", "en": "Species"}, "field_type": "enum", "required": false, "order": 6, "group": "bean_characteristics", "options": [{"value": "arabica", "label": {"fr": "Arabica", "en": "Arabica"}}, {"value": "robusta", "label": {"fr": "Robusta", "en": "Robusta"}}, {"value": "liberica", "label": {"fr": "Libérica", "en": "Libérica"}}, {"value": "excelsa", "label": {"fr": "Excelsa", "en": "Excelsa"}}]},
     {"key": "variety", "label": {"fr": "Variety", "en": "Variety"}, "field_type": "text", "required": false, "order": 7, "group": "bean_characteristics"},
     {"key": "processing_method", "label": {"fr": "Méthode de traitement", "en": "Processing Method"}, "field_type": "enum", "required": false, "order": 8, "group": "bean_characteristics", "options": [{"value": "lave", "label": {"fr": "Lavé", "en": "Lavé"}}, {"value": "nature", "label": {"fr": "Nature", "en": "Nature"}}, {"value": "honey", "label": {"fr": "Honey", "en": "Honey"}}, {"value": "anaerobie", "label": {"fr": "Anaérobie", "en": "Anaérobie"}}, {"value": "maceration_carbonique", "label": {"fr": "Macération Carbonique", "en": "Macération Carbonique"}}, {"value": "decortique_humide", "label": {"fr": "Décortiqué Humide", "en": "Décortiqué Humide"}}, {"value": "nature_depulpe", "label": {"fr": "Nature Dépulpé", "en": "Nature Dépulpé"}}]},
     {"key": "decaffeinated", "label": {"fr": "Decaffeinated", "en": "Decaffeinated"}, "field_type": "checkbox", "required": false, "order": 9, "group": "bean_characteristics"},
     {"key": "roast_level", "label": {"fr": "Niveau de torréfaction", "en": "Roast Level"}, "field_type": "enum", "required": false, "order": 10, "group": "roasting", "options": [{"value": "pale", "label": {"fr": "Pâle", "en": "Pâle"}}, {"value": "moyen", "label": {"fr": "Moyen", "en": "Moyen"}}, {"value": "fonce", "label": {"fr": "Foncé", "en": "Foncé"}}]},
     {"key": "tasting_notes", "label": {"fr": "Tasting Notes", "en": "Tasting Notes"}, "field_type": "text", "required": false, "order": 11, "group": "flavor_profile"},
     {"key": "acidity", "label": {"fr": "Acidity", "en": "Acidity"}, "field_type": "enum", "required": false, "order": 12, "group": "flavor_profile", "options": [{"value": "faible", "label": {"fr": "Faible", "en": "Faible"}}, {"value": "moyen", "label": {"fr": "Moyen", "en": "Moyen"}}, {"value": "eleve", "label": {"fr": "Élevé", "en": "Élevé"}}]},
     {"key": "body", "label": {"fr": "Body", "en": "Body"}, "field_type": "enum", "required": false, "order": 13, "group": "flavor_profile", "options": [{"value": "faible", "label": {"fr": "Faible", "en": "Faible"}}, {"value": "moyen", "label": {"fr": "Moyen", "en": "Moyen"}}, {"value": "eleve", "label": {"fr": "Élevé", "en": "Élevé"}}]},
     {"key": "sweetness", "label": {"fr": "Sweetness", "en": "Sweetness"}, "field_type": "enum", "required": false, "order": 14, "group": "flavor_profile", "options": [{"value": "faible", "label": {"fr": "Faible", "en": "Faible"}}, {"value": "moyen", "label": {"fr": "Moyen", "en": "Moyen"}}, {"value": "eleve", "label": {"fr": "Élevé", "en": "Élevé"}}]},
     {"key": "organic", "label": {"fr": "Organic", "en": "Organic"}, "field_type": "checkbox", "required": false, "order": 15, "group": "certifications"},
     {"key": "fair_trade", "label": {"fr": "Fair Trade", "en": "Fair Trade"}, "field_type": "checkbox", "required": false, "order": 16, "group": "certifications"},
     {"key": "description", "label": {"fr": "Description", "en": "Description"}, "field_type": "textarea", "required": false, "order": 17, "group": "basic_info"}]},
  {"name": "chili-sauce", "display_name": {"fr": "Sauce pimentée", "en": "Chili Sauce"}, "plural_name": {"fr": "Sauces pimentées", "en": "Chili Sauces"},
   "icon": "utensils", "color": "pepper", "unique_fields": ["name", "brand"],
   "groups": [
     {"key": "basic_info", "label": {"fr": "Basic Info", "en": "Basic Info"}},
     {"key": "ingredients", "label": {"fr": "Ingredients", "en": "Ingredients"}}],
   "fields": [
     {"key": "name", "label": {"fr": "Name", "en": "Name"}, "field_type": "text", "required": true, "order": 0, "group": "basic_info"},
     {"key": "brand", "label": {"fr": "Brand", "en": "Brand"}, "field_type": "text", "required": true, "order": 1, "group": "basic_info"},
     {"key": "spice_level", "label": {"fr": "Spice Level", "en": "Spice Level"}, "field_type": "enum", "required": true, "order": 2, "group": "basic_info", "options": [{"value": "mild", "label": {"fr": "Mild", "en": "Mild"}}, {"value": "medium", "label": {"fr": "Medium", "en": "Medium"}}, {"value": "hot", "label": {"fr": "Hot", "en": "Hot"}}, {"value": "extra_hot", "label": {"fr": "Extra Hot", "en": "Extra Hot"}}, {"value": "extreme", "label": {"fr": "Extreme", "en": "Extreme"}}]},
     {"key": "chilis", "label": {"fr": "Chilis Used", "en": "Chilis Used"}, "field_type": "text", "required": false, "order": 3, "group": "ingredients"},
     {"key": "description", "label": {"fr": "Description", "en": "Description"}, "field_type": "textarea", "required": false, "order": 4, "group": "basic_info"}]}
]$seed$::jsonb)
), new_schemas AS (
    INSERT INTO item_type_schemas (created_at, updated_at, name, display_name, plural_name,
                                   groups, icon, color, is_active, unique_fields)
    SELECT now(), now(), s->>'name', s->'display_name', s->'plural_name', s->'groups',
           s->>'icon', s->>'color', true, s->'unique_fields'
    FROM seed
    WHERE NOT EXISTS (SELECT 1 FROM item_type_schemas t WHERE t.name = s->>'name')
    RETURNING id, name
), new_fields AS (
    INSERT INTO item_type_fields (created_at, updated_at, schema_id, key, label, field_type,
                                  required, "order", "group", options)
    SELECT now(), now(), n.id, f->>'key', f->'label', f->>'field_type',
           (f->>'required')::boolean, (f->>'order')::bigint, f->>'group', f->'options'
    FROM new_schemas n
    JOIN seed ON s->>'name' = n.name
    CROSS JOIN jsonb_array_elements(s->'fields') AS elements(f)
)
INSERT INTO schema_versions (created_at, updated_at, schema_id, version, display_name,
                             plural_name, groups, fields, is_active)
SELECT now(), now(), n.id, 1, s->'display_name', s->'plural_name', s->'groups', s->'fields', true
FROM new_schemas n
JOIN seed ON s->>'name' = n.name;
