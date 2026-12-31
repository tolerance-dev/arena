-- The duck sites were made outside the arena with the owner's own wording: the hall shows what the models really got.
-- A prompt already changed on /admin/exhibit stays.
UPDATE exhibit_halls
SET prompt = 'Сделать сайт, где можно оставить получить пожелание на НГ от другого человека, но только если сам оставишь 3 послания. А если 5 посланий - то получишь рецепт классной уточки в духовке.'
WHERE slug = 'duck'
  AND prompt = 'Сделай сайт, где можно получить новогоднее пожелание от другого человека, но только если сам оставишь 3 послания. А если 5 посланий, то получишь рецепт классной уточки в духовке.';
