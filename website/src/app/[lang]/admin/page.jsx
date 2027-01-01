import '@/styles/studio.css';
import '@/styles/repertoire.css';
import AdminPage from '@/components/AdminPage';
import { name, ui } from '@/i18n';

export const generateMetadata = async ({ params }) => {
  const { lang } = await params;
  return { title: `${ui(lang).studio.title} – ${name(lang)}`, robots: { index: false, follow: false } };
};

export default async function Page({ params }) {
  return <AdminPage lang={(await params).lang} />;
}
