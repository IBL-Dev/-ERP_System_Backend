import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { SessionAuthGuard } from '../../common/guards/session-auth.guard.js';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import type { SessionSettings } from '../../config/session.config.js';
import { RoleName } from '../roles/enums/role-name.enum.js';
import { AuthService } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';

@Controller('api/auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly config: ConfigService,
  ) {}

  /** POST /api/auth/login - stricter limit: 10 attempts per minute per IP. */
  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async login(@Body() dto: LoginDto, @Req() request: Request) {
    const user = await this.authService.login(dto, request);
    return { message: 'Login successful', user };
  }

  /**
   * POST /api/auth/register - internal use only. There is no public
   * sign-up: only a logged-in super_admin or admin can create accounts.
   */
  @Post('register')
  @UseGuards(SessionAuthGuard, RolesGuard)
  @Roles(RoleName.SUPER_ADMIN, RoleName.ADMIN)
  async register(
    @Body() dto: RegisterDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const user = await this.authService.register(dto, actor);
    return { message: 'User created successfully', user };
  }

  /** POST /api/auth/logout - safe to call even when not logged in. */
  @Post('logout')
  @HttpCode(200)
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.authService.logout(request);

    const session = this.config.getOrThrow<SessionSettings>('session');
    // Must use the same cookie attributes as when it was set.
    response.clearCookie(session.name, {
      httpOnly: true,
      sameSite: 'lax',
      secure: session.secureCookie,
      path: '/',
    });
    return { message: 'Logout successful' };
  }

  /** GET /api/auth/me - the currently logged-in user. */
  @Get('me')
  @UseGuards(SessionAuthGuard)
  async me(@CurrentUser() current: AuthenticatedUser) {
    const user = await this.authService.getUserResponse(current.id);
    return { user };
  }
}
