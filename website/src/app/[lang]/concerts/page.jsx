import '@/styles/artist.css';
import '@/styles/concerts.css';
import ConcertsPage from '@/components/ConcertsPage';
import { metadataFor } from '@/lib/page';

export const generateMetadata = metadataFor('/concerts');

export default async function Page({ params }) {
  const { lang } = await params;
  return <ConcertsPage lang={lang} />;
}
