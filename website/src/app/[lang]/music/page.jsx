import '@/styles/artist.css';
import '@/styles/repertoire.css';
import '@/styles/photos.css';
import '@/styles/music.css';
import MusicPage from '@/components/MusicPage';
import { metadataFor } from '@/lib/page';

export const generateMetadata = metadataFor('/music');

export default async function Page({ params }) {
  const { lang } = await params;
  return <MusicPage lang={lang} />;
}
