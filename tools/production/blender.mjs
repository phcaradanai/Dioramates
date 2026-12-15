import { existsSync } from 'node:fs';
import { join } from 'node:path';

export function blenderExecutable() {
  if (process.env.BLENDER_EXE) return process.env.BLENDER_EXE;
  if (process.platform === 'win32' && process.env.ProgramFiles) {
    const native = join(process.env.ProgramFiles, 'Blender Foundation', 'Blender 5.3', 'blender.exe');
    if (existsSync(native)) return native;
  }
  return 'blender';
}
