-- GOLD: modelo analítico listo para el motor QuipuBLAST y para la web.

-- 1) Colgantes (nivel 1) en el orden registrado de cada ficha, con su grupo contiguo.
CREATE OR REPLACE TABLE gold.pendant AS
WITH subs AS (
    SELECT parent_cord_id AS cord_id,
           COUNT(*)                                   AS n_subsidiaries,
           COUNT(*) FILTER (WHERE value_known)        AS n_subsidiaries_known,
           SUM(value)                                 AS subsidiaries_known_sum
    FROM silver.cord
    WHERE level = 2
    GROUP BY 1
),
ordered AS (
    SELECT c.*,
           ROW_NUMBER() OVER (
               PARTITION BY c.ficha_id
               ORDER BY c.recorded_order, c.cord_seq, c.cord_id
           ) - 1 AS position
    FROM silver.cord AS c
    WHERE c.level = 1
),
runs AS (
    SELECT *,
           CASE WHEN group_key IS NOT DISTINCT FROM
                     LAG(group_key) OVER (PARTITION BY ficha_id ORDER BY position)
                THEN 0 ELSE 1 END AS new_group
    FROM ordered
)
SELECT r.ficha_id, r.quipu_id, r.record_index, r.source, r.cord_id, r.position,
       r.recorded_order, r.value, r.value_known, r.value_status, r.color, r.color_status,
       SUM(r.new_group) OVER (PARTITION BY r.ficha_id ORDER BY r.position) - 1 AS group_idx,
       r.group_key, r.group_spacing_cm,
       COALESCE(s.n_subsidiaries, 0)          AS n_subsidiaries,
       COALESCE(s.n_subsidiaries_known, 0)    AS n_subsidiaries_known,
       s.subsidiaries_known_sum
FROM runs AS r
LEFT JOIN subs AS s USING (cord_id);

-- 2) Grupos contiguos con suma por intervalo: [known_sum, +inf) si falta algún valor.
CREATE OR REPLACE TABLE gold.cord_group AS
SELECT ficha_id,
       group_idx,
       ANY_VALUE(group_key)                         AS group_key,
       MIN(position)                                AS first_position,
       MAX(position)                                AS last_position,
       COUNT(*)                                     AS n_cords,
       COUNT(*) FILTER (WHERE value_known)          AS n_known,
       COALESCE(SUM(value), 0)                      AS known_sum,
       COUNT(*) FILTER (WHERE NOT value_known) > 0  AS has_missing,
       SUM(n_subsidiaries)                          AS n_subsidiaries,
       STRING_AGG(COALESCE(color, '?'), ' ' ORDER BY position) AS color_sequence,
       MAX(group_spacing_cm)                        AS spacing_after_cm
FROM gold.pendant
GROUP BY ficha_id, group_idx;

-- 3) Fichas (unidad de análisis: una ficha KH dentro de un quipu QU).
CREATE OR REPLACE TABLE gold.ficha AS
SELECT p.ficha_id,
       ANY_VALUE(p.quipu_id)                                            AS quipu_id,
       ANY_VALUE(p.record_index)                                        AS record_index,
       ANY_VALUE(p.source)                                              AS source,
       json_extract_string(ANY_VALUE(q.okr_ids),
                           '$[' || CAST(ANY_VALUE(p.record_index) - 1 AS VARCHAR) || ']') AS okr_id,
       ANY_VALUE(q.alias)                                               AS alias,
       ANY_VALUE(q.museum)                                              AS museum,
       ANY_VALUE(q.provenance)                                          AS provenance,
       ANY_VALUE(q.image_url)                                           AS image_url,
       COUNT(*)                                                         AS n_pendants,
       COUNT(*) FILTER (WHERE p.value_known)                            AS n_known,
       ROUND(COUNT(*) FILTER (WHERE p.value_known) / COUNT(*), 4)       AS completeness,
       MAX(p.group_idx) + 1                                             AS n_groups,
       SUM(p.n_subsidiaries)                                            AS n_subsidiaries,
       COALESCE(SUM(p.value), 0)                                        AS known_total,
       -- calidad del orden registrado (guía del modelo: revisar saltos o repeticiones)
       COUNT(*) - COUNT(DISTINCT p.recorded_order)                      AS order_repeats,
       MAX(p.recorded_order) - MIN(p.recorded_order) + 1
           - COUNT(DISTINCT p.recorded_order)                           AS order_gaps,
       COUNT(DISTINCT p.group_idx) FILTER (WHERE p.group_spacing_cm IS NOT NULL) AS groups_with_spacing
FROM gold.pendant AS p
JOIN silver.quipu AS q USING (quipu_id)
GROUP BY p.ficha_id;
