-- SILVER: cuerdas tipadas y unificadas (corpus arqueológico + ficha de referencia).
-- Regla clave del reto: un valor ausente NO es cero -> `value` queda NULL y
-- `value_known` = FALSE salvo que value_status = 'available'.

CREATE OR REPLACE TABLE silver.cord AS
WITH src AS (
    SELECT 'corpus' AS source, c.* FROM bronze.medium_cord AS c
    UNION ALL BY NAME
    SELECT 'reference' AS source, c.* FROM bronze.huanuco_cord AS c
),
-- la ficha de Huánuco no trae okr_group_id: se toma de la vista oficial model_group_spacing
ref_groups AS (
    SELECT model_group, first_order, last_order FROM bronze.huanuco_model_group
)
SELECT
    s.cord_id,
    s.quipu_id,
    s.record_index,
    s.quipu_id || '#' || CAST(s.record_index AS VARCHAR)        AS ficha_id,
    s.source,
    s.recorded_order,
    TRY_CAST(regexp_extract(s.cord_id, '([0-9]+(\.[0-9]+)?)$', 1) AS DOUBLE) AS cord_seq,
    CASE WHEN s.value_status = 'available' THEN s.total_value END AS value,
    s.value_status,
    s.value_status = 'available'                                 AS value_known,
    NULLIF(TRIM(s.color_pattern), '')                            AS color,
    s.color_status,
    s.okr_level                                                  AS level,
    s.parent_cord_id,
    s.okr_classification,
    COALESCE(
        s.okr_group_id,
        CASE WHEN s.source = 'reference' AND s.okr_level = 1 THEN
            (SELECT g.model_group FROM ref_groups AS g
             WHERE s.recorded_order BETWEEN g.first_order AND g.last_order)
        END
    )                                                            AS group_key,
    s.group_spacing_cm
FROM src AS s;

CREATE OR REPLACE TABLE silver.quipu AS
SELECT 'corpus' AS source, q.* FROM bronze.medium_quipu AS q
UNION ALL BY NAME
SELECT 'reference' AS source, q.* FROM bronze.huanuco_quipu AS q;
