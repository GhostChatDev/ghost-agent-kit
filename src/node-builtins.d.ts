// Minimal declarations for the Node built-ins this package uses.
// The project has no @types/node and step rules forbid new packages;
// at runtime (Node 22, tsx, vitest) these are the real built-in modules.
declare module "node:fs" {
  export function readFileSync(path: string, encoding: "utf8"): string;
  export function writeFileSync(path: string, data: string): void;
  export function appendFileSync(path: string, data: string): void;
  export function existsSync(path: string): boolean;
  export function mkdirSync(path: string, options?: { recursive?: boolean }): string | undefined;
}
declare module "node:path" {
  export function resolve(...parts: string[]): string;
  export function dirname(path: string): string;
  export const sep: string;
}
