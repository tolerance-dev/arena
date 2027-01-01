-- The duck sites give both the wish and the recipe for three letters, so the hall's task says three as well (the
-- models were asked for five for the recipe). Covers the text of 0008 and the one edited on /admin/exhibit.
UPDATE exhibit_halls
SET prompt = 'Сделать сайт, где можно оставить и получить пожелание на НГ от другого человека, но только если сам оставишь 3 послания. А ещё за них получишь рецепт классной уточки в духовке.'
WHERE slug = 'duck'
  AND prompt LIKE '%А если 5 посланий%';
