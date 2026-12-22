import '@/styles/studio.css';
import '@/styles/repertoire.css';
import AdminPage from '@/components/AdminPage';

export const generateMetadata = async ({ params }) => ({
  title: (await params).lang === 'hu' ? 'Privát médiakezelő — Kis Benedek' : 'Private media studio — Kis Benedek',
  robots: { index: false, follow: false },
});

export default async function Page({ params }) {
  return <AdminPage lang={(await params).lang} />;
}
