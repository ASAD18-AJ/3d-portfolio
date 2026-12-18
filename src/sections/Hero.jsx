import React, { useRef } from 'react'
import { words as legacyWords } from '../constants'
import Button from '../components/Button'
import HeroExperience from '../components/HeroModels/HeroExperience'
import gsap from 'gsap'
import {useGSAP} from '@gsap/react';
import AnimatedCounter from '../components/AnimatedCounter'
import { SafeImage } from '../components/PublicContent'
import ResumeDownload from '../components/ResumeDownload'

const HeroScene = React.memo(HeroExperience)

const Hero = ({ settings, apiMode }) => {
  const scope = useRef(null)
  const words = apiMode ? settings?.words ?? [] : legacyWords
  const heading = settings?.hero?.heading
  const introduction = apiMode ? settings?.hero?.introduction : "Hi, I'm Asad, a developer based in Dhanbad with a passion for code."
  const resume = apiMode ? settings?.resumeAsset : '/Asad_Jahangir_Resume.pdf'
  useGSAP(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    gsap.fromTo('.hero-text h1', {
      y: 50,
      opacity: 0
    },
    {
      y: 0,
      opacity: 1,
      stagger: 0.2,
      duration: 1,
      ease: 'power2.inOut'
    },
    
  )
  }, { scope, dependencies: [heading, words.length], revertOnUpdate: true })
  return (
    <section id='hero' ref={scope} className='relative overflow-hidden'>
      <div className="absolute top-0 left-0 z-10">
        <img src="/images/bg.png" alt="background" />
      </div>

      <div className="hero-layout">
        {/* LEFT HERO SECTION */}
        <header className='flex flex-col justify-center md:w-full w-screen md:px-20 px-5'>
          <div className="flex flex-col gap-7">
            <div className="hero-text">
              {heading || !words.length ? <h1>{heading || 'Portfolio'}</h1> : <>
              <h1>Shaping
                <span className='slide'>
                  <span className={`wrapper ${words.length === 8 ? '' : 'public-word-slider'}`}
                    style={{ '--word-count': words.length }}>
                    {words.map((word, index) => (
                      <span key={`${word.text}-${index}`} className='flex items-center md:gap-3 gap-1 pb-2'>
                        <SafeImage src={word.imgPath} alt="" className='xl:size-12 md:size-10 size-7 md:p-2 p-1 rounded-full bg-white-50'/>
                        <span>{word.text}</span>
                      </span>                    
                    ))}                
                  </span>
                </span>
              </h1>
              <h1>into Real Projects</h1>
              <h1>that Deliver Results</h1>
              </>}
            </div>
            {introduction && <p className='text-white-50 md:text-xl relative z-10 pointer-events-none'>{introduction}</p>}
            <Button className="md:w-80 md:h-16 w-60 h-12" id="button" text="see my work" />
            <ResumeDownload legacyPath={resume} />
          </div>
        </header>

        <figure>
          <div className='hero-3d-layout  '>
                    <HeroScene />
          </div>
        </figure>
      </div>
      <AnimatedCounter items={settings?.counterItems ?? []} />
    </section>
  )
}

export default Hero;
