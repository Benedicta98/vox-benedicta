import '@/styles/artist.css';
import '@/styles/stories.css';
import StoriesPage from '@/components/StoriesPage';
import { metadataFor } from '@/lib/page';

export const generateMetadata = metadataFor('/stories');

export default async function Page({ params }) {
  const { lang } = await params;
  return <StoriesPage lang={lang} />;
}
