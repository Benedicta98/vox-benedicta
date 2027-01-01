import LostPage from '@/components/LostPage';
import { name, ui } from '@/i18n';

// Not a page to visit: after the build it becomes /hu/404.html and /en/404.html (scripts/portal.mjs), which the
// host shows for every unknown address under that language.
export const generateMetadata = async ({ params }) => {
  const { lang } = await params;
  return { title: `${ui(lang).lost.title} – ${name(lang)}`, robots: { index: false, follow: false } };
};

export default async function Page({ params }) {
  return <LostPage lang={(await params).lang} />;
}
