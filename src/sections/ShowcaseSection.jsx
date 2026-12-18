import React, { useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { ScrollTrigger } from "gsap/ScrollTrigger";

import { professionalWork } from "../constants";
import TitleHeader from "../components/TitleHeader";
import { ContentState, SafeImage } from "../components/PublicContent";
import { showcaseView } from "../public-api/content";
import { projectLinkClick } from "../public-api/engagement";

gsap.registerPlugin(ScrollTrigger);

const ShowcaseSection = ({ resource }) => {
  const projects = resource ? resource.data : professionalWork;
  const { slots: [primary, ...secondary], overflow } = showcaseView(projects ?? []);
  const sectionRef = useRef(null);

  useGSAP(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    gsap.utils.toArray('[data-showcase-card]', sectionRef.current).forEach((card, index) => {
      gsap.fromTo(
        card,
        {
          y: 50,
          opacity: 0,
        },
        {
          y: 0,
          opacity: 1,
          duration: 1,
          delay: 0.3 * (index + 1),
          scrollTrigger: {
            trigger: card,
            start: "top bottom-=100",
          },
        }
      );
    });
    gsap.fromTo(
      sectionRef.current,
      { opacity: 0 },
      { opacity: 1, duration: 1.5 }
    );
  }, { scope: sectionRef, dependencies: [projects], revertOnUpdate: true });
  return (
    <div id="work" ref={sectionRef} className="app-showcase">
      <div className="w-full">
        <TitleHeader title="Professional Work" />
        <ContentState resource={resource} label="professional projects" empty={!projects?.length && "No professional projects have been published yet."} />
        {projects?.length > 0 && <div className="showcaselayout mt-16">
          {primary && <div className="first-project-wrapper" data-showcase-card data-position="primary">
            <div className={`image-wrapper ${primary.presentationVariant === 'cream' ? 'bg-[#ffefdb]' : ''}`}>
              <SafeImage src={primary.imagePath} alt={`${primary.title} application screenshot`} className="!object-contain" />
            </div>
            <div className="text-content">
              <h2>{primary.title}</h2>
              <p className="text-white-50 md:text-xl">{primary.description}</p>
              {resource ? <ProjectNotes project={primary} /> : <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4" aria-label="InnovoraAI development areas">
                {[
                  { title: "Frontend", detail: "React → Next.js", path: "M3 5h18v14H3zM3 9h18M7 7h.01M10 7h.01" },
                  { title: "Authentication", detail: "JWT & protected routes", path: "M12 3 4 6v6c0 4 8 9 8 9s8-5 8-9V6l-8-3ZM8 12l3 3 5-6" },
                  { title: "Backend", detail: "FastAPI & REST APIs", path: "M4 3h16v7H4zM4 14h16v7H4zM8 6.5h.01M8 17.5h.01M12 10v4" },
                ].map((area) => (
                  <div key={area.title} className="card-border rounded-xl p-5 flex flex-col gap-4">
                    <svg className="size-8 text-blue-50" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d={area.path} />
                    </svg>
                    <div>
                      <h3 className="font-semibold text-white-50">{area.title}</h3>
                      <p className="text-sm text-blue-50 mt-2">{area.detail}</p>
                    </div>
                  </div>
                ))}
              </div>}
            </div>
          </div>}

          {secondary.some(Boolean) && <div className="project-list-wrapper overflow-hidden">
            {secondary.map((project, index) => project && <ShowcaseCard key={project.id} project={project} position={index === 0 ? 'secondary' : 'tertiary'} notes={!!resource} />)}
          </div>}
        </div>}
        {overflow.length > 0 && <div className="mt-12 grid-2-cols public-showcase-overflow">
          {overflow.map((project) => <ShowcaseCard key={project.id} project={project} notes />)}
        </div>}
      </div>
    </div>
  );
};

function ShowcaseCard({ project, position, notes }) {
  return <article className="project" data-showcase-card data-position={position}>
    <div className={`image-wrapper ${project.presentationVariant === 'dark' ? 'bg-black-100' : 'bg-[#ffefdb]'}`}>
      <SafeImage src={project.imagePath} alt={`${project.title} application screenshot`} />
    </div>
    <h2>{project.title}</h2>
    <p className="text-white-50 mt-3">{project.description}</p>
    {notes && <ProjectNotes project={project} />}
  </article>;
}

function ProjectNotes({ project }) {
  return <>
    {project.caption && <p className="mt-3 text-blue-50">{project.caption}</p>}
    {(project.mark || project.tags.length > 0) && <ul className="mt-3 flex flex-wrap gap-2 text-sm text-white-50">
      {[project.mark, ...project.tags].filter(Boolean).map((tag, index) =>
        <li key={`${tag}-${index}`} className="card-border rounded-lg px-3 py-1">{tag}</li>)}
    </ul>}
    {project.projectLink && <a href={project.projectLink} target="_blank" rel="noopener noreferrer" onClick={() => projectLinkClick(project.slug)} className="mt-3 inline-block text-white-50 underline">Live demo</a>}
  </>;
}

export default ShowcaseSection;
