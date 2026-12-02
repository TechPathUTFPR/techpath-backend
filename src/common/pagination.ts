import { BadRequestException } from '@nestjs/common';

export interface PaginaQuery {
  page?: string;
  limit?: string;
}

export interface PaginaParams {
  page: number;
  limit: number;
  skip: number;
  take: number;
}

export interface Pagina<T> {
  data: T[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

const LIMITE_PADRAO = 20;
const LIMITE_MAXIMO = 100;

/** Converte ?page=&limit= em parâmetros de paginação validados. */
export function lerPaginacao(query: PaginaQuery): PaginaParams {
  const page = query.page === undefined ? 1 : Number(query.page);
  const limit = query.limit === undefined ? LIMITE_PADRAO : Number(query.limit);

  if (!Number.isInteger(page) || page < 1) {
    throw new BadRequestException('page deve ser um inteiro maior que 0.');
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > LIMITE_MAXIMO) {
    throw new BadRequestException(
      `limit deve ser um inteiro entre 1 e ${LIMITE_MAXIMO}.`,
    );
  }

  return { page, limit, skip: (page - 1) * limit, take: limit };
}

export function montarPagina<T>(
  data: T[],
  total: number,
  { page, limit }: PaginaParams,
): Pagina<T> {
  return {
    data,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}
