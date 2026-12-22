import '@/styles/editorial.css';
import '@/styles/lab.css';
import LabProjectPage from '@/components/LabProjectPage';
import labs from '@/content/labs.json';
import { pageMetadata } from '@/lib/site';

export const dynamicParams = false;
export const generateStaticParams = () => labs.map(({ slug }) => ({ slug }));

export async function generateMetadata({ params }) {
  const { lang, slug } = await params;
  const lab = labs.find((x) => x.slug === slug);
  return pageMetadata(lang, `/innovation/${slug}`, {
    title: `${lab.title[lang]} — Kis Benedek`,
    description: lab.lede[lang],
    image: '/images/innovation.webp',
    imageAlt: lab.title[lang],
  });
}

export default async function Page({ params }) {
  const { lang, slug } = await params;
  return <LabProjectPage lang={lang} lab={labs.find((x) => x.slug === slug)} />;
}
