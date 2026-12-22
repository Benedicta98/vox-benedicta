import '@/styles/videos.css';
import VideosPage from '@/components/VideosPage';
import { emptyVideoLibrary } from '@/lib/videoCategories';
import { metadataFor } from '@/lib/page';

export const generateMetadata = metadataFor('/videos');

export default async function Page({ params }) {
  const { lang } = await params;
  return <VideosPage lang={lang} initial={emptyVideoLibrary} />;
}
