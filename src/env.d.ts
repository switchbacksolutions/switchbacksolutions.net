/// <reference path="../.astro/types.d.ts" />

interface Window {
  previousPath?: string;
  turnstile?: {
    render(container: HTMLElement, options: { sitekey: string; size: 'flexible'; theme: 'light' }): string;
    reset(id: string): void;
    remove(id: string): void;
  };
}
