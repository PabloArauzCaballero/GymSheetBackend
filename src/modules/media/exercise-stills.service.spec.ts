import { createHash } from 'crypto';
import { ExerciseMediaModel } from '../exercises/exercise-media.model';
import { ExerciseModel } from '../exercises/exercise.model';
import { exerciseStillsManifestSchema } from './exercise-stills';
import { ExerciseStillsService } from './exercise-stills.service';
import { licenseRequiresAttribution } from './exercise-media-license';
import { MediaStorageProvider } from './media-storage.port';

const jpeg = (width: number, height: number): Buffer =>
  Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, height >> 8, height & 0xff, width >> 8, width & 0xff, 0x03, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
const sha = (buffer: Buffer) => createHash('sha256').update(buffer).digest('hex');

describe('ExerciseStillsService', () => {
  const hd = jpeg(1700, 1134);
  const base = {
    source: 'RobinJue/free-exercise-animations',
    attribution: '© 2026 Robin Jüngerich · Exercise Animations · CC BY 4.0',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    licenseVerified: true,
    reviewNote: 'Autoría y términos revisados el 2026-12-30.',
    stills: [{ exerciseExternalId: '0739', exerciseName: 'sled 45° leg press', externalId: 'stills:leg-press:0', file: 'leg-press.jpg', sha256: sha(hd) }],
  };
  const manifest = exerciseStillsManifestSchema.parse(base);
  const exercises = { findAll: jest.fn() };
  const media = { findOne: jest.fn(), count: jest.fn(), create: jest.fn() };
  const storage = { upload: jest.fn() };
  const service = new ExerciseStillsService(
    exercises as unknown as typeof ExerciseModel,
    media as unknown as typeof ExerciseMediaModel,
    storage as unknown as MediaStorageProvider,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    exercises.findAll.mockResolvedValue([{ id: 'e1', name: 'sled 45° leg press', externalId: '0739' }]);
    media.findOne.mockResolvedValue(null);
    media.count.mockResolvedValue(0);
    storage.upload.mockResolvedValue({ url: 'https://media/leg-press.jpg', checksumSha256: sha(hd) });
  });

  describe('manifiesto', () => {
    it.each([
      ['licenseVerified false', { licenseVerified: false }],
      ['sin licenseVerified', { licenseVerified: undefined }],
      ['sin attribution', { attribution: '' }],
      ['sin licenseUrl', { licenseUrl: undefined }],
      ['sin license', { license: '' }],
      ['licencia «sin verificar»', { license: 'Sin verificar (free-exercise-db)' }],
    ])('rechaza %s', (_name, override) => {
      expect(exerciseStillsManifestSchema.safeParse({ ...base, ...override }).success).toBe(false);
    });

    it('rechaza rutas con carpetas en el nombre de archivo', () => {
      const bad = { ...base, stills: [{ ...base.stills[0], file: '../x.jpg' }] };
      expect(exerciseStillsManifestSchema.safeParse(bad).success).toBe(false);
    });
  });

  it('sin --apply cuenta lo que haría y no escribe', async () => {
    await expect(service.apply(manifest, () => hd, { apply: false })).resolves.toEqual({ total: 1, created: 1, updated: 0, unchanged: 0, missingExercise: 0 });
    expect(storage.upload).not.toHaveBeenCalled();
    expect(media.create).not.toHaveBeenCalled();
  });

  it('crea la lámina con licencia verificada y marca la atribución obligatoria en CC BY', async () => {
    await service.apply(manifest, () => hd, { apply: true });
    expect(media.create).toHaveBeenCalledWith(
      expect.objectContaining({
        exerciseId: 'e1',
        license: 'CC BY 4.0',
        attribution: base.attribution,
        isPrimary: true,
        metadata: expect.objectContaining({ licenseVerified: true, attributionRequired: true, licenseUrl: base.licenseUrl }),
      }),
    );
  });

  it('una licencia propia no marca atribución obligatoria', async () => {
    const own = exerciseStillsManifestSchema.parse({ ...base, license: 'Propia (REPP)' });
    await service.apply(own, () => hd, { apply: true });
    expect(media.create).toHaveBeenCalledWith(expect.objectContaining({ metadata: expect.objectContaining({ attributionRequired: false }) }));
  });

  it('segunda pasada con el mismo archivo no toca nada (idempotente)', async () => {
    media.findOne.mockResolvedValue({ checksumSha256: sha(hd), status: 'ACTIVE', update: jest.fn() });
    await expect(service.apply(manifest, () => hd, { apply: true })).resolves.toMatchObject({ unchanged: 1, created: 0 });
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it('no desplaza al medio principal existente', async () => {
    media.count.mockResolvedValue(1);
    await service.apply(manifest, () => hd, { apply: true });
    expect(media.create).toHaveBeenCalledWith(expect.objectContaining({ isPrimary: false, sortOrder: 50 }));
  });

  it('un SHA-256 distinto aborta antes de subir nada', async () => {
    await expect(service.apply(manifest, () => jpeg(1800, 1000), { apply: true })).rejects.toThrow('SHA-256');
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it('si el catálogo llama distinto al ejercicio no carga nada', async () => {
    exercises.findAll.mockResolvedValue([{ id: 'e1', name: 'otro', externalId: '0739' }]);
    await expect(service.apply(manifest, () => hd, { apply: true })).rejects.toThrow('No se carga nada');
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it('un ejercicio ausente se cuenta y se salta', async () => {
    exercises.findAll.mockResolvedValue([]);
    await expect(service.apply(manifest, () => hd, { apply: true })).resolves.toMatchObject({ missingExercise: 1, created: 0 });
  });
});

describe('licenseRequiresAttribution', () => {
  it.each([
    ['CC BY 4.0', true],
    ['CC-BY-SA 4.0', true],
    ['Unlicense (public domain)', false],
    ['Propia (REPP)', false],
    ['Sin verificar (free-exercise-db)', false],
  ])('%s -> %s', (license, expected) => {
    expect(licenseRequiresAttribution(license)).toBe(expected);
  });
});
