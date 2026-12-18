import React from 'react'
import TitleHeader from '../components/TitleHeader'
import GlowCard from '../components/GlowCard'
import { testimonials as legacyTestimonials } from '../constants'
import { ContentState, SafeImage } from '../components/PublicContent'

const Testimonials = ({ resource }) => {
  const testimonials = resource ? resource.data : legacyTestimonials
  return (
    <section id='testimonials' className='flex-center section-padding'>
        <div className="w-full h-full md:px-10 px-5">
            <TitleHeader title="What People Say About Me?" sub="⭐ Client Feedback Highlights" />
            <ContentState resource={resource ?? { status: 'ready' }} label="testimonials" empty={!testimonials?.length && "No verified testimonials have been published yet."} />
            {testimonials?.length > 0 && <div className="lg:columns-3 md:columns-2 columns-1 mt-16">
                {testimonials.map(({id, imgPath, name, mentions, role, company, review})=> (
                    <GlowCard key={id ?? mentions} card={{review}} stars={!resource}>
                        <div className="flex items-center gap-3">
                            <div>
                                <SafeImage src={imgPath} alt={name} />
                            </div>
                            <div>
                                <p className='font-bold'>{name}</p>
                                <p className='text-white-50'>{[role, company].filter(Boolean).join(' · ') || mentions}</p>
                            </div>
                        </div>
                    </GlowCard>
                ))}
            </div>}
        </div>
    </section>
  )
}

export default Testimonials
