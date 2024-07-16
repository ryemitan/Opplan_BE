import { User } from './user.model';
import { Cluster } from './cluster.model';
import { ClusterPersonalAssistant } from './cluster-personal-assistant.model';
import { ClusterSpecialAssistant } from '@common/database/models/cluster-special-assistant.model';
import { ClusterDelegatedAuthority } from '@common/database/models/cluster-delegated-authority.model';

export const databaseModels = [
  User,
  ClusterPersonalAssistant,
  Cluster,
  ClusterSpecialAssistant,
  ClusterDelegatedAuthority,
];
