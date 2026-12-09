"use client";

import { useEffect, useId, useState } from "react";

export type MziaState = "idle" | "speaking" | "listening" | "thinking";

type Props = {
  state: MziaState;
  /** 0..1 loudness of Mzia's current speech, drives the mouth opening. */
  level?: number;
};

// Optional licensed portrait. Drop a photo at public/avatars/mzia.webp (or .jpg/.png)
// and it is used instead of the illustrated portrait.
const PHOTO_CANDIDATES = ["/avatars/mzia.webp", "/avatars/mzia.jpg", "/avatars/mzia.png"];

function useAvatarPhoto() {
  const [photo, setPhoto] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      for (const src of PHOTO_CANDIDATES) {
        try {
          const response = await fetch(src, { method: "HEAD", cache: "force-cache" });
          if (response.ok && (response.headers.get("content-type") || "").startsWith("image/")) {
            if (!cancelled) setPhoto(src);
            return;
          }
        } catch {
          // No photo available; keep the illustrated portrait.
        }
      }
    })();
    return () => { cancelled = true; };
  }, []);
  return photo;
}

export function MziaAvatar({ state, level = 0 }: Props) {
  const uid = useId().replace(/:/g, "");
  const photo = useAvatarPhoto();
  const mouth = state === "speaking" ? Math.max(0, Math.min(1, level)) : 0;

  const stateLabel = { idle: "Ready", speaking: "Speaking", listening: "Listening", thinking: "Thinking" }[state];

  return (
    <div className={`mzia-avatar mzia-${state}`} style={{ "--lvl": mouth } as React.CSSProperties} role="img" aria-label={`Mzia, your AI interviewer, is ${state === "idle" ? "ready" : state}`}>
      <div className="mzia-arch" aria-hidden="true"><i /><i /><i /><i /></div>
      <div className="mzia-halo" aria-hidden="true" />
      <div className="mzia-ring" aria-hidden="true" />
      <div className="mzia-ring" aria-hidden="true" />
      <div className="mzia-figure">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="mzia-photo" src={photo} alt="" draggable={false} />
        ) : (
          <svg viewBox="0 0 400 480" className="mzia-svg" aria-hidden="true" focusable="false">
            <defs>
              <linearGradient id={`${uid}-skin`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#f6d3b8" />
                <stop offset="1" stopColor="#e5b08f" />
              </linearGradient>
              <linearGradient id={`${uid}-neck`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#c98f72" />
                <stop offset="0.5" stopColor="#e2b093" />
                <stop offset="1" stopColor="#e8b99c" />
              </linearGradient>
              <linearGradient id={`${uid}-hair`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#5b3d2e" />
                <stop offset="0.5" stopColor="#3a261d" />
                <stop offset="1" stopColor="#24160f" />
              </linearGradient>
              <linearGradient id={`${uid}-blazer`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#26395c" />
                <stop offset="1" stopColor="#141f36" />
              </linearGradient>
              <radialGradient id={`${uid}-cheek`}>
                <stop offset="0" stopColor="#e9877b" stopOpacity="0.38" />
                <stop offset="1" stopColor="#e9877b" stopOpacity="0" />
              </radialGradient>
              <radialGradient id={`${uid}-iris`} cx="0.5" cy="0.5" r="0.5">
                <stop offset="0" stopColor="#8a5a3a" />
                <stop offset="0.55" stopColor="#5e3b28" />
                <stop offset="1" stopColor="#33201a" />
              </radialGradient>
              <linearGradient id={`${uid}-sheen`} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stopColor="#ffffff" stopOpacity="0" />
                <stop offset="0.5" stopColor="#ffe9d2" stopOpacity="0.32" />
                <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
              </linearGradient>
              <radialGradient id={`${uid}-light`} cx="0.35" cy="0.25" r="0.9">
                <stop offset="0" stopColor="#ffffff" stopOpacity="0.28" />
                <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
              </radialGradient>
            </defs>

            <g className="mzia-body">
              {/* hair behind the shoulders */}
              <path d="M112 196C104 96 160 40 206 40C256 40 304 96 292 196C296 270 306 336 322 396L92 396C108 336 118 270 112 196Z" fill={`url(#${uid}-hair)`} />
              {/* neck */}
              <path d="M168 262L168 340C168 360 232 360 232 340L232 262Z" fill={`url(#${uid}-neck)`} />
              <path d="M168 300C188 318 212 318 232 300L232 340C232 352 168 352 168 340Z" fill="#b57a5f" opacity="0.28" />
              {/* blazer */}
              <g transform="translate(0,-34)">
              <path d="M20 530C34 410 106 366 166 350L200 400L234 350C294 366 366 410 380 530Z" fill={`url(#${uid}-blazer)`} />
              {/* blouse and neckline */}
              <path d="M170 348L200 402L230 348Z" fill="#eef1f8" />
              <path d="M172 340L200 384L228 340C220 352 180 352 172 340Z" fill={`url(#${uid}-neck)`} />
              <path d="M164 350L200 402L170 452L128 392Z" fill="#1c2d4d" />
              <path d="M236 350L200 402L230 452L272 392Z" fill="#1c2d4d" />
              <path d="M164 350L200 402L170 452M236 350L200 402L230 452" fill="none" stroke="#0b1424" strokeWidth="1.6" opacity="0.5" />
              {/* lapel edge light, shoulder rim light and a small pendant */}
              <path d="M160 354L126 394" fill="none" stroke="#5c78ad" strokeWidth="1.4" opacity="0.45" strokeLinecap="round" />
              <path d="M240 354L274 394" fill="none" stroke="#5c78ad" strokeWidth="1.4" opacity="0.45" strokeLinecap="round" />
              <path d="M44 440C60 400 100 376 150 358" fill="none" stroke="#6d89bf" strokeWidth="2" opacity="0.28" strokeLinecap="round" />
              <path d="M184 346Q200 372 216 346" fill="none" stroke="#e9c46a" strokeWidth="1.2" opacity="0.8" />
              <circle className="mzia-gem" cx="200" cy="372" r="3.2" fill="#e9c46a" />
              </g>

              <g className="mzia-head" style={{ translate: `0 ${mouth * 2.2}px` }}>
                {/* soft shadow the chin casts on the neck */}
                <ellipse cx="200" cy="288" rx="36" ry="9" fill="#8a5a46" opacity="0.28" />
                {/* ears */}
                <ellipse cx="127" cy="196" rx="9" ry="16" fill="#e0aa8a" />
                <ellipse cx="273" cy="196" rx="9" ry="16" fill="#e0aa8a" />
                <circle className="mzia-gem" cx="127" cy="214" r="3.4" fill="#e9c46a" />
                <circle className="mzia-gem mzia-gem-b" cx="273" cy="214" r="3.4" fill="#e9c46a" />
                {/* face */}
                <path d="M126 178C126 112 166 82 200 82C234 82 274 112 274 178C274 232 240 282 200 284C160 282 126 232 126 178Z" fill={`url(#${uid}-skin)`} />
                <path d="M126 178C126 112 166 82 200 82C234 82 274 112 274 178C274 232 240 282 200 284C160 282 126 232 126 178Z" fill={`url(#${uid}-light)`} />
                <path d="M126 178C126 232 160 282 200 284C240 282 274 232 274 178C268 236 236 270 200 272C164 270 132 236 126 178Z" fill="#b8795f" opacity="0.14" />
                <ellipse cx="152" cy="226" rx="22" ry="13" fill={`url(#${uid}-cheek)`} />
                <ellipse cx="248" cy="226" rx="22" ry="13" fill={`url(#${uid}-cheek)`} />

                {/* brows */}
                <g className="mzia-brows" fill="none" stroke="#2c1d16" strokeWidth="3.6" strokeLinecap="round" opacity="0.72">
                  <path d="M149 168Q168 156 190 164" />
                  <path d="M210 164Q232 156 251 168" />
                </g>

                {/* eyes */}
                <g className="mzia-eyes">
                  {[170, 230].map(cx => (
                    <g className="mzia-eye" key={cx} style={{ transformOrigin: `${cx}px 188px` }}>
                      <ellipse cx={cx} cy="188" rx="16" ry="9.5" fill="#fbfbfd" />
                      <g className="mzia-iris">
                        <circle cx={cx} cy="188" r="7.6" fill={`url(#${uid}-iris)`} />
                        <circle cx={cx} cy="188" r="3.4" fill="#120b08" />
                        <circle cx={cx} cy="188" r="7.6" fill="none" stroke="#2a1911" strokeWidth="0.9" opacity="0.7" />
                        <circle cx={cx - 2.6} cy="185.4" r="1.9" fill="#fff" opacity="0.9" />
                        <circle cx={cx + 2.8} cy="190.6" r="0.9" fill="#fff" opacity="0.55" />
                      </g>
                      <path d={`M${cx - 17} 188Q${cx} 174 ${cx + 17} 188`} fill="none" stroke="#3a261d" strokeWidth="2.6" strokeLinecap="round" />
                      <path d={`M${cx - 15} 184Q${cx} 168 ${cx + 15} 184Q${cx} 176 ${cx - 15} 184Z`} fill="#c98a86" opacity="0.22" />
                      <path d={`M${cx - 14} 178Q${cx} 168.5 ${cx + 14} 178`} fill="none" stroke="#b98468" strokeWidth="1.3" strokeLinecap="round" opacity="0.45" />
                      <path d={`M${cx - 15} 191Q${cx} 199 ${cx + 15} 191`} fill="none" stroke="#b98468" strokeWidth="1.2" opacity="0.5" />
                    </g>
                  ))}
                </g>

                {/* nose */}
                <path d="M200 192Q195 218 187 226Q200 233 213 226Q205 218 200 192Z" fill="#b87a62" opacity="0.2" />
                <path d="M190 228Q200 234 210 228" fill="none" stroke="#a96a54" strokeWidth="1.6" strokeLinecap="round" opacity="0.5" />
                {/* nose bridge and tip highlight */}
                <path d="M203 196Q205 212 205 222" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity="0.14" />
                <ellipse cx="202" cy="224" rx="5" ry="3" fill="#fff" opacity="0.14" />
                {/* outer lash flicks */}
                <path d="M153 186Q148 184 145 179M247 186Q252 184 255 179" fill="none" stroke="#3a261d" strokeWidth="2.2" strokeLinecap="round" />

                {/* mouth: cavity opens with Mzia's voice level */}
                <g className="mzia-mouth" style={{ transform: `scaleX(${1 - mouth * 0.14})`, transformOrigin: "200px 248px" }}>
                  <ellipse cx="200" cy={249} rx={12 + mouth * 3} ry={0.6 + mouth * 9} fill="#4a1d21" opacity={mouth > 0.04 ? 1 : 0} />
                  <path d="M176 247Q189 238.5 200 242.5Q211 238.5 224 247Q200 253 176 247Z" fill="#c4635f" />
                  <path d="M190 242.6Q200 240.6 210 242.6" fill="none" stroke="#fff" strokeWidth="1.2" strokeLinecap="round" opacity="0.22" />
                  <ellipse cx="205" cy="259" rx="6" ry="1.6" fill="#fff" opacity="0.28" />
                  {/* soft shadow under the lower lip */}
                  <ellipse cx="200" cy="266" rx="11" ry="3" fill="#a9695a" opacity="0.18" />
                  <path style={{ transform: `translateY(${mouth * 8}px)` }} d="M180 248Q200 269 220 248Q200 256 180 248Z" fill="#d9807a" />
                  <path style={{ transform: `translateY(${mouth * 8}px)` }} d="M192 256Q200 259 208 256" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" opacity="0.35" />
                  {mouth <= 0.04 && <path d="M177 247Q200 258 223 247" fill="none" stroke="#a84a4a" strokeWidth="1.4" strokeLinecap="round" opacity="0.55" />}
                </g>

                {/* hair in front: soft side parting */}
                <path d="M120 184C112 108 156 56 208 56C256 56 292 104 280 186C274 138 246 112 218 106C196 134 154 146 120 184Z" fill={`url(#${uid}-hair)`} />
                <path d="M214 100C238 104 262 122 272 160" fill="none" stroke="#6b4a38" strokeWidth="2" opacity="0.5" strokeLinecap="round" />
                <path d="M232 70C258 84 274 110 278 146" fill="none" stroke="#8a6350" strokeWidth="2.4" opacity="0.32" strokeLinecap="round" />
                <path d="M150 112C166 84 190 68 214 64" fill="none" stroke="#8a6350" strokeWidth="2.2" opacity="0.3" strokeLinecap="round" />
                <path d="M170 92C150 104 134 128 130 158" fill="none" stroke="#6b4a38" strokeWidth="2" opacity="0.4" strokeLinecap="round" />
                <path d="M150 104C176 72 232 66 262 104C236 86 184 86 150 104Z" fill={`url(#${uid}-sheen)`} />
                {/* fine flyaway strands along the hairline */}
                <path d="M196 58Q188 46 176 42M214 57Q224 44 238 44M268 96Q282 90 290 78" fill="none" stroke="#3a261d" strokeWidth="1.2" opacity="0.5" strokeLinecap="round" />
              </g>
            </g>
          </svg>
        )}
      </div>
      <div className="mzia-nameplate" aria-hidden="true">
        <span className="mzia-nameplate-orb" />
        <span className="mzia-nameplate-text"><b>Mzia</b><small>AI Interviewer</small></span>
        <span className="mzia-nameplate-state">
          <span className="mzia-bars"><i /><i /><i /><i /><i /></span>{stateLabel}
        </span>
      </div>
    </div>
  );
}
