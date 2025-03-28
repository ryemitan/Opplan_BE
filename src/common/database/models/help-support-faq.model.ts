import {
    Column,
    Model,
    Table,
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
    
      @Column({ allowNull: false })
      title: string;
    
      @Column({ allowNull: false })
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
      
    