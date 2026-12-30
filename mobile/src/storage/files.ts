import { Directory, File, Paths } from 'expo-file-system';

export type Area = 'cache' | 'document';

function folder(area: Area, path: string[]): Directory {
  return new Directory(area === 'cache' ? Paths.cache : Paths.document, 'student-portal', ...path);
}

export function readJson<T>(area: Area, path: string[], name: string): T | null {
  try {
    const file = new File(folder(area, path), `${name}.json`);
    return file.exists ? JSON.parse(file.textSync()) as T : null;
  } catch {
    return null;
  }
}

export async function writeJson(area: Area, path: string[], name: string, value: unknown): Promise<void> {
  try {
    const directory = folder(area, path);
    directory.create({ intermediates: true, idempotent: true });
    const file = new File(directory, `${name}.json`);
    await file.write(JSON.stringify(value));
  } catch {
    return;
  }
}

export function listNames(area: Area, path: string[]): string[] {
  try {
    const directory = folder(area, path);
    return directory.exists ? directory.list().filter(item => item instanceof File).map(item => item.name.replace(/\.json$/, '')) : [];
  } catch {
    return [];
  }
}

export function removeFile(area: Area, path: string[], name: string): void {
  try {
    const file = new File(folder(area, path), `${name}.json`);
    if (file.exists) file.delete();
  } catch {
    return;
  }
}

export function removeFolder(area: Area, path: string[]): void {
  try {
    const directory = folder(area, path);
    if (directory.exists) directory.delete();
  } catch {
    return;
  }
}