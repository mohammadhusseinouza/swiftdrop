/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the Spring Delivery backend API, e.g. http://localhost:3000/api/v1 */
  readonly VITE_API_BASE_URL: string;
  /** Optional seasonal overlay: `holiday` turns the holiday theme on. Unset = off. */
  readonly VITE_SEASONAL_THEME?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
