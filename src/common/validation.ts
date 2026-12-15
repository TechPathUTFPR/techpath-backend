import { BadRequestException } from '@nestjs/common';

/**
 * E-mail no formato usuario@dominio.tld:
 * - parte local com letras, números e . _ % + - (sem começar/terminar com ponto e sem "..");
 * - domínio com um ou mais rótulos separados por ponto;
 * - final (TLD) com pelo menos 2 letras, então "nome@gmai" e "nome@gmail.c" são recusados.
 */
const EMAIL_REGEX =
  /^([A-Za-z0-9._%+-]{1,64})@((?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63})$/;

export function emailValido(valor: string): boolean {
  if (valor.length > 254) return false;
  const partes = EMAIL_REGEX.exec(valor);
  if (!partes) return false;
  const local = partes[1];
  return !local.startsWith('.') && !local.endsWith('.') && !local.includes('..');
}
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Validador simples de corpo de requisição (sem dependências externas).
 *
 * Cada método lê um campo do body, valida e devolve o valor já tipado.
 * Os erros são acumulados e lançados todos juntos em `lancarSeInvalido()`
 * como um único 400 Bad Request com a lista de mensagens.
 */
export class Validador {
  private readonly erros: string[] = [];
  private readonly body: Record<string, unknown>;

  constructor(body: unknown) {
    this.body =
      body !== null && typeof body === 'object' && !Array.isArray(body)
        ? (body as Record<string, unknown>)
        : {};
  }

  tem(campo: string): boolean {
    return this.body[campo] !== undefined;
  }

  texto(
    campo: string,
    opts: { obrigatorio?: boolean; min?: number; max?: number } = {},
  ): string | undefined {
    const { obrigatorio = true, min = 1, max = 255 } = opts;
    const valor = this.body[campo];

    if (valor === undefined || valor === null) {
      if (obrigatorio) this.erros.push(`${campo} é obrigatório.`);
      return undefined;
    }
    if (typeof valor !== 'string') {
      this.erros.push(`${campo} deve ser um texto.`);
      return undefined;
    }
    const limpo = valor.trim();
    if (limpo.length < min || limpo.length > max) {
      this.erros.push(`${campo} deve ter entre ${min} e ${max} caracteres.`);
      return undefined;
    }
    return limpo;
  }

  /** Texto opcional que também aceita `null` (para limpar o campo). */
  textoOuNulo(campo: string, max = 1000): string | null | undefined {
    if (this.body[campo] === null) return null;
    return this.texto(campo, { obrigatorio: false, min: 0, max });
  }

  email(campo = 'email', obrigatorio = true): string | undefined {
    const valor = this.texto(campo, { obrigatorio, max: 254 });
    if (valor === undefined) return undefined;
    if (!emailValido(valor)) {
      this.erros.push(`${campo} deve ser um e-mail válido.`);
      return undefined;
    }
    return valor.toLowerCase();
  }

  senha(campo = 'senha', obrigatorio = true): string | undefined {
    const valor = this.body[campo];
    if (valor === undefined || valor === null) {
      if (obrigatorio) this.erros.push(`${campo} é obrigatório.`);
      return undefined;
    }
    if (typeof valor !== 'string' || valor.length < 6 || valor.length > 72) {
      this.erros.push(`${campo} deve ter entre 6 e 72 caracteres.`);
      return undefined;
    }
    return valor;
  }

  /**
   * Senha digitada só para conferir com a salva (ex.: senha atual).
   * Não aplica a regra de tamanho da senha nova: qualquer valor errado
   * deve resultar em "Senha atual incorreta.", e não em erro de formato.
   */
  senhaParaConferir(campo: string): string | undefined {
    const valor = this.body[campo];
    if (valor === undefined || valor === null || valor === '') return undefined;
    if (typeof valor !== 'string' || valor.length > 72) {
      this.erros.push('Senha atual incorreta.');
      return undefined;
    }
    return valor;
  }

  inteiro(
    campo: string,
    opts: { obrigatorio?: boolean; min?: number; max?: number } = {},
  ): number | undefined {
    const { obrigatorio = true, min = -1_000_000, max = 1_000_000 } = opts;
    const valor = this.body[campo];

    if (valor === undefined || valor === null) {
      if (obrigatorio) this.erros.push(`${campo} é obrigatório.`);
      return undefined;
    }
    if (typeof valor !== 'number' || !Number.isInteger(valor)) {
      this.erros.push(`${campo} deve ser um número inteiro.`);
      return undefined;
    }
    if (valor < min || valor > max) {
      this.erros.push(`${campo} deve estar entre ${min} e ${max}.`);
      return undefined;
    }
    return valor;
  }

