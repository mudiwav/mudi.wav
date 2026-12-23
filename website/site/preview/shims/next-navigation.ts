import { useSyncExternalStore } from "react";
import { getPath, navigate, refresh, subscribe } from "../router";

export class NotFoundError extends Error {}

export function notFound(): never {
  throw new NotFoundError("not found");
}

export function usePathname() {
  return useSyncExternalStore(subscribe, getPath, getPath);
}

export function useRouter() {
  return { refresh, push: (href: string) => navigate(href), replace: (href: string) => navigate(href) };
}
