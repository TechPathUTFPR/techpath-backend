import { BadRequestException } from '@nestjs/common';
import { lerPaginacao, montarPagina } from './pagination.js';

describe('paginação', () => {
  it('usa page=1 e limit=20 por padrão', () => {
    expect(lerPaginacao({})).toEqual({ page: 1, limit: 20, skip: 0, take: 20 });
  });

  it('calcula skip a partir de page e limit', () => {
    expect(lerPaginacao({ page: '3', limit: '10' })).toMatchObject({
      skip: 20,
      take: 10,
    });
  });

  it.each([
    { page: '0' },
    { page: 'abc' },
    { limit: '0' },
    { limit: '101' },
    { limit: '1.5' },
  ])('rejeita parâmetros inválidos %o', (query) => {
    expect(() => lerPaginacao(query)).toThrow(BadRequestException);
  });

  it('monta a resposta com meta', () => {
    const pagina = montarPagina(['a', 'b'], 45, lerPaginacao({ limit: '20' }));
    expect(pagina.meta).toEqual({ page: 1, limit: 20, total: 45, totalPages: 3 });
  });
});
