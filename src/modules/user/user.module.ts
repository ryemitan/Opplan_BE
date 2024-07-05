import { Module } from '@nestjs/common';
import { UserController } from '@modules/user/user.controller';
import { UserService } from '@modules/user/user.service';
import { DatabaseModule } from '@modules/app-database/database.module';
import { MongooseModule } from '@nestjs/mongoose';
import { User, UserSchema } from '@modules/user/schemas/user.schema';
import { UserRepository } from '@modules/user/user.repository';

@Module({
  imports: [
    DatabaseModule,
    MongooseModule.forFeature([{ name: User.name, schema: UserSchema }]),
  ],
  providers: [UserService, UserRepository],
  controllers: [UserController],
})
export class UserModule {}
