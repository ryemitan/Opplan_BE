module.exports = {
  // AOP-6193 — Executive Dashboard: aggregate the assigned cluster AND all child
  // clusters. Redefine `cluster_structural_coverage` to walk `reportingToClusterId`
  // recursively (port of operation-plan-superset `backup/queries/views/4.sql`,
  // commit 9ad7dc127). Output columns are unchanged (email, user_id, cluster_id,
  // division_id[], department_id[]), so CREATE OR REPLACE is valid with the
  // dependent `org_structure_visibility_by_user` view in place.
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize
      .query(`CREATE OR REPLACE VIEW public.cluster_structural_coverage AS
      WITH RECURSIVE cluster_hierarchy AS (
          SELECT cluster.id AS root_cluster_id,
                 cluster.id AS sub_cluster_id
          FROM cluster
        UNION ALL
          SELECT ch.root_cluster_id,
                 c.id AS sub_cluster_id
          FROM cluster_hierarchy ch
              JOIN cluster c ON c."reportingToClusterId" = ch.sub_cluster_id
      ),
      dep_data AS (
          SELECT d.id AS dep_id,
                 d."clusterId" AS dep_cluster_id,
                 d."divisionId" AS dep_division_id
          FROM department d
      ),
      cl_responsible AS (
          SELECT ura.email,
                 ura.user_id,
                 unnest(ura.cluster_id) AS assigned_cluster_id
          FROM user_role_assignment ura
          WHERE ura.role IN ('delegated_authority', 'executive')
      ),
      expanded_tree AS (
          SELECT DISTINCT cr.email,
                 cr.user_id,
                 ch.root_cluster_id AS assigned_cluster_id,
                 ch.sub_cluster_id
          FROM cl_responsible cr
              JOIN cluster_hierarchy ch ON ch.root_cluster_id = cr.assigned_cluster_id
      ),
      final_dep_map AS (
          SELECT et.email,
                 et.user_id,
                 et.assigned_cluster_id AS cluster_id,
                 dv.id AS division_id,
                 d.dep_id
          FROM expanded_tree et
              LEFT JOIN division dv ON dv."clusterId" = et.sub_cluster_id
              LEFT JOIN dep_data d ON d.dep_division_id = dv.id
        UNION
          SELECT et.email,
                 et.user_id,
                 et.assigned_cluster_id AS cluster_id,
                 NULL::integer AS division_id,
                 d.dep_id
          FROM expanded_tree et
              JOIN dep_data d ON d.dep_cluster_id = et.sub_cluster_id
        UNION
          SELECT et.email,
                 et.user_id,
                 et.sub_cluster_id AS cluster_id,
                 dv.id AS division_id,
                 d.dep_id
          FROM expanded_tree et
              LEFT JOIN division dv ON dv."clusterId" = et.sub_cluster_id
              LEFT JOIN dep_data d ON d.dep_division_id = dv.id
        UNION
          SELECT et.email,
                 et.user_id,
                 et.sub_cluster_id AS cluster_id,
                 NULL::integer AS division_id,
                 d.dep_id
          FROM expanded_tree et
              JOIN dep_data d ON d.dep_cluster_id = et.sub_cluster_id
      )
      SELECT email,
             user_id,
             cluster_id,
             array_agg(DISTINCT division_id) FILTER (WHERE division_id IS NOT NULL) AS division_id,
             array_agg(DISTINCT dep_id) FILTER (WHERE dep_id IS NOT NULL) AS department_id
      FROM final_dep_map
      GROUP BY email, user_id, cluster_id
      ORDER BY email, cluster_id;`);
  },

  // Restore the previous NON-recursive definition (covers only the directly
  // assigned cluster). CREATE OR REPLACE, not DROP: the dependent
  // `org_structure_visibility_by_user` view reads this one, so a DROP would fail
  // / cascade. Verbatim from 20250715065910-createViewClusterStructuralCoverage.
  async down(queryInterface, Sequelize) {
    await queryInterface.sequelize
      .query(`CREATE OR REPLACE VIEW public.cluster_structural_coverage AS
        WITH dep_data AS (
          SELECT
              d.id AS dep_id,
              d."clusterId" AS dep_cluster_id,
              d."divisionId" AS dep_division_id
          FROM department d
        ),
        div_data AS (
          SELECT
              dv.id AS div_id,
              dv."clusterId" AS div_cluster_id
          FROM division dv
        ),
        cl_responsible AS (
          SELECT
              ura.email,
              ura.user_id,
              unnest(ura.cluster_id) AS cluster_id
          FROM user_role_assignment ura
          WHERE ura.role IN ('delegated_authority', 'executive')
        ),
        cluster_tree AS (
          SELECT
              cr.email,
              cr.user_id,
              cr.cluster_id,
              dv.id AS div_id
          FROM cl_responsible cr
          LEFT JOIN division dv ON dv."clusterId" = cr.cluster_id
        ),
        final_dep_map AS (
          SELECT
              cr.email,
              cr.user_id,
              cr.cluster_id,
              NULL AS division_id,
              d.dep_id
          FROM cl_responsible cr
          JOIN dep_data d ON d.dep_cluster_id = cr.cluster_id
          UNION
          SELECT
              ct.email,
              ct.user_id,
              ct.cluster_id,
              ct.div_id AS division_id,
              d.dep_id
          FROM cluster_tree ct
          left JOIN dep_data d ON d.dep_division_id = ct.div_id
        )

        SELECT
            email,
            user_id,
            cluster_id,
            array_agg(distinct division_id) FILTER (WHERE division_id IS NOT NULL) as division_id,
            array_agg(DISTINCT dep_id) FILTER (WHERE dep_id IS NOT NULL) as department_id
        FROM final_dep_map
        GROUP BY 1,2,3
        order by 1,3;`);
  },
};
