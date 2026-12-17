import { memo, useId } from 'react';

// Ribbons use view-box coordinates. Keeping them outside the layout also keeps their highlights off text.
export const LiquidBackground = memo(function LiquidBackground({ hero = false }: { hero?: boolean }) {
  const id = 'glass' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const ref = (key: string) => 'url(#' + id + key + ')';
  const cherry = 'M-20 20 C255 82 358 552 805 410 C420 575 200 289 -20 233Z';
  const green = 'M95 465 C564 -56 833 596 1470 256 L1470 480 C923 561 632 131 95 465Z';
  const fold = 'M620 490 C1114 496 1159 131 1470 209 L1470 418 C1241 284 1173 597 620 490Z';
  return (
    <div className={'liquid-background' + (hero ? ' liquid-hero' : '')} aria-hidden="true">
      <svg className="ribbon" viewBox="0 0 1440 475" preserveAspectRatio="none">
        <defs>
          <linearGradient id={id + 'wine'} x1="0" x2=".27" y1=".8" y2=".19">
            <stop stopColor="#fff" stopOpacity=".6" />
            <stop offset=".27" stopColor="var(--color-cherry-medium)" stopOpacity=".26" />
            <stop offset=".46" stopColor="#b62d56" stopOpacity=".72" />
            <stop offset=".64" stopColor="var(--color-cherry)" />
            <stop offset=".78" stopColor="#8c103a" />
            <stop offset=".95" stopColor="#da7193" stopOpacity=".64" />
            <stop offset="1" stopColor="white" />
          </linearGradient>
          <linearGradient id={id + 'leaf'} x1=".53" y1=".12" x2=".48" y2=".84">
            <stop stopColor="white" />
            <stop offset=".07" stopColor="#94b750" stopOpacity=".84" />
            <stop offset=".34" stopColor="var(--color-matcha)" stopOpacity=".66" />
            <stop offset=".6" stopColor="white" stopOpacity=".88" />
            <stop offset="1" stopColor="#bed482" stopOpacity=".32" />
          </linearGradient>
          <linearGradient id={id + 'turn'} x1=".49" y1=".31" x2=".69" y2=".89">
            <stop stopColor="#fafff3" />
            <stop offset=".26" stopColor="#c6da84" stopOpacity=".6" />
            <stop offset=".43" stopColor="#89a940" stopOpacity=".91" />
            <stop offset=".68" stopColor="#b5cd72" />
            <stop offset=".88" stopColor="#eff8da" />
            <stop offset="1" stopColor="white" />
          </linearGradient>
          <linearGradient id={id + 'glint'}>
            <stop stopColor="white" stopOpacity=".16" />
            <stop offset=".29" stopColor="white" />
            <stop offset=".54" stopColor="#fffffa" stopOpacity=".15" />
            <stop offset=".89" stopColor="white" />
            <stop offset="1" stopColor="#fff" stopOpacity=".25" />
          </linearGradient>
          <linearGradient id={id + 'fade'}>
            <stop stopColor="white" />
            <stop offset=".42" stopColor="white" />
            <stop offset=".79" stopColor="#555" />
            <stop offset="1" />
          </linearGradient>
          <mask id={id + 'edge'}>
            <rect width="900" height="600" fill={ref('fade')} />
          </mask>
        </defs>
        <g fill={ref('leaf')} stroke="white" strokeWidth="2">
          <path d={green} />
          <path
            d="M170 447 C640 37 962 601 1480 246 C1100 563 608 74 170 447Z"
            fill={ref('glint')}
            opacity=".5"
            strokeWidth=".7"
          />
        </g>
        <g mask={ref('edge')}>
          <path d={cherry} fill={ref('wine')} stroke="white" strokeWidth="2" />
          <path d="M-20 23 C255 86 358 552 805 414 C371 565 250 113 -20 36Z" fill={ref('glint')} />
          <path
            d="M-20 215 C199 276 403 557 805 410 C420 575 200 289 -20 233Z"
            fill={ref('glint')}
            stroke="white"
            strokeWidth="1"
          />
          <path
            d="M-20 235 C205 292 478 620 806 413 C416 585 188 309 -20 265Z"
            fill={ref('wine')}
            opacity=".25"
          />
        </g>
        <path d={fold} fill={ref('turn')} stroke="white" strokeWidth="2" />
        <path d="M746 473 C1100 464 1188 110 1480 221 C1192 134 1113 471 746 473Z" fill={ref('glint')} />
        <path d="M900 495 C1173 467 1220 247 1460 308 C1210 252 1164 478 900 495Z" fill={ref('glint')} />
      </svg>
      <svg className="crest" viewBox="0 0 600 260" preserveAspectRatio="none">
        <path
          d="M15 275 C78 92 363 144 378 -32 L543 -32 C412 171 176 52 15 275"
          fill={ref('turn')}
          stroke="white"
        />
        <path
          d="M68 243 C170 87 414 180 488 -10 L571 -30 C435 152 189 98 68 243"
          fill={ref('leaf')}
          stroke="white"
        />
      </svg>
      <span className="glass-sphere" />
      {hero && <span className="glass-sphere satellite" />}
    </div>
  );
});
