import '@/styles/editorial.css';
import '@/styles/education.css';
import MethodPage from '@/components/education/MethodPage';
import { metadataFor } from '@/lib/page';

export const generateMetadata = metadataFor('/education/method');

export default async function Page({ params }) {
  const { lang } = await params;
  return <MethodPage lang={lang} />;
}
