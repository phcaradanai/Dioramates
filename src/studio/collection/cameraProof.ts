/** Fixed time used only for matched Studio and evidence captures. */
export const CAMERA_PROOF_HOUR = 15;

export interface CameraProofFrame {
  target: [number, number, number];
  viewHeight: number;
}

/** Read the recorded gameplay framing for a matched live Studio comparison. */
export async function loadCameraProofFrame(id: string, signal: AbortSignal): Promise<CameraProofFrame> {
  const response = await fetch('/api/habitat-camera-baseline/' + encodeURIComponent(id) + '?frame=1', { signal });
  if (!response.ok) throw new Error('Gameplay camera frame unavailable');
  return response.json() as Promise<CameraProofFrame>;
}
