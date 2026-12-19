// The UnRAR WebAssembly binary, inlined as a data URL by a Vite plugin so it
// also loads from file:// in the desktop app. Imported only in the browser.
import wasmDataUrl from 'virtual:unrar-wasm';

export default wasmDataUrl;
