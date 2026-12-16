import { featuresFromSchema, UNKNOWN_FEATURES } from './kserveFeatures';

const schema = (scaling: Record<string, { description?: string }>) => ({
  properties: { spec: { properties: { scaling: { properties: scaling } } } },
});

describe('featuresFromSchema', () => {
  it('reads the autoscaling backends of each KServe release', () => {
    // KServe 0.20: only the workload variant autoscaler.
    expect(featuresFromSchema(schema({ wva: {} })).scalingActuators).toEqual(['wva']);
    // KServe 0.21: KEDA triggers or WVA.
    expect(featuresFromSchema(schema({ wva: {}, keda: {} })).scalingActuators).toEqual([
      'keda',
      'wva',
    ]);
    // Later: WVA is only kept to read old objects.
    expect(
      featuresFromSchema(
        schema({
          wva: {
            description: 'WVA is deprecated and retained only for decoding existing resources.',
          },
          keda: {},
        })
      )
    ).toMatchObject({ known: true, scalingActuators: ['keda'] });
  });

  it('offers everything when the schema is missing', () => {
    expect(featuresFromSchema(undefined)).toBe(UNKNOWN_FEATURES);
    expect(featuresFromSchema({ properties: {} })).toBe(UNKNOWN_FEATURES);
  });

  it('reads the scheduler features', () => {
    const root = {
      properties: {
        spec: {
          properties: { router: { properties: { scheduler: { properties: { tokenizer: {} } } } } },
        },
        status: {
          properties: { router: { properties: { scheduler: { properties: { features: {} } } } } },
        },
      },
    };
    expect(featuresFromSchema(root)).toMatchObject({
      schedulerTokenizer: true,
      flowControlStatus: true,
    });
    expect(featuresFromSchema(schema({}))).toMatchObject({
      schedulerTokenizer: false,
      flowControlStatus: false,
    });
  });
});
