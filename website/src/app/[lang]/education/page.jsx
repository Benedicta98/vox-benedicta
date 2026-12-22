import '@/styles/editorial.css';
import '@/styles/education.css';
import EducationPage from '@/components/education/EducationPage';
import { metadataFor } from '@/lib/page';

export const generateMetadata = metadataFor('/education');

export default async function Page({ params }) {
  const { lang } = await params;
  return <EducationPage lang={lang} />;
}
