import '@/styles/editorial.css';
import TopicPage from '@/components/TopicPage';
import topics from '@/content/topics.json';
import { pageMetadata } from '@/lib/site';

export const dynamicParams = false;
export const generateStaticParams = () => topics.map(({ slug }) => ({ slug }));

export async function generateMetadata({ params }) {
  const { lang, slug } = await params;
  const topic = topics.find((x) => x.slug === slug);
  return pageMetadata(lang, `/philosophy/${slug}`, {
    title: topic.title[lang],
    description: `${topic.lead[lang]} ${topic.body[lang]}`,
    image: '/images/philosophy.webp',
  });
}

export default async function Page({ params }) {
  const { lang, slug } = await params;
  return <TopicPage lang={lang} topic={topics.find((x) => x.slug === slug)} />;
}
