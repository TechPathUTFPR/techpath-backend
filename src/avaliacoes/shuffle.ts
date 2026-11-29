/** Fisher–Yates. `random` é injetável para os testes. */
export function shuffle<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * RN13: uma área só entra no questionário se estiver ativa e tiver ao menos
 * `minPerArea` perguntas ativas. Devolve as perguntas elegíveis.
 */
export function eligibleQuestions<
  Q extends { ativa: boolean; area: { codigo: string; ativa: boolean } },
>(questions: readonly Q[], minPerArea = 5): Q[] {
  const activeByArea = new Map<string, number>();
  for (const q of questions) {
    if (q.ativa && q.area.ativa) {
      activeByArea.set(q.area.codigo, (activeByArea.get(q.area.codigo) ?? 0) + 1);
    }
  }
  return questions.filter(
    (q) => q.ativa && q.area.ativa && (activeByArea.get(q.area.codigo) ?? 0) >= minPerArea,
  );
}
