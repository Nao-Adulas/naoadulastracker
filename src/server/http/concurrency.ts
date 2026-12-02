/**
 * Executa `mapper` para cada item respeitando um limite de concorrência,
 * preservando a ordem original dos resultados.
 */
export async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  mapper: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function worker(): Promise<void> {
    while (true) {
      const index = nextIndex;
      nextIndex += 1;
      if (index >= items.length) return;
      results[index] = await mapper(items[index], index);
    }
  }

  const workers = Array.from({ length: Math.min(Math.max(limit, 1), items.length) }, () =>
    worker()
  );
  await Promise.all(workers);

  return results;
}
