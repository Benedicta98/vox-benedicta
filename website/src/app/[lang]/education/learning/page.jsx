import '@/styles/editorial.css';
import '@/styles/education.css';
import LearningPage from '@/components/education/LearningPage';
import { metadataFor } from '@/lib/page';

export const generateMetadata = metadataFor('/education/learning');

export default async function Page({ params }) {
  const { lang } = await params;
  return <LearningPage lang={lang} />;
}
