export {};

declare global {
  interface StormDesktopBridge {
    isDesktop: boolean;
    platform: string;
    version: string;
    customTitlebar: boolean;
    openExternal: (url: string) => Promise<void> | void;
  }

  interface Window {
    stormDesktop?: StormDesktopBridge;
    Capacitor?: {
      isNativePlatform?: () => boolean;
      getPlatform?: () => string;
    };
  }
}
