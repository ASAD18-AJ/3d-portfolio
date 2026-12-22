import React, { useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import TitleHeader from "../components/TitleHeader";
import { allProjects } from "../constants";
import { ContentState, SafeImage } from "../components/PublicContent";
import { safeLink } from "../public-api/content";
import { projectLinkClick } from "../public-api/engagement";

gsap.registerPlugin(ScrollTrigger);

const legacyProjects = allProjects.filter((project) => !project.hidden && !project.contentNote);

const AllProjects = ({ resource }) => {
  const sectionRef = useRef(null);
  const projects = resource ? resource.data : legacyProjects;

  useGSAP(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Animate section title
    gsap.fromTo(
      sectionRef.current,
      { opacity: 0, y: 20 },
      { opacity: 1, y: 0, duration: 1 }
    );

    // Animate each project card
    gsap.utils.toArray('.project-card', sectionRef.current).forEach((card, index) => {
      gsap.fromTo(
        card,
        {
          y: 50,
          opacity: 0,
        },
        {
          y: 0,
          opacity: 1,
          duration: 0.8,
          delay: 0.1 * (index + 1),
          scrollTrigger: {
            trigger: card,
            start: "top bottom-=100",
          },
        }
      );
    });
  }, { scope: sectionRef, dependencies: [projects], revertOnUpdate: true });

  return (
    <section id="projects" className="flex-center section-padding">
      <div className="w-full" ref={sectionRef}>
        <TitleHeader
          title="Independent Projects"
          sub="Personal projects & prototypes"
        />

        <ContentState resource={resource} label="independent projects" empty={!projects?.length && "No independent projects have been published yet."} />
        {projects?.length > 0 && <div className="mt-16 projects-grid">
          {projects.map((project) => (
            <div
              key={project.id}
              className={`project-card group ${
                project.featured ? "featured" : ""
              }`}
            >
              <div className={`project-image-wrapper ${project.presentationVariant === 'cream' ? 'bg-[#ffefdb]' : ''}`}>
                <SafeImage
                  src={project.imagePath}
                  alt={project.title}
                  className="project-image"
                />
                <div className="project-overlay">
                  {safeLink(project.projectLink) ? <a href={safeLink(project.projectLink)} target="_blank" rel="noopener noreferrer" onClick={() => projectLinkClick(project.slug)} className="view-btn" aria-label={`Open ${project.title} live demo`}>Live Demo</a> : <span className="view-btn">Live link unavailable</span>}
                </div>
              </div>

              <div className="project-content">
                <h3 className="project-title">{project.title}</h3>
                <p className="text-sm md:text-base leading-relaxed text-white-50">
                  {project.longDescription || project.description}
                </p>

                <div className="project-tags">
                  {project.tags.map((tag, index) => (
                    <span key={`${tag}-${index}`} className="tag">
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>}

      </div>
    </section>
  );
};

export default AllProjects;
