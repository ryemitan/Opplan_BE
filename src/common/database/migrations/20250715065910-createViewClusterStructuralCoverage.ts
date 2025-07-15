module.exports = {
  async up(queryInterface, Sequelize) {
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

  async down(queryInterface, Sequelize) {
    await queryInterface.sequelize.query(
      `DROP VIEW IF EXISTS public.cluster_structural_coverage;`,
    );
  },
};
