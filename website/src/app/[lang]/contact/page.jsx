import '@/styles/contact.css';
import '@/styles/photos.css';
import ContactForm from '@/components/ContactForm';
import PhotoStrip from '@/components/PhotoStrip';
import { metadataFor } from '@/lib/page';

export const generateMetadata = metadataFor('/contact');

export default async function Page({ params }) {
  const { lang } = await params;
  return <ContactForm lang={lang} pressPhotos={<PhotoStrip lang={lang} placement="press" />} />;
}
