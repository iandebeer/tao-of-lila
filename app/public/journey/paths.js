export const previewPrefix=globalThis.location?.pathname?.startsWith('/preview/')?'/preview':'';
export const appPath=path=>path.startsWith('/')?previewPrefix+path:path;
