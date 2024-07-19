export interface IManipulateClusterRequest {
  shortName: string;
  fullName: string;
  executive: number;
  personalAssistant: number[];
  specialAssistant: number[];
  delegatedAuthority: number[];
  officeManager?: number[];
}
