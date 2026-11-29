-- Posts published before portions carried their id: add each portion's id (matched by demand and day),
-- so sellers can request to supply a specific portion.
UPDATE "feed_posts" fp
SET "portions" = (
  SELECT COALESCE(jsonb_agg(elem || COALESCE(jsonb_build_object('id', dp."id"), '{}'::jsonb) ORDER BY elem->>'dueDate'), '[]'::jsonb)
  FROM jsonb_array_elements(fp."portions") elem
  LEFT JOIN "demand_portions" dp ON dp."demand_id" = fp."demand_id" AND dp."due_date" = (elem->>'dueDate')::date
)
WHERE fp."demand_id" IS NOT NULL
  AND jsonb_array_length(fp."portions") > 0
  AND EXISTS (SELECT 1 FROM jsonb_array_elements(fp."portions") e WHERE NOT (e ? 'id'));
