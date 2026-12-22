import meta from '@/content/meta.json';
import { pageMetadata } from './site';

/** generateMetadata for a page described in content/meta.json. */
export const metadataFor =
  (path) =>
  async ({ params }) => {
    const { lang } = await params;
    const m = meta[path];
    return pageMetadata(lang, path, { title: m.title[lang], description: m.description[lang], image: m.image, imageAlt: m.imageAlt[lang] });
  };
