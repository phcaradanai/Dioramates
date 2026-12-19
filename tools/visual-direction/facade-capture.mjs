/** Capture the corrected habitat views against the recorded facade baseline. */
process.env.PB_CAMERA_OUTPUT ??= 'reports/production/habitat-facades';
await import('./capture.mjs');
