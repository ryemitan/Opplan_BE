import { JobTitle } from '@common/database/models/job-title.model';
import { ReviewFeedback } from '@common/database/models/review-feedback.model';
import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { OperationalPlanReview } from '@common/database/models/operational-plan-review.model';
import { UserRole } from '@common/database/models/user-role.model';
import { User } from './user.model';
import { Cluster } from './cluster.model';
import { Division } from '@common/database/models/division.model';
import { Department } from '@common/database/models/department.model';
import { Unit } from '@common/database/models/unit.model';
import { AssessmentLevel } from '@common/database/models/assessment-level.model';
import { Tier } from '@common/database/models/tier.model';
import { TierOrganizationalLevel } from '@common/database/models/tier-organizational-level.model';
import { UniqueShortNames } from '@common/database/models/unique-short-names.model';
import { Objective } from '@common/database/models/objective.model';
import { ObjectiveToDepartment } from '@common/database/models/objectives-to-departments.model';
import { ObjectiveToDivision } from '@common/database/models/objectives-to-divisions.model';
import { ObjectivesToOperationPlans } from '@common/database/models/objectives-to-operation-plans.model';
import { TargetType } from '@common/database/models/target-type.model';
import { Measure } from '@common/database/models/measure.model';
import { MeasureToOperationPlan } from '@common/database/models/measure-to-operation-plan.model';
import { OpAttachment } from '@common/database/models/op-attachment.model';
import { ReviewFeedbackResponse } from '@common/database/models/review-feedback-response.model';
import { FAQ } from './help-support-faq.model';
import { SystemSetting } from '@common/database/models/system-setting.model';
import { UploadedFile } from '@common/database/models/uploaded-file.model';
import { DashboardDataModel } from '@common/database/models/dashboard-data.model';
import { DashboardItemsDataModel } from '@common/database/models/dashboard-data-items.model';
import { StuUserActivitiesModel } from '@common/database/models/stu-user-activities.model';
import { StuTableInfoModel } from '@common/database/models/stu-table-info.model';
import { StuInternalActivitiesModel } from '@common/database/models/stu-internal-activities.model';
import { StuExternalActivitiesModel } from '@common/database/models/stu-external-activities.model';
import { HdExternalActivityModel } from '@common/database/models/hd-external-activities.model';
import { HdItemsDataModel } from '@common/database/models/hd-items-data.model';
import { HdOtherActivitiesModel } from '@common/database/models/hd-other-activities.model';
import { HdTopInfoModel } from '@common/database/models/hd-top-info.model';
import { HdTotalActivitiesModel } from '@common/database/models/hd-total-activities.model';
import { HdTableInfoModel } from '@common/database/models/hd-table-info.model';
import { MdExternalActivitiesModel } from '@common/database/models/md-external-activities.model';
import { MdOtherActivitiesModel } from '@common/database/models/md-other-activities.model';
import { MdTotalActivitiesModel } from '@common/database/models/md-total-activities.model';
import { MdItemsDataModel } from '@common/database/models/md-items-data.model';
import { MdTableInfoModel } from '@common/database/models/md-table-info.model';
import { MdTopInfoModel } from '@common/database/models/md-top-info.model';
import { ObjectiveEdge } from './objective-edge.model';
import { ExItemsDataModel } from './ex-items-data.model';
import { ExGeneralMetricsModel } from './ex-general-metrics.model';
import { ExTopInfoModel } from './ex-top-info.model';
import { DashboardObjectiveDataModel } from './dashboard-objective-data.model';
import { HdObjectiveModel } from './hd-objectives.model';
import { MdObjectiveModel } from './md-objectives.model';
import { ActivityDuplicationGroup } from './activity-duplication-group.model';
import { ActivityDuplicate } from './activity-duplicate.model';
import { WorkProgram } from './work-program.model';
import { WorkProgramToDepartment } from './work-programs-to-departments.model';
import { WorkProgramToDivision } from './work-programs-to-divisions.model';
import { WorkEntity } from './work-entity.model';
import { WorkEntityType } from './work-entity-type.model';
import { WorkEntitiesToOperationPlans } from './work-entities-to-operation-plans.model';
import { WorkEntityStep } from './work-entity-step.model';
import { WorkEntityStepInfo } from './work-entity-step-info.model';
import { CrrDomain } from './crr-domain.model';
import { CrrSubcategory } from './crr-subcategory.model';
import { CrrGlSubheadVersion } from './crr-gl-subhead-version.model';
import { CrrGlSubhead } from './crr-gl-subhead.model';
import { CrrGlSubheadVersionRow } from './crr-gl-subhead-version-row.model';
import { Subsidiary } from './subsidiary.model';
import { WorkProgramToSubsidiary } from './work-programs-to-subsidiaries.model';

export const databaseModels = [
  User,
  Cluster,
  Division,
  JobTitle,
  Department,
  UserRole,
  RoleAssignment,
  OperationalPlanReview,
  Unit,
  ReviewFeedback,
  AssessmentLevel,
  Tier,
  TierOrganizationalLevel,
  UniqueShortNames,
  Objective,
  ObjectiveToDepartment,
  ObjectiveToDivision,
  ObjectivesToOperationPlans,
  TargetType,
  Measure,
  MeasureToOperationPlan,
  OpAttachment,
  ReviewFeedbackResponse,
  FAQ,
  SystemSetting,
  UploadedFile,
  DashboardDataModel,
  DashboardItemsDataModel,
  StuUserActivitiesModel,
  StuTableInfoModel,
  StuInternalActivitiesModel,
  StuExternalActivitiesModel,
  HdExternalActivityModel,
  HdItemsDataModel,
  HdOtherActivitiesModel,
  HdTopInfoModel,
  HdTotalActivitiesModel,
  HdTableInfoModel,
  MdExternalActivitiesModel,
  MdOtherActivitiesModel,
  MdTotalActivitiesModel,
  MdItemsDataModel,
  MdTableInfoModel,
  MdTopInfoModel,
  ObjectiveEdge,
  ExItemsDataModel,
  ExGeneralMetricsModel,
  ExTopInfoModel,
  DashboardObjectiveDataModel,
  HdObjectiveModel,
  MdObjectiveModel,
  ActivityDuplicationGroup,
  ActivityDuplicate,
  WorkProgram,
  WorkProgramToDepartment,
  WorkProgramToDivision,
  WorkEntity,
  WorkEntityType,
  WorkEntitiesToOperationPlans,
  WorkEntityStep,
  WorkEntityStepInfo,
  CrrDomain,
  CrrSubcategory,
  CrrGlSubhead,
  CrrGlSubheadVersion,
  CrrGlSubheadVersionRow,
  Subsidiary,
  WorkProgramToSubsidiary,
];
