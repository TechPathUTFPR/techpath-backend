import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';

interface PrismaLikeError {
  code?: string;
  meta?: { target?: unknown; field_name?: unknown };
}

/**
 * Traduz erros do Prisma para códigos HTTP coerentes. Exceções HTTP do Nest
 * (400, 401, 403, 404...) passam inalteradas; qualquer outro erro vira 500
 * sem vazar detalhes internos.
 *
 *  P2002 (violação de unicidade)      -> 409 Conflict
 *  P2003 (violação de chave estrangeira) -> 409 Conflict
 *  P2025 (registro não encontrado)    -> 404 Not Found
 */
@Catch()
export class PrismaExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(PrismaExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();

    if (exception instanceof HttpException) {
      return response
        .status(exception.getStatus())
        .json(exception.getResponse());
    }

    const erro = exception as PrismaLikeError;
    const mapa: Record<string, [number, string]> = {
      P2002: [HttpStatus.CONFLICT, 'Já existe um registro com esses dados.'],
      P2003: [
        HttpStatus.CONFLICT,
        'Operação viola um relacionamento com outro registro.',
      ],
      P2025: [HttpStatus.NOT_FOUND, 'Registro não encontrado.'],
    };

    if (erro?.code && mapa[erro.code]) {
      const [statusCode, message] = mapa[erro.code];
      return response
        .status(statusCode)
        .json({ statusCode, message, error: HttpStatus[statusCode] });
    }

    this.logger.error(exception);
    return response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Erro interno do servidor.',
      error: 'Internal Server Error',
    });
  }
}
