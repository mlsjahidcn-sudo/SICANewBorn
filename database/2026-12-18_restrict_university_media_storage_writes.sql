-- Restrict university-media writes to the server-side service role.
-- Public read access remains unchanged for catalog imagery.

DROP POLICY IF EXISTS "Anon delete university-media" ON storage.objects;
DROP POLICY IF EXISTS "Anon update university-media" ON storage.objects;
DROP POLICY IF EXISTS "Anon upload university-media" ON storage.objects;

UPDATE storage.buckets
SET
  file_size_limit = 15728640,
  allowed_mime_types = ARRAY['image/webp', 'image/png', 'image/jpeg']
WHERE id = 'university-media';
