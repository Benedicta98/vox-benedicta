import '@/styles/editorial.css';
import '@/styles/contact.css';
import '@/styles/education.css';
import ApplyPage from '@/components/education/ApplyPage';
import { metadataFor } from '@/lib/page';

export const generateMetadata = metadataFor('/education/apply');

export default async function Page({ params }) {
  const { lang } = await params;
  return <ApplyPage lang={lang} />;
}
