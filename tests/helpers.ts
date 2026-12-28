/** Сховище в пам'яті замість localStorage і sessionStorage */
export function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, String(value));
    },
  };
}

export const stockOf = (quantity: number) => ({ getStock: () => quantity });

export const A = { id: 1, name: 'A', price: 100, weight: 0.5 };
export const B = { id: 2, name: 'B', price: 50, weight: 1 };
export const kyiv = { city: 'Київ' };
export const lviv = { city: 'Львів' };
