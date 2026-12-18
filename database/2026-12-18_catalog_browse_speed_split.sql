-- Keep facet aggregation out of facet-free program page requests.

CREATE OR REPLACE FUNCTION public.catalog_browse_program_facets_v2()
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
WITH facet_values AS (
  SELECT
    f.key,
    v.value,
    CASE
      WHEN f.key = 'university' THEN COALESCE(u.name, v.value)
      WHEN f.key = 'city' THEN COALESCE(u.city, v.value)
      WHEN f.key = 'discipline' THEN COALESCE(p.discipline, v.value)
      ELSE v.value
    END AS label,
    CASE
      WHEN f.key = 'university' THEN u.name_cn
      WHEN f.key = 'city' THEN u.city_cn
      WHEN f.key = 'discipline' THEN p.discipline_cn
      ELSE NULL
    END AS label_cn
  FROM public.programs p
  LEFT JOIN public.universities u ON u.slug = p.university_slug
  CROSS JOIN LATERAL unnest(
    ARRAY['degree', 'language', 'city', 'university', 'discipline', 'scholarship', 'intake', 'year', 'tuition', 'duration']
  ) f(key)
  CROSS JOIN LATERAL jsonb_array_elements_text(
    CASE f.key
      WHEN 'degree' THEN jsonb_build_array(COALESCE(NULLIF(p.degree, ''), '__none__'))
      WHEN 'language' THEN jsonb_build_array(COALESCE(NULLIF(p.language, ''), 'To be confirmed'))
      WHEN 'city' THEN jsonb_build_array(COALESCE(NULLIF(u.city, ''), '__none__'))
      WHEN 'university' THEN jsonb_build_array(COALESCE(NULLIF(p.university_slug, ''), '__none__'))
      WHEN 'discipline' THEN jsonb_build_array(p.discipline)
      WHEN 'scholarship' THEN jsonb_build_array(
        CASE WHEN p.scholarship_available THEN '1' WHEN p.scholarship_available = false THEN '0' ELSE '__none__' END
      )
      WHEN 'intake' THEN jsonb_build_array(COALESCE(NULLIF(p.intake_season, ''), '__none__'))
      WHEN 'year' THEN jsonb_build_array(COALESCE(NULLIF(p.intake_year::text, ''), '__none__'))
      WHEN 'tuition' THEN to_jsonb(array_remove(ARRAY[
        CASE WHEN p.tuition_currency = 'CNY' AND p.tuition_amount <= 20000 THEN '0-20000' END,
        CASE WHEN p.tuition_currency = 'CNY' AND p.tuition_amount BETWEEN 20000 AND 40000 THEN '20000-40000' END,
        CASE WHEN p.tuition_currency = 'CNY' AND p.tuition_amount >= 40000 THEN '40000-' END
      ], NULL))
      WHEN 'duration' THEN to_jsonb(array_remove(ARRAY[
        CASE WHEN p.duration_years <= 1 THEN '0-1' END,
        CASE WHEN p.duration_years BETWEEN 1 AND 2 THEN '1-2' END,
        CASE WHEN p.duration_years BETWEEN 2 AND 3 THEN '2-3' END,
        CASE WHEN p.duration_years >= 3 THEN '3-' END
      ], NULL))
    END
  ) v(value)
  WHERE p.is_published = true AND p.archived_at IS NULL
), facet_counts AS (
  SELECT key, COALESCE(value, '__none__') AS value, max(label) AS label, max(label_cn) AS label_cn, count(*) AS count
  FROM facet_values
  GROUP BY key, value
), facets AS (
  SELECT key, jsonb_agg(
    jsonb_build_object('value', value, 'label', label, 'labelCn', label_cn, 'count', count)
    ORDER BY label, value
  ) AS options
  FROM facet_counts
  GROUP BY key
)
SELECT COALESCE((SELECT jsonb_object_agg(key, options) FROM facets), '{}'::jsonb);
$function$;

CREATE OR REPLACE FUNCTION public.catalog_browse_programs_v2(
  sort_key text,
  page_number integer,
  page_size integer,
  include_facets boolean
)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
SELECT jsonb_build_object(
  'version', 2,
  'rows', COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'slug', page.slug, 'name', page.name, 'name_cn', page.name_cn,
      'university_slug', page.university_slug, 'degree', page.degree,
      'discipline', page.discipline, 'discipline_cn', page.discipline_cn,
      'language', page.language, 'duration', page.duration, 'duration_cn', page.duration_cn,
      'tuition', page.tuition, 'scholarship_available', page.scholarship_available,
      'intake', page.intake, 'intake_cn', page.intake_cn,
      'is_featured', page.is_featured, 'is_published', page.is_published,
      'archived_at', page.archived_at, 'featured_rank', page.featured_rank,
      'university_name', page.university_name, 'university_name_cn', page.university_name_cn,
      'logo', page.logo, 'city', page.city, 'city_cn', page.city_cn,
      'match_reason', 'location'
    ))
    FROM (
      SELECT p.slug, p.name, p.name_cn, p.university_slug, p.degree, p.discipline, p.discipline_cn,
        p.language, p.duration, p.duration_cn, p.tuition, p.scholarship_available, p.intake, p.intake_cn,
        p.is_featured, p.is_published, p.archived_at, p.featured_rank,
        u.name AS university_name, u.name_cn AS university_name_cn, u.logo, u.city, u.city_cn
      FROM public.programs p
      LEFT JOIN public.universities u ON u.slug = p.university_slug
      WHERE p.is_published = true AND p.archived_at IS NULL
      ORDER BY
        CASE WHEN sort_key = 'default' THEN COALESCE(p.is_featured, false) END DESC,
        CASE WHEN sort_key IN ('default', 'featured_rank') THEN p.featured_rank END ASC NULLS LAST,
        CASE WHEN sort_key = 'tuition' THEN p.tuition_amount END ASC NULLS LAST,
        CASE WHEN sort_key = 'intake' THEN p.intake_year END DESC NULLS LAST,
        lower(p.name), p.slug
      LIMIT least(500, greatest(1, page_size))
      OFFSET (greatest(1, page_number) - 1)::bigint * least(500, greatest(1, page_size))
    ) page
  ), '[]'::jsonb),
  'total', (SELECT count(*) FROM public.programs WHERE is_published = true AND archived_at IS NULL),
  'facets', CASE WHEN include_facets THEN public.catalog_browse_program_facets_v2() ELSE '{}'::jsonb END
);
$function$;

REVOKE ALL ON FUNCTION public.catalog_browse_program_facets_v2() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.catalog_browse_program_facets_v2() TO service_role;
REVOKE ALL ON FUNCTION public.catalog_browse_programs_v2(text, integer, integer, boolean) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.catalog_browse_programs_v2(text, integer, integer, boolean) TO service_role;
