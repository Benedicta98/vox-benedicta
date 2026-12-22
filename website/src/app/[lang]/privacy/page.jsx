import '@/styles/editorial.css';
import '@/styles/education.css';
import PrivacyPage from '@/components/PrivacyPage';
import { metadataFor } from '@/lib/page';

export const generateMetadata = metadataFor('/privacy');

export default async function Page({ params }) {
  const { lang } = await params;
  return <PrivacyPage lang={lang} />;
}
