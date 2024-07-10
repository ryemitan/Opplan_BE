import { User } from '@common/database/models/user.model';
import { CreateUserDto } from '@modules/user/dto/user.dto';
import { Body, Controller, Get, Post } from '@nestjs/common';
import { UserService } from '@modules/user/user.service';

@Controller('user')
export class UserController {
  constructor(protected readonly usersService: UserService) {}

  @Get('/hello')
  hello(): string {
    return this.usersService.hello();
  }

  @Post()
  create(@Body() createUserDto: CreateUserDto) {
    return this.usersService.create(createUserDto);
  }

  @Get('/')
  findAllUsers(): Promise<User[]> {
    return this.usersService.findAll();
  }
}
