import React, { useEffect, useRef, useState } from "react";
import TitleHeader from "../components/TitleHeader";
import { techStackIcons } from "../constants";
import TechIcon from "../components/Models/TechLogos/TechIcon";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ContentState, ModelFallback, SafeImage } from "../components/PublicContent";

const skillLogos = new Map([
  ['React', '/images/logos/react.png'],
  ['Node.js', '/images/logos/node.png'],
  ['Python', '/images/logos/python.svg'],
  ['Git', '/images/logos/git.svg'],
]);

const VisibleModel = React.memo(function VisibleModel({ icon }) {
  const frame = useRef(null);
  const [visible, setVisible] = useState(false);
  const [failedModel, setFailedModel] = useState(null);
  useEffect(() => {
    if (!icon.modelPath || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(([entry]) => {
      setVisible(entry.isIntersecting);
      if (!entry.isIntersecting) setFailedModel(null);
    });
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, [icon.modelPath]);
  useEffect(() => {
    const container = frame.current;
    const onContextLost = () => setFailedModel(icon.modelPath);
    container.addEventListener('webglcontextlost', onContextLost, true);
    container.addEventListener('webglcontextcreationerror', onContextLost, true);
    return () => {
      container.removeEventListener('webglcontextlost', onContextLost, true);
      container.removeEventListener('webglcontextcreationerror', onContextLost, true);
    };
  }, [icon.modelPath]);
  return <div ref={frame} className="size-full">
    {(visible || !icon.modelPath || !('IntersectionObserver' in window)) &&
      <ModelFallback modelPath={failedModel === icon.modelPath ? undefined : icon.modelPath} fallback={
        <span role="img" aria-label="3D preview unavailable" className="flex size-full items-center justify-center">
          {skillLogos.has(icon.name)
            ? <SafeImage src={skillLogos.get(icon.name)} alt="" className="size-28 object-contain" />
            : <span className="rounded-2xl border border-blue-50 bg-black-200 px-4 py-5 text-lg font-semibold">
                {icon.mark || icon.name}
              </span>}
        </span>
      }>
        <TechIcon model={icon} />
      </ModelFallback>}
  </div>;
});

const TechStack = ({ resource }) => {
  const scope = useRef(null);
  const icons = resource ? resource.data : techStackIcons;
  useGSAP(() => {
    if (!icons?.length) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    gsap.fromTo(
      ".tech-card",
      { y: 50, opacity: 0 },
      {
        y: 0,
        opacity: 1,
        duration: 1,
        ease: "power2.inOut",
        stagger: 0.2,
        scrollTrigger: {
          trigger: "#skills",
          start: "top center",
        },
      },
    );
  }, { scope, dependencies: [icons], revertOnUpdate: true });
  return (
    <div id="skills" ref={scope} className="flex-center section-padding">
      <div className="w-full h-full md:px-10 px-5">
        <TitleHeader
          title="My Preferred Tech Stack"
          sub="Technologies I use across professional work and projects"
        />
        <ContentState resource={resource} label="skills" empty={!icons?.length && "No skills have been published yet."} />
        {icons?.length > 0 && <div className="tech-grid">

          {icons.map((icon) => (
            <div
              key={icon.id ?? icon.name}
              className="card-border tech-card overflow-hidden group xl:rounded-full rounded-lg"
            >
              <div className="tech-card-animated-bg" />
              <div className="tech-card-content">
                <div className="tech-icon-wrapper">
                  {icon.type === "model" ? (
                    <VisibleModel icon={icon} />
                  ) : icon.type === "text" ? (
                    <span className="flex items-center justify-center size-28 rounded-2xl border border-blue-50 bg-black-200 text-white-50 text-3xl font-semibold" aria-hidden="true">{icon.mark || '—'}</span>
                  ) : (
                    <SafeImage src={icon.imgPath} alt={icon.name} className={icon.size}/>
                  )}
                </div>

                <div className="padding-x w-full">
                  <p>{icon.name}</p>
                </div>
              </div>
            </div>
          ))}
        </div>}
      </div>
    </div>
  );
};

export default TechStack;
