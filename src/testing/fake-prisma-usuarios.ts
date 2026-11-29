import { randomUUID } from 'node:crypto';

type Row = {
  id: string;
  nome: string;
  email: string;
  senhaHash: string;
  criadoEm: Date;
};

/** Fake em memória de `prisma.usuario` para testes unitários do UsersService. */
export function createFakePrismaUsuarios() {
  const rows: Row[] = [];
  const unique = (email: string, exceptId?: string) => {
    if (rows.some((r) => r.email === email && r.id !== exceptId)) {
      throw Object.assign(new Error('Unique constraint'), { code: 'P2002' });
    }
  };
  return {
    rows,
    usuario: {
      findUnique: async ({ where }: { where: { id?: string; email?: string } }) =>
        rows.find((r) => (where.id ? r.id === where.id : r.email === where.email)) ?? null,
      create: async ({ data }: { data: Omit<Row, 'id' | 'criadoEm'> }) => {
        unique(data.email);
        const row = { ...data, id: randomUUID(), criadoEm: new Date() };
        rows.push(row);
        return row;
      },
      update: async ({ where, data }: { where: { id: string }; data: Partial<Row> }) => {
        const row = rows.find((r) => r.id === where.id)!;
        if (data.email) unique(data.email, row.id);
        Object.assign(row, data);
        return row;
      },
      deleteMany: async ({ where }: { where: { id: string } }) => {
        const index = rows.findIndex((r) => r.id === where.id);
        if (index < 0) return { count: 0 };
        rows.splice(index, 1);
        return { count: 1 };
      },
    },
  };
}
