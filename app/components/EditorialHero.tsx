'use client';

import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';
import React, { useRef } from 'react';
import { withBasePath } from '../../client/siteConfig';

const SPRING_CONFIG = { stiffness: 260, damping: 32, mass: 0.85 };

export function EditorialHero() {
  const sectionRef = useRef<HTMLElement>(null);
  const prefersReducedMotion = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start start', 'end start'],
  });

  const rawWordmarkY = useTransform(scrollYProgress, [0, 1], [0, 64]);
  const wordmarkY = useSpring(rawWordmarkY, SPRING_CONFIG);
  const rawOwlY = useTransform(scrollYProgress, [0, 1], [0, 26]);
  const owlY = useSpring(rawOwlY, SPRING_CONFIG);

  return (
    <section
      ref={sectionRef}
      id="hero"
      aria-label="Scarioth"
      className="hero-stage relative flex min-h-screen w-full flex-col justify-between overflow-hidden px-6 py-7 sm:px-10 sm:py-9 lg:px-14 lg:py-10"
    >
      {/* Navegação superior minimalista idêntica ao painel original */}
      <nav
        aria-label="Navegação principal"
        className="relative z-30 flex items-center justify-between"
      >
        <a
          href="#hero"
          className="text-[11px] font-semibold uppercase tracking-[0.26em] text-neutral-200 transition hover:text-white"
        >
          SCARIOTH
        </a>
        <div className="flex items-center gap-6 text-[10px] font-medium uppercase tracking-[0.22em] text-neutral-400 sm:gap-9">
          <a href="#scanner" className="transition hover:text-white">
            /SCANNER
          </a>
          <a
            href="https://github.com/brunopimenta67/Scarioth"
            target="_blank"
            rel="noreferrer"
            className="transition hover:text-white"
          >
            /GITHUB
          </a>
        </div>
      </nav>

      {/* Tipografia gigante ao fundo */}
      <motion.div
        style={prefersReducedMotion ? undefined : { y: wordmarkY }}
        className="pointer-events-none relative z-10 mx-auto mt-[16vh] mb-auto flex w-full max-w-[1680px] flex-col items-start select-none sm:mt-[17vh] lg:mt-[18vh]"
      >
        <span className="mb-2 ml-[0.5%] text-[10px] font-medium uppercase tracking-[0.26em] text-neutral-400/90 sm:mb-3 sm:text-[11px]">
          ARBITRAGE ENGINE
        </span>
        <h1 className="hero-wordmark w-full text-center text-white">
          SCARIOTH
        </h1>
      </motion.div>

      {/* Coruja em primeiro plano à frente do wordmark */}
      <motion.div
        style={prefersReducedMotion ? undefined : { y: owlY }}
        className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center"
      >
        <img
          src={withBasePath('/assets/hero-owl.png')}
          alt="Scarioth Barn Owl"
          className="hero-owl-img block h-auto w-[92vw] max-h-[52vh] object-contain object-bottom sm:w-[70vw] sm:max-h-[60vh] lg:w-[66vw] lg:max-w-[1180px] lg:max-h-[64vh]"
        />
      </motion.div>

      {/* Rodapé do Hero com a citação original à esquerda */}
      <div className="relative z-30 flex items-end justify-between pb-1 sm:pb-2">
        <p className="max-w-[270px] text-xs font-normal leading-relaxed tracking-[0.01em] text-neutral-200/90 sm:max-w-[310px] sm:text-[13px]">
          Money and success don&rsquo;t change people; they merely amplify what
          is already there.
        </p>
      </div>
    </section>
  );
}
