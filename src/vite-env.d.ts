/// <reference types="vite/client" />

declare const __EDITION__: 'lite' | 'full';

declare module 'virtual:unrar-wasm' {
  const dataUrl: string;
  export default dataUrl;
}
