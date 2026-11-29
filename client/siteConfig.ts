const rawBase = process.env.NEXT_PUBLIC_BASE_PATH?.trim() ?? '';
export const BASE_PATH =
  rawBase && rawBase !== '/' ? rawBase.replace(/\/+$/, '') : '';

export function withBasePath(assetPath: string): string {
  const normalized = assetPath.startsWith('/') ? assetPath : `/${assetPath}`;
  return `${BASE_PATH}${normalized}`;
}
