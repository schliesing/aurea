/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** URL do microserviço de perfil automático (3DDFA). Default: /profile-api */
  readonly VITE_PROFILE3DDFA_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
