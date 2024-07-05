// Do not forget to remove
export class User {
  public id: number;
  public name: string;
  public email: string;
  public departmentId: number;
  public isSupremeUser: boolean;

  constructor(id: number) {
    this.id = id;
    this.name = 'John';
    this.email = 'john@example.com';
    this.departmentId = 15;
    this.isSupremeUser = false;
  }
}
