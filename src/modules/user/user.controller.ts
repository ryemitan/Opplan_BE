import { User } from '@common/database/models/user.model';
import { GetUser } from '@common/decorators/get-user.decorator';
import { CheckPermission } from '@common/decorators/permission.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { OktaAuthGuard } from '@common/guards/okta-auth.guard';
import { unauthorizedExceptionResponse } from '@common/response-samples/auth.response';
import { commonValidationErrorResponse } from '@common/response-samples/common.response';
import { IdDtoPG } from '@common/validation/common.dto';
import { UpdateUserDto } from '@modules/user/dto/update-user.dto';
import { CreateUserDto } from '@modules/user/dto/user.dto';
import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  Delete,
  Param,
  UseGuards,
  Put,
} from '@nestjs/common';
import { UserService } from '@modules/user/user.service';
import { ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  createUserResponse,
  deleteUserResponse,
  getManPowerResponse,
  getUsersResponse,
  activateUserResponse,
  updateUserResponse,
  userEmailExists,
  userEmployeeIdExists,
  userGetMeResponse,
} from '@common/response-samples/user.response';
import { GetUserDto } from '@modules/user/dto/get-user.dto';
import { UserPermissionEntity } from '@common/permissions/entities';

@ApiTags('User')
@Controller('user')
export class UserController {
  constructor(protected readonly usersService: UserService) {}

  @Post()
  @ApiResponse(createUserResponse)
  @ApiResponse(unauthorizedExceptionResponse)
  @ApiResponse(commonValidationErrorResponse)
  @ApiResponse(userEmailExists)
  @ApiResponse(userEmployeeIdExists)
  @CheckPermission(EPermissionAction.MANIPULATE_USER, UserPermissionEntity)
  async create(
    @Body() createUserDto: CreateUserDto,
    @GetUser() sessionUser: User,
  ) {
    return this.usersService.create(createUserDto, sessionUser);
  }

  @Get('/me')
  @UseGuards(OktaAuthGuard)
  @ApiResponse(userGetMeResponse)
  @ApiResponse(unauthorizedExceptionResponse)
  async getMe(@GetUser() user: User) {
    return this.usersService.getUserWithNestedAssignments(user.id);
  }

  @Get('/shortname')
  @UseGuards(OktaAuthGuard)
  @ApiResponse(userGetMeResponse)
  @ApiResponse(unauthorizedExceptionResponse)
  async getTierShortName(@GetUser() user: User) {
    return this.usersService.getTierShortNameForAssignment(user.id);
  }

  @Get()
  @ApiResponse(getUsersResponse)
  @ApiResponse(unauthorizedExceptionResponse)
  @ApiResponse(commonValidationErrorResponse)
  @CheckPermission(EPermissionAction.READ_USER, UserPermissionEntity)
  async findAllUsers(@Query() data: GetUserDto) {
    return this.usersService.findAll(data);
  }

  @Get('/manpower')
  @ApiResponse(getManPowerResponse)
  @ApiResponse(unauthorizedExceptionResponse)
  @ApiResponse(commonValidationErrorResponse)
  @CheckPermission(EPermissionAction.GET_MAN_POWER, UserPermissionEntity)
  async getManPower(@Query() data: GetUserDto) {
    return this.usersService.getManPower(data);
  }

  @Put('/:id')
  @ApiResponse(updateUserResponse)
  @ApiResponse(userEmailExists)
  @ApiResponse(userEmployeeIdExists)
  @ApiResponse(unauthorizedExceptionResponse)
  @ApiResponse(commonValidationErrorResponse)
  @CheckPermission(EPermissionAction.MANIPULATE_USER, UserPermissionEntity)
  async update(
    @GetUser() sessionUser: User,
    @Param() query: IdDtoPG,
    @Body() data: UpdateUserDto,
  ) {
    return this.usersService.update(sessionUser, query.id, data);
  }

  @Delete('/:id')
  @ApiResponse(deleteUserResponse)
  @ApiResponse(unauthorizedExceptionResponse)
  @ApiResponse(commonValidationErrorResponse)
  @CheckPermission(EPermissionAction.MANIPULATE_USER, UserPermissionEntity)
  async deactivate(@GetUser() sessionUser: User, @Param() query: IdDtoPG) {
    return this.usersService.deactivate(sessionUser, query.id);
  }

  @Post('/activate/:id')
  @UseGuards(OktaAuthGuard)
  @CheckPermission(EPermissionAction.MANIPULATE_USER, UserPermissionEntity)
  @ApiResponse(activateUserResponse)
  @ApiResponse(unauthorizedExceptionResponse)
  @ApiResponse(commonValidationErrorResponse)
  async activate(@GetUser() sessionUser: User, @Param() dto: IdDtoPG) {
    return this.usersService.activate(sessionUser, dto.id);
  }

  @Post('/logout')
  @UseGuards(OktaAuthGuard)
  @ApiResponse({ status: 200, description: 'Logout successful' })
  @ApiResponse(unauthorizedExceptionResponse)
  async logout(@GetUser() sessionUser: User): Promise<void> {
    await this.usersService.logoutAndAudit(sessionUser);
  }
}
