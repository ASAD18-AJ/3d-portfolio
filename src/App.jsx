import React, { useEffect } from 'react'
import Hero from './sections/Hero'
import ShowcaseSection from './sections/ShowcaseSection';
import AllProjects from './sections/AllProjects';
import NavBar from './components/NavBar';
import LogoSection from './components/LogoSection';
import FeatureCards from './sections/FeatureCards';
import ExperienceSection from './sections/ExperienceSection';
import TechStack from './sections/TechStack';
import Testimonials from './sections/Testimonials';
import Contact from './sections/Contact';
import Footer from './sections/Footer';
import { ContentState } from './components/PublicContent';
import { usePortfolio } from './public-api/usePortfolio';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useHomeEvent } from './public-api/engagement';

const apiMode = (import.meta.env.VITE_PUBLIC_CONTENT_MODE || 'static') !== 'static';

function useSiteMetadata(seo) {
  useEffect(() => {
    if (!seo?.title && !seo?.description) return;
    const original = document.title;
    if (seo.title) document.title = seo.title;
    const description = seo.description && document.createElement('meta');
    if (description) {
      description.name = 'description';
      description.content = seo.description;
      document.head.append(description);
    }
    return () => { document.title = original; description?.remove(); };
  }, [seo]);
}

const App = () => {
  useHomeEvent();
  const content = usePortfolio(apiMode);
  const settings = content.settings.data;
  useSiteMetadata(settings?.seo);
  const { professional, independent, experiences, skills, testimonials } = content;
  useEffect(() => {
    if (!apiMode) return;
    const frame = requestAnimationFrame(() => ScrollTrigger.refresh());
    return () => cancelAnimationFrame(frame);
  }, [settings, professional.data, independent.data, experiences.data, skills.data, testimonials.data]);
  return (
    <>
      <NavBar links={apiMode ? settings?.navLinks ?? [] : undefined} />
      <Hero settings={settings} apiMode={apiMode} />
      {apiMode && (!settings || content.settings.status !== 'ready') &&
        <div className="padding-x-lg"><ContentState resource={content.settings} label="site settings" empty="Site information has not been published yet." /></div>}
      <ShowcaseSection resource={apiMode ? content.professional : undefined} />
      <AllProjects resource={apiMode ? content.independent : undefined} />
      <LogoSection logos={apiMode ? settings?.logoIconsList ?? [] : undefined} />
      <FeatureCards items={apiMode ? settings?.abilities ?? [] : undefined} />
      {settings?.about?.body && <section id="about" className="section-padding">
        <div className="card-border rounded-xl p-8 mx-auto max-w-4xl">
          <h2 className="text-3xl font-semibold">{settings.about.title || 'About'}</h2>
          <p className="mt-5 whitespace-pre-wrap text-white-50">{settings.about.body}</p>
        </div>
      </section>}
      <ExperienceSection resource={apiMode ? content.experiences : undefined} />
      <TechStack resource={apiMode ? content.skills : undefined} />
      <Testimonials resource={apiMode ? content.testimonials : undefined} />
      <Contact />
      <Footer socials={settings?.socialImgs ?? []} />
    </>
  )
}

export default App;
