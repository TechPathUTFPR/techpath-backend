import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service.js';
import { createFakePrismaUsuarios } from '../testing/fake-prisma-usuarios.js';
import { UsersService } from './users.service.js';

describe('UsersService', () => {
  let usersService: UsersService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: PrismaService, useValue: createFakePrismaUsuarios() },
      ],
    }).compile();

    usersService = module.get<UsersService>(UsersService);
  });

  describe('register', () => {
    it('creates a user and never returns the password hash', async () => {
      const user = await usersService.register({
        name: 'Gabriel',
        email: 'gabriel@example.com',
        password: 'super-secret',
      });

      expect(user).toMatchObject({
        name: 'Gabriel',
        email: 'gabriel@example.com',
      });
      expect(user).not.toHaveProperty('passwordHash');
      expect(user.id).toEqual(expect.any(String));
    });

    it('normalizes the e-mail to lower case', async () => {
      const user = await usersService.register({
        name: 'Gabriel',
        email: 'Gabriel@Example.com',
        password: 'super-secret',
      });

      expect(user.email).toBe('gabriel@example.com');
    });

    it('throws ConflictException for a duplicate e-mail', async () => {
      await usersService.register({
        name: 'Gabriel',
        email: 'gabriel@example.com',
        password: 'super-secret',
      });

      await expect(
        usersService.register({
          name: 'Outro Gabriel',
          email: 'gabriel@example.com',
          password: 'another-secret',
        }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('throws BadRequestException for an invalid e-mail', async () => {
      await expect(
        usersService.register({
          name: 'Gabriel',
          email: 'not-an-email',
          password: 'super-secret',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('throws BadRequestException for a short password', async () => {
      await expect(
        usersService.register({
          name: 'Gabriel',
          email: 'gabriel@example.com',
          password: '123',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('throws BadRequestException for a missing name', async () => {
      await expect(
        usersService.register({
          name: '  ',
          email: 'gabriel@example.com',
          password: 'super-secret',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('validateCredentials', () => {
    beforeEach(async () => {
      await usersService.register({
        name: 'Gabriel',
        email: 'gabriel@example.com',
        password: 'super-secret',
      });
    });

    it('returns the public user for correct credentials', async () => {
      const user = await usersService.validateCredentials({
        email: 'gabriel@example.com',
        password: 'super-secret',
      });

      expect(user.email).toBe('gabriel@example.com');
      expect(user).not.toHaveProperty('passwordHash');
    });

    it('is case-insensitive on the e-mail', async () => {
      const user = await usersService.validateCredentials({
        email: 'Gabriel@Example.com',
        password: 'super-secret',
      });

      expect(user.email).toBe('gabriel@example.com');
    });

    it('throws UnauthorizedException for a wrong password', async () => {
      await expect(
        usersService.validateCredentials({
          email: 'gabriel@example.com',
          password: 'wrong-password',
        }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('throws UnauthorizedException for an unknown e-mail', async () => {
      await expect(
        usersService.validateCredentials({
          email: 'unknown@example.com',
          password: 'super-secret',
        }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });
  });

  describe('update / remove (PATCH e DELETE /users/me)', () => {
    let id: string;

    beforeEach(async () => {
      id = (
        await usersService.register({
          name: 'Gabriel',
          email: 'gabriel@example.com',
          password: 'super-secret',
        })
      ).id;
    });

    it('updates name and e-mail', async () => {
      const user = await usersService.update(id, {
        name: 'Gabriel Z',
        email: 'GZ@Example.com',
      });
      expect(user).toMatchObject({ name: 'Gabriel Z', email: 'gz@example.com' });
    });

    it('refuses an e-mail used by another user', async () => {
      await usersService.register({
        name: 'Outro',
        email: 'outro@example.com',
        password: 'super-secret',
      });
      await expect(
        usersService.update(id, { email: 'outro@example.com' }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('changes the password only with the current password', async () => {
      await expect(
        usersService.update(id, { password: 'nova-senha-123', currentPassword: 'errada' }),
      ).rejects.toBeInstanceOf(BadRequestException);

      await usersService.update(id, {
        password: 'nova-senha-123',
        currentPassword: 'super-secret',
      });
      const user = await usersService.validateCredentials({
        email: 'gabriel@example.com',
        password: 'nova-senha-123',
      });
      expect(user.id).toBe(id);
    });

    it('removes the account', async () => {
      await usersService.remove(id);
      await expect(usersService.findById(id)).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
