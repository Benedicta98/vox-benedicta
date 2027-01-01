import '@/styles/home.css';
import '@/styles/voyage.css';
import HomePage from '@/components/HomePage';
import { metadataFor } from '@/lib/page';

export const generateMetadata = metadataFor('/');

export default async function Page({ params }) {
  const { lang } = await params;
  return <HomePage lang={lang} portraits={[]} />;
}
