import { Column, DataType, Default, Model, Table } from 'sequelize-typescript';

@Table({ tableName: 'ex_items_data', timestamps: false })
export class ExItemsDataModel extends Model<ExItemsDataModel> {
  @Column(DataType.INTEGER)
  year?: number;

  @Column(DataType.STRING)
  status?: string;

  @Default(false)
  @Column(DataType.BOOLEAN)
  tier_1?: boolean;

  @Default(false)
  @Column(DataType.BOOLEAN)
  tier_25?: boolean;

  @Default(false)
  @Column(DataType.BOOLEAN)
  tier_2?: boolean;

  @Default(false)
  @Column(DataType.BOOLEAN)
  tier_3?: boolean;

  @Column(DataType.INTEGER)
  tier_id?: number;

  @Column(DataType.STRING)
  email?: string;

  @Column(DataType.INTEGER)
  department_id?: number;

  @Column(DataType.INTEGER)
  division_id?: number;

  @Column(DataType.INTEGER)
  cluster_id?: number;

  @Column(DataType.STRING)
  division_name?: string;

  @Column(DataType.STRING)
  department_name?: string;

  @Column({ field: 'type', type: DataType.STRING })
  type?: string;

  @Column(DataType.STRING)
  activities_status?: string;
}
