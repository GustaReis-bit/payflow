import { Body, Controller, Get, Param, Patch } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { z } from 'zod';
import { CurrentUser, Roles } from '../auth/access.js';
import {
  publicUserSchema,
  updateUserSchema,
  userIdSchema,
  type PublicUser,
  type UpdateUserInput,
} from './user.schemas.js';
import { UsersService } from './users.service.js';

@ApiTags('users')
@ApiBearerAuth()
@ApiForbiddenResponse({ description: 'Exige o papel administrator' })
@Roles('administrator')
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @ApiOperation({ summary: 'Lista os usuários' })
  @ApiOkResponse({ standardSchema: z.array(publicUserSchema) })
  list(): Promise<PublicUser[]> {
    return this.users.list();
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Altera o papel ou a situação de um usuário' })
  @ApiOkResponse({ standardSchema: publicUserSchema })
  @ApiConflictResponse({ description: 'Deixaria o sistema sem administrator ativo' })
  update(
    @Param('id', { schema: userIdSchema }) id: string,
    @Body({ schema: updateUserSchema }) data: UpdateUserInput,
    @CurrentUser() actor: PublicUser,
  ): Promise<PublicUser> {
    return this.users.update(id, data, actor.id);
  }
}