  /** Número decimal (ex.: peso 1.5), com no máximo `casas` casas decimais. */
  decimal(
    campo: string,
    opts: { obrigatorio?: boolean; min?: number; max?: number; casas?: number } = {},
  ): number | undefined {
    const { obrigatorio = false, min = 0, max = 99.99, casas = 2 } = opts;
    const valor = this.body[campo];
    if (valor === undefined || valor === null) {
      if (obrigatorio) this.erros.push(`${campo} é obrigatório.`);
      return undefined;
    }
    const decimais = typeof valor === 'number' ? (String(valor).split('.')[1] ?? '').length : 0;
    if (typeof valor !== 'number' || !Number.isFinite(valor) || decimais > casas) {
      this.erros.push(`${campo} deve ser um número com até ${casas} casas decimais.`);
      return undefined;
    }
    if (valor <= min || valor > max) {
      this.erros.push(`${campo} deve ser maior que ${min} e até ${max}.`);
      return undefined;
    }
    return valor;
  }

  /** Registra um erro de validação personalizado. */
  erro(mensagem: string): void {
    this.erros.push(mensagem);
  }

  booleano(campo: string, obrigatorio = false): boolean | undefined {
    const valor = this.body[campo];
    if (valor === undefined) {
      if (obrigatorio) this.erros.push(`${campo} é obrigatório.`);
      return undefined;
    }
    if (typeof valor !== 'boolean') {
      this.erros.push(`${campo} deve ser true ou false.`);
      return undefined;
    }
    return valor;
  }

  uuid(campo: string, obrigatorio = true): string | undefined {
    const valor = this.body[campo];
    if (valor === undefined || valor === null) {
      if (obrigatorio) this.erros.push(`${campo} é obrigatório.`);
      return undefined;
    }
    if (typeof valor !== 'string' || !UUID_REGEX.test(valor)) {
      this.erros.push(`${campo} deve ser um UUID válido.`);
      return undefined;
    }
    return valor;
  }

  /** UUID opcional que também aceita `null` (para limpar a referência). */
  uuidOuNulo(campo: string): string | null | undefined {
    if (this.body[campo] === null) return null;
    return this.uuid(campo, false);
  }

  /** Data ISO 8601 (ex.: 2000-05-31 ou 2000-05-31T00:00:00Z). */
  data(campo: string, obrigatorio = false): Date | null | undefined {
    const valor = this.body[campo];
    if (valor === undefined) {
      if (obrigatorio) this.erros.push(`${campo} é obrigatório.`);
      return undefined;
    }
    if (valor === null) return null;
    const data = typeof valor === 'string' ? new Date(valor) : undefined;
    if (!data || Number.isNaN(data.getTime())) {
      this.erros.push(`${campo} deve ser uma data válida (ISO 8601).`);
      return undefined;
    }
    return data;
  }

  opcao<T extends string>(
    campo: string,
    permitidos: readonly T[],
    obrigatorio = true,
  ): T | undefined {
    const valor = this.body[campo];
    if (valor === undefined || valor === null) {
      if (obrigatorio) this.erros.push(`${campo} é obrigatório.`);
      return undefined;
    }
    if (typeof valor !== 'string' || !permitidos.includes(valor as T)) {
      this.erros.push(`${campo} deve ser um de: ${permitidos.join(', ')}.`);
      return undefined;
    }
    return valor as T;
  }

  lancarSeInvalido(): void {
    if (this.erros.length > 0) {
      throw new BadRequestException(this.erros);
    }
  }
}

/** Remove chaves `undefined` para que o Prisma não tente atualizar o campo. */
export function semUndefined<T extends Record<string, unknown>>(
  objeto: T,
): Partial<T> {
  return Object.fromEntries(
    Object.entries(objeto).filter(([, valor]) => valor !== undefined),
  ) as Partial<T>;
}

/** Garante que o corpo enviado não está vazio em um PATCH. */
export function exigirAlgumCampo(dados: Record<string, unknown>): void {
  if (Object.keys(dados).length === 0) {
    throw new BadRequestException('Envie ao menos um campo para atualizar.');
  }
}
