import {
    Column,
    Model,
    Table,
    DataType
  } from 'sequelize-typescript';

@Table({ 
    tableName: 'help_support_faq',
    timestamps: true,
 })
export class FAQ extends Model {
    @Column({
        primaryKey: true,
        autoIncrement: true,
      })
      id: number;
    
      @Column({ type: DataType.STRING(300), allowNull: false })
      title: string;
    
      @Column({ type: DataType.STRING(900), allowNull: false })
      description: string;
    
      @Column({
        allowNull: false,
        defaultValue: true,
      })
      isShown: boolean;

      @Column({
        allowNull: false,
        defaultValue: 0,
      })
      position: number;
}
      
    