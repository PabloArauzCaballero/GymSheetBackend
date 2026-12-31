import { FitnessGoal } from '../../common/enums/domain.enums';
import { bodyMeasurementSchema, onboardingGoalsSchema, onboardingPreferencesSchema } from './onboarding.schemas';

describe('onboarding schemas', () => {
  it('accepts every supported goal as a stable enum', () => {
    for (const primaryGoal of Object.values(FitnessGoal)) {
      expect(onboardingGoalsSchema.parse({ primaryGoal })).toEqual({ primaryGoal });
    }
  });

  it('requires the two personalization consents to be explicit booleans', () => {
    expect(() => onboardingPreferencesSchema.parse({ experienceLevel: 'BEGINNER', weeklyFrequency: 3, trainingLocation: 'GYM', trainingPreferences: [] })).toThrow();
  });

  it('validates historical measurement units and dates', () => {
    expect(bodyMeasurementSchema.parse({ weight: 80, unit: 'KG', measuredOn: '2026-07-22' })).toMatchObject({ weight: 80, unit: 'KG' });
    expect(() => bodyMeasurementSchema.parse({ weight: -1, unit: 'KG', measuredOn: 'bad-date' })).toThrow();
  });

  describe('campos opcionales de Repi (F3)', () => {
    const base = { experienceLevel: 'BEGINNER', weeklyFrequency: 3, trainingLocation: 'GYM', trainingPreferences: [], consentHealth: false, consentData: true } as const;

    it('una app instalada sin los campos nuevos sigue siendo válida', () => {
      const parsed = onboardingPreferencesSchema.parse(base);
      expect(parsed.sessionMinutes).toBeUndefined();
      expect(parsed.limitations).toBeUndefined();
    });

    it('acepta códigos cerrados y rechaza texto libre o fuera de rango', () => {
      expect(onboardingPreferencesSchema.parse({ ...base, sessionMinutes: 45, limitations: ['RODILLA'], focusMuscles: ['GLUTES'], daysAvailable: [1, 3, 5] })).toMatchObject({ sessionMinutes: 45 });
      expect(() => onboardingPreferencesSchema.parse({ ...base, limitations: ['me duele todo'] })).toThrow();
      expect(() => onboardingPreferencesSchema.parse({ ...base, sessionMinutes: 5 })).toThrow();
      expect(() => onboardingPreferencesSchema.parse({ ...base, focusMuscles: ['CHEST', 'BACK', 'CORE', 'QUADS'] })).toThrow();
    });
  });
});
