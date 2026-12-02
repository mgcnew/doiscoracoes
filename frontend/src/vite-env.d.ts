/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base da API (ex.: `/api`). Sem ela, o frontend roda só com os dados simulados. */
  readonly VITE_API_URL?: string;
}
