import '@/styles/editorial.css';
import PhilosophyPage from '@/components/PhilosophyPage';
import { metadataFor } from '@/lib/page';

export const generateMetadata = metadataFor('/philosophy');

export default async function Page({ params }) {
  const { lang } = await params;
  return <PhilosophyPage lang={lang} />;
}
