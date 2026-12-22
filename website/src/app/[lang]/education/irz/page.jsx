import '@/styles/editorial.css';
import '@/styles/lab.css';
import '@/styles/education.css';
import IrzPage from '@/components/education/IrzPage';
import { metadataFor } from '@/lib/page';

export const generateMetadata = metadataFor('/education/irz');

export default async function Page({ params }) {
  const { lang } = await params;
  return <IrzPage lang={lang} />;
}
