import { HOLO_REST_CAMERA, HOLO_REST_TILT } from './holo-card-scene';

describe('Holo card rest framing', () => {
  it('V2: the rest camera looks at the card from the center', () => {
    expect(HOLO_REST_CAMERA.x).toBe(0);
    expect(HOLO_REST_CAMERA.y).toBe(0);
    expect(HOLO_REST_CAMERA.z).toBeGreaterThan(2);
  });

  it('V2: the rest tilt stays small enough to keep the face inside the frame', () => {
    expect(Math.abs(HOLO_REST_TILT.x)).toBeLessThanOrEqual(0.12);
    expect(Math.abs(HOLO_REST_TILT.y)).toBeLessThanOrEqual(0.18);
  });
});
