import React, { useRef } from "react";
import TitleHeader from "../components/TitleHeader";
import { expCards } from "../constants";
import GlowCard from "../components/GlowCard";
import gsap from 'gsap';
import { useGSAP } from "@gsap/react";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ContentState, SafeImage } from "../components/PublicContent";

gsap.registerPlugin(ScrollTrigger);

const ExperienceSection = ({ resource }) => {
  const scope = useRef(null);
  const cards = resource ? resource.data : expCards;

  useGSAP(() => {
    if (!cards?.length) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      gsap.set("#experience .timeline", { scaleY: 0 });
      return;
    }
    gsap.utils.toArray('#experience .timeline-card').forEach((card) => {
      gsap.from(card, {
        xPercent: -100,
        opacity: 0,
        transformOrigin: 'left left',
        duration: 1,
        ease: 'power2.inOut',
        scrollTrigger: {
          trigger: card,
          start: 'top 80%'
        }
      })
    })
    gsap.to('#experience .timeline', {
      transformOrigin: 'bottom bottom',
      ease: 'power1.inOut',
      scrollTrigger: {
        trigger: '#experience .timeline',
        start: 'top center',
        end: '70% center',
        onUpdate: (self) => {
          gsap.set('#experience .timeline', { scaleY: 1 - self.progress })
        }
      },
    })
    gsap.utils.toArray('#experience .expText').forEach((text) => {
      gsap.from(text, {
        xPercent: 0,
        opacity: 0,
        // transformOrigin: 'left left',
        duration: 1,
        ease: 'power2.inOut',
        scrollTrigger: {
          trigger: text,
          start: 'top 60%'
        }
      })
    })
  }, { scope, dependencies: [cards], revertOnUpdate: true });
  return (
    <section
      id="experience"
      ref={scope}
      className="w-full md:mt-40 mt-20 section-padding xl:px-0"
    >
      <div className="w-full h-full md:px-20 px-5">
        <TitleHeader
          title="Professional Work Experience"
          sub="My Career Overview"
        />

        <ContentState resource={resource} label="experience" empty={!cards?.length && "No experience has been published yet."} />
        {cards?.length > 0 && <div className="mt-32 relative">
          <div className="relative z-50 xl:space-y-32 space-y-10">
            {cards.map((card, index) => (
              <div key={card.id ?? card.title} className="exp-card-wrapper">
                <div className="xl:w-2/6">
                    <GlowCard card={card} index={index}>
                        <div>
                            <SafeImage src={card.imgPath} alt={card.company} />
                        </div>
                    </GlowCard>
                </div>

                <div className="xl:w-4/6">
                    <div className="flex items-start">
                      <div className="timeline-wrapper">
                        <div className="timeline" />
                        <div className="gradient-line w-1 h-full" />       
                      </div>
                      <div className="expText flex xl:gap-20 md:gap-10 gap-5 relative z-20">
                          <div className="timeline-logo">
                            <SafeImage src={card.logoPath} alt={`${card.company} logo`} />
                          </div>
                          <div className="">
                            <h2 className="font-semibold text-3xl">{card.title}</h2>
                            <p className="mt-3 text-xl text-white-50">{card.company}</p>
                            <p className="mt-2 text-blue-50">{card.location}</p>
                            {card.date && <p className="my-5 text-white-50">📆 {card.date}</p>}
                            <p className="text-[#839cb5] italic">Responsibilities</p>
                            <ul className="list-disc ms-5 mt-5 flex flex-col gap-5 text-white-50">
                              {card.responsibilities.map((responsibility, item) => (
                                <li key={`${responsibility}-${item}`} className="text-lg">
                                  {responsibility}
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>
                    </div>
                </div>
              </div>
            ))}
          </div>
        </div>}
      </div>
    </section>
  );
};

export default ExperienceSection;
