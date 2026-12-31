'use client';
import Link from 'next/link';
import Image from 'next/image';
import { useState } from 'react';

const TONES = ['#0e6470', '#a5561f', '#6f191d', '#161617', '#1b2b4a', '#efe9df'];
export default function HomeHero({ text, product, shopHref, readyHref }) {
  const looks = product.looks.filter((l) => !l.plain).slice(0, 5);
  const [on, setOn] = useState(looks[0]);
  return (
    <section className="hero">
      <div className="wrap">
        <p className="hero-top">{text.top}</p>
        <h1>{text.title}</h1>
        <p className="lead">{text.text}</p>
        <div className="hero-act">
          <Link className="btn" href={shopHref}>{text.cta}</Link>
          <Link href={readyHref}>{text.cta2}</Link>
        </div>
      </div>
      <div className="hero-shoe">
        <Image key={on.image} src={text.img || on.image} alt={(text.img && text.imgAlt) || on.alt || `${product.name}, ${on.name}`} width={1200} height={900} sizes="(max-width: 960px) 100vw, 940px" {...(on === looks[0] ? { preload: true, fetchPriority: 'high' } : {})} />
        {text.img ? null : (
          <>
            <div className="dots" role="group" aria-label="Colours">
              {looks.map((l, i) => (
                <button key={l.index} type="button" className="dot" style={{ '--c': TONES[i] }} aria-pressed={l === on} aria-label={l.name} onClick={() => setOn(l)}><i /></button>
              ))}
            </div>
            <p className="dot-name" aria-live="polite">{on.name}</p>
          </>
        )}
      </div>
    </section>
  );
}
