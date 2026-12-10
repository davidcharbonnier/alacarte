-- Schema icon and colour become design-system token names (docs/architecture/design-system-plan.md):
-- icon = lucide name from packages/tokens/icons.json, color = name from packages/tokens/type-colors.json.
-- Lossy and one way: back up first (docs/operations/api-rollback.md). Every row is rewritten,
-- soft-deleted schemas included (their names stay unique). A value that is already a token
-- name is left alone, so a second run changes nothing.

-- Icon: legacy Material names (PascalCase, from the old admin/web registries) to the lucide
-- name. Case, `_` and `-` are ignored, so `local_pizza` maps too. Anything else (no lucide
-- equivalent in the allowlist, or unknown) becomes the generic `utensils`.
UPDATE item_type_schemas SET icon = COALESCE((
    SELECT m.lucide
    FROM (VALUES
        ('localpizza', 'pizza'), ('winebar', 'wine'), ('localcafe', 'coffee'),
        ('emojifoodbeverage', 'coffee'), ('localfiredepartment', 'flame'), ('whatshot', 'flame'),
        ('sportsbar', 'beer'), ('localflorist', 'apple'), ('cake', 'cake'), ('cookie', 'cookie'),
        ('setmeal', 'fish'), ('restaurant', 'salad'), ('icecream', 'ice-cream-cone'),
        ('lunchdining', 'sandwich'), ('dinnerdining', 'utensils-crossed'),
        ('breakfastdining', 'egg-fried'), ('localdining', 'utensils'), ('liquor', 'glass-water'),
        ('localbar', 'martini'), ('localdrink', 'cup-soda'), ('bakerydining', 'croissant'),
        ('bakery', 'croissant'), ('ramendining', 'soup'), ('ricebowl', 'wheat'),
        ('fastfood', 'hamburger'), ('egg', 'egg'), ('kebabdining', 'drumstick'),
        ('soupkitchen', 'cooking-pot'), ('outdoorgrill', 'chef-hat'), ('agriculture', 'wheat'),
        ('energysavingsleaf', 'leaf'), ('spa', 'flower-2'), ('park', 'tree-pine'),
        ('waterdrop', 'droplet')
    ) AS m(legacy, lucide)
    WHERE m.legacy = lower(regexp_replace(icon, '[^A-Za-z0-9]', '', 'g'))
), 'utensils')
WHERE icon NOT IN (
    'apple', 'beer', 'cake', 'chef-hat', 'coffee', 'cookie', 'cooking-pot', 'croissant',
    'cup-soda', 'droplet', 'drumstick', 'egg', 'egg-fried', 'fish', 'flame', 'flower-2',
    'glass-water', 'hamburger', 'ice-cream-cone', 'leaf', 'martini', 'pizza', 'salad', 'sandwich',
    'soup', 'tree-pine', 'utensils', 'utensils-crossed', 'wheat', 'wine'
);

-- Colour: `#RRGGBB` (the `#` optional) to the nearest token by squared RGB distance to its
-- light value; anything else (empty, `#AARRGGBB`, a name) becomes `slate`.
UPDATE item_type_schemas s SET color = COALESCE((
    SELECT t.name
    FROM (SELECT CASE WHEN s.color ~ '^#?[0-9a-fA-F]{6}$'
                      THEN ('x' || ltrim(s.color, '#'))::bit(24)::int END AS rgb) c,
         (VALUES
            ('butter', x'8C6A00'::int), ('claret', x'8C2443'::int), ('juniper', x'2F6F64'::int),
            ('roast', x'6B4226'::int), ('pepper', x'B0281A'::int), ('malt', x'86601C'::int),
            ('olive', x'5B6B22'::int), ('plum', x'7E3F78'::int), ('ocean', x'28618F'::int),
            ('slate', x'56605B'::int)
         ) AS t(name, rgb)
    WHERE c.rgb IS NOT NULL
    ORDER BY power(((c.rgb >> 16) & 255) - ((t.rgb >> 16) & 255), 2)
           + power(((c.rgb >> 8) & 255) - ((t.rgb >> 8) & 255), 2)
           + power((c.rgb & 255) - (t.rgb & 255), 2), t.name
    LIMIT 1
), 'slate')
WHERE color NOT IN (
    'butter', 'claret', 'juniper', 'roast', 'pepper', 'malt', 'olive', 'plum', 'ocean', 'slate'
);
