import '@/styles/editorial.css';
import '@/styles/lab.css';
import InnovationPage from '@/components/InnovationPage';
import { metadataFor } from '@/lib/page';

export const generateMetadata = metadataFor('/innovation');

export default async function Page({ params }) {
  const { lang } = await params;
  return <InnovationPage lang={lang} />;
}
