/// <reference path="../.astro/types.d.ts" />

interface Window {
  previousPath?: string;
  turnstile?: {
    render(container: HTMLElement, options: { sitekey: string; size: 'flexible'; theme: 'light'; callback: () => void; 'error-callback': () => void; 'unsupported-callback': () => void }): string;
    reset(id: string): void;
    remove(id: string): void;
  };
}
