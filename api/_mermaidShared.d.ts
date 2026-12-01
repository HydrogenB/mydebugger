/**
 * © 2026 MyDebugger Contributors – MIT License
 */
export declare const MAX_CODE: number;
export declare const parseRequest: (url: string) =>
  | { code: string; format: 'svg' | 'png'; theme: 'default' | 'dark' | 'forest' | 'neutral'; error?: undefined }
  | { error: string; format: 'svg' | 'png'; code?: undefined; theme?: undefined };
export declare const errorSvg: (message: string) => string;
export declare const normalizeQuadrantPoints: (src: string) => string;
