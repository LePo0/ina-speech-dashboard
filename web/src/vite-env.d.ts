/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** URL de l'API en production (ex. https://api.exemple.fr). Vide en dev : proxy Vite. */
  readonly VITE_API_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
