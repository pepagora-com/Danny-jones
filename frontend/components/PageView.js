import Crumbs from './Crumbs';
import RichText from './RichText';
import Questions from './Questions';
export default function PageView({ page }) {
  return (
    <div className="wrap" style={{ paddingBottom: 88 }}>
      <Crumbs items={[[page.title, `/${page.slug}`]]} />
      <article className="prose">
        <h1>{page.seo?.h1 || page.title}</h1>
        <RichText text={page.body} />
      </article>
      <div className="prose" style={{ marginTop: 40 }}><Questions items={page.seo?.qa} /></div>
    </div>
  );
}
