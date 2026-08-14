import {
  AllowNull,
  Column,
  DataType,
  Default,
  Model,
  Table,
} from 'sequelize-typescript';

@Table({
  tableName: 'hd_items_data',
  timestamps: false,
})
export class HdItemsDataModel extends Model<HdItemsDataModel> {
  @AllowNull
  @Column(DataType.INTEGER)
  year?: number;

  @AllowNull
  @Column(DataType.TEXT)
  status?: string;

  @Default(false)
  @Column(DataType.BOOLEAN)
  tier_1!: boolean;

  @Default(false)
  @Column(DataType.BOOLEAN)
  tier_25!: boolean;

  @Default(false)
  @Column(DataType.BOOLEAN)
  tier_2!: boolean;

  @Default(false)
  @Column(DataType.BOOLEAN)
  tier_3!: boolean;

  @Column(DataType.INTEGER)
  tier_id?: number;

  @AllowNull
  @Column(DataType.TEXT)
  email?: string;

  @Column(DataType.INTEGER)
  department_id!: number;

  @AllowNull
  @Column(DataType.TEXT)
  type?: string;

  @AllowNull
  @Column(DataType.TEXT)
  activities_status?: string;
}
