-- Restore the canonical Advocate photo buckets only when absent.
-- Public approved-photo bucket and private pending-photo bucket match Production.
-- Existing bucket configuration is never overwritten by this migration.
DO $buckets$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id='advocate-photo') THEN
    INSERT INTO storage.buckets (id,name,public)
    VALUES ('advocate-photo','advocate-photo',true);
  ELSIF (SELECT public FROM storage.buckets WHERE id='advocate-photo') IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Existing advocate-photo bucket has unexpected visibility; manual review required';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id='advocate-photo-pending') THEN
    INSERT INTO storage.buckets (id,name,public)
    VALUES ('advocate-photo-pending','advocate-photo-pending',false);
  ELSIF (SELECT public FROM storage.buckets WHERE id='advocate-photo-pending') IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'Existing advocate-photo-pending bucket has unexpected visibility; manual review required';
  END IF;
END
$buckets$;
