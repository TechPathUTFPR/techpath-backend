import * as bcrypt from 'bcryptjs';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { UsuariosService } from './usuarios.service.js';

function criarServico(senhaHash: string) {
  const prisma = {
    usuario: {
      findUnique: vi.fn().mockResolvedValue({ senhaHash }),
      update: vi.fn().mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({ id: 'user-1', ...data })),
    },
  };
  return { service: new UsuariosService(prisma as never), prisma };
}

describe('UsuariosService atualizar senha', () => {
  it('recusa senha atual incorreta', async () => {
    const senhaHash = await bcrypt.hash('senha-atual', 10);
    const { service } = criarServico(senhaHash);

    await expect(
      service.atualizar('user-1', { senhaAtual: 'senha-errada', senha: 'senha-nova' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('recusa nova senha igual à atual', async () => {
    const senhaHash = await bcrypt.hash('senha-atual', 10);
    const { service } = criarServico(senhaHash);

    await expect(
      service.atualizar('user-1', { senhaAtual: 'senha-atual', senha: 'senha-atual' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('permite nova senha diferente após validar a atual', async () => {
    const senhaHash = await bcrypt.hash('senha-atual', 10);
    const { service, prisma } = criarServico(senhaHash);

    await service.atualizar('user-1', { senhaAtual: 'senha-atual', senha: 'senha-nova' });

    const dados = prisma.usuario.update.mock.calls[0][0].data as { senhaHash: string };
    expect(await bcrypt.compare('senha-nova', dados.senhaHash)).toBe(true);
  });

  it('recusa e-mail sem domínio completo ao editar o cadastro', async () => {
    const { service, prisma } = criarServico('hash');

    for (const email of ['karolini@gmai', 'karolinibau06@gmail.c']) {
      await expect(service.atualizar('user-1', { email })).rejects.toBeInstanceOf(
        BadRequestException,
      );
    }
    expect(prisma.usuario.update).not.toHaveBeenCalled();
  });
});
