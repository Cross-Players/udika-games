/// <reference types="vite/client" />

const rawBase: string =
  typeof import.meta !== "undefined" && import.meta.env && import.meta.env.BASE_URL
    ? import.meta.env.BASE_URL
    : "/";

export const BASE_URL: string = rawBase.endsWith("/") ? rawBase : `${rawBase}/`;

export function assetUrl(path: string): string {
  return `${BASE_URL}${path.replace(/^\/+/, "")}`;
}
