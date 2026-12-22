import '@/styles/photos.css';
import GalleryPage from '@/components/GalleryPage';
import { metadataFor } from '@/lib/page';

export const generateMetadata = metadataFor('/gallery');

export default async function Page({ params }) {
  const { lang } = await params;
  return <GalleryPage lang={lang} />;
}
