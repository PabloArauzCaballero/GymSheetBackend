import { exerciseFilterSchema, exerciseOrders } from './exercises.schemas';

describe('exerciseFilterSchema orden=catalogo (E04)', () => {
  it('acepta el orden del catálogo completo en reposo y lo expone como order', () => {
    const parsed = exerciseFilterSchema.parse({ orden: 'catalogo', page: '2', pageSize: '30' });
    expect(parsed.order).toBe('catalogo');
    expect(parsed.page).toBe(2);
  });

  it('mantiene los órdenes anteriores (las apps instaladas no se rompen)', () => {
    expect(exerciseOrders).toEqual(expect.arrayContaining(['relevancia', 'nombre', 'populares', 'recientes', 'masUsados']));
  });

  it('rechaza un orden desconocido', () => {
    expect(exerciseFilterSchema.safeParse({ orden: 'azar' }).success).toBe(false);
  });
});
