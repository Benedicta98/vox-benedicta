import '@/styles/artist.css';
import '@/styles/music.css';
import StormPage from '@/components/StormPage';
import { metadataFor } from '@/lib/page';

export const generateMetadata = metadataFor('/music/vihar-es-tornado-szuletese');

export default async function Page({ params }) {
  const { lang } = await params;
  return <StormPage lang={lang} />;
}
