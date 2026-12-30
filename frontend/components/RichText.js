/** Plain text with "## heading", "- list" and [links](/address). Everything is escaped by React. */
const inline = (text) =>
  text.split(/(\[[^\]]+\]\((?:https?:\/\/|\/)[^)\s]*\)|\*\*[^*]+\*\*)/g).map((part, i) => {
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (link) return <a key={i} href={link[2]}>{link[1]}</a>;
    if (/^\*\*.+\*\*$/.test(part)) return <strong key={i}>{part.slice(2, -2)}</strong>;
    return part;
  });
export default function RichText({ text }) {
  return String(text || '')
    .replace(/\r/g, '')
    .replace(/^(#{2,3} .+)\n(?!\n)/gm, '$1\n\n')
    .split(/\n{2,}/)
    .map((block, i) => {
      const b = block.trim();
      if (!b) return null;
      if (b.startsWith('### ')) return <h3 key={i}>{inline(b.slice(4))}</h3>;
      if (b.startsWith('## ')) return <h2 key={i}>{inline(b.slice(3))}</h2>;
      const lines = b.split('\n');
      if (lines.every((l) => l.startsWith('- '))) return <ul key={i}>{lines.map((l, k) => <li key={k}>{inline(l.slice(2))}</li>)}</ul>;
      return <p key={i}>{lines.map((l, k) => <span key={k}>{k ? <br /> : null}{inline(l)}</span>)}</p>;
    });
}
