import '@/styles/about.css';
import '@/styles/photos.css';
import AboutPage from '@/components/AboutPage';
import PhotoStrip from '@/components/PhotoStrip';
import { metadataFor } from '@/lib/page';

export const generateMetadata = metadataFor('/about');

export default async function Page({ params }) {
  const { lang } = await params;
  return <AboutPage lang={lang} portraits={[]} timelinePhotos={<PhotoStrip lang={lang} placement="timeline" />} />;
}
