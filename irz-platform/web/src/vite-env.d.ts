interface ImportMetaEnv {
  readonly BASE_URL: string;
  readonly PROD: boolean;
  /** Set when the app is built as a part of the website: the site's own root address, '/'. */
  readonly VITE_SITE?: string;
}
interface ImportMeta { readonly env: ImportMetaEnv }
/** The app's version, from package.json. */
declare const __VERSION__: string;
