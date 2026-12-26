-- Unify Wi-Fi labels in current venues and saved revisions, preserving other entries and order.
UPDATE public.venues AS target
SET amenities = normalized.items::json
FROM (
    SELECT target_items.id, jsonb_agg(target_items.item ORDER BY target_items.ordinality) AS items
    FROM (
        SELECT source.id, entries.ordinality,
            CASE WHEN entries.is_wifi THEN '"Wi-Fi"'::jsonb ELSE entries.item END AS item,
            entries.is_wifi,
            sum(CASE WHEN entries.is_wifi THEN 1 ELSE 0 END)
                OVER (PARTITION BY source.id ORDER BY entries.ordinality) AS wifi_count
        FROM public.venues AS source
        CROSS JOIN LATERAL (
            SELECT value AS item, ordinality,
                jsonb_typeof(value) = 'string' AND
                lower(regexp_replace(btrim(value #>> '{}'), '[[:space:]]+', ' ', 'g')) IN
                    ('wi-fi', 'wifi', 'wi-fi miễn phí', 'wifi miễn phí',
                     'free wi-fi', 'free wifi', 'free_wifi') AS is_wifi
            FROM jsonb_array_elements(source.amenities::jsonb) WITH ORDINALITY
        ) AS entries
        WHERE jsonb_typeof(source.amenities::jsonb) = 'array'
    ) AS target_items
    WHERE NOT target_items.is_wifi OR target_items.wifi_count = 1
    GROUP BY target_items.id
) AS normalized
WHERE target.id = normalized.id
  AND target.amenities::jsonb IS DISTINCT FROM normalized.items;

UPDATE public.venue_revisions AS target
SET amenities = normalized.items::json
FROM (
    SELECT target_items.id, jsonb_agg(target_items.item ORDER BY target_items.ordinality) AS items
    FROM (
        SELECT source.id, entries.ordinality,
            CASE WHEN entries.is_wifi THEN '"Wi-Fi"'::jsonb ELSE entries.item END AS item,
            entries.is_wifi,
            sum(CASE WHEN entries.is_wifi THEN 1 ELSE 0 END)
                OVER (PARTITION BY source.id ORDER BY entries.ordinality) AS wifi_count
        FROM public.venue_revisions AS source
        CROSS JOIN LATERAL (
            SELECT value AS item, ordinality,
                jsonb_typeof(value) = 'string' AND
                lower(regexp_replace(btrim(value #>> '{}'), '[[:space:]]+', ' ', 'g')) IN
                    ('wi-fi', 'wifi', 'wi-fi miễn phí', 'wifi miễn phí',
                     'free wi-fi', 'free wifi', 'free_wifi') AS is_wifi
            FROM jsonb_array_elements(source.amenities::jsonb) WITH ORDINALITY
        ) AS entries
        WHERE jsonb_typeof(source.amenities::jsonb) = 'array'
    ) AS target_items
    WHERE NOT target_items.is_wifi OR target_items.wifi_count = 1
    GROUP BY target_items.id
) AS normalized
WHERE target.id = normalized.id
  AND target.amenities::jsonb IS DISTINCT FROM normalized.items;

