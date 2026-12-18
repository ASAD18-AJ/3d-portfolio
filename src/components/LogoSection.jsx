import React from 'react'
import { logoIconsList } from '../constants/index.js'
import { SafeImage } from './PublicContent'

const LogoIcon = ({ icon }) => {
    return (
        <div className="flex-none flex-center marquee-item">
            <SafeImage src={icon.imgPath} alt={icon.name} />
        </div>
    )
}

const LogoSection = ({ logos = logoIconsList }) => {
  if (!logos.length) return null
  return (
    <div className='md:my-20 my-10 relative'>
        <div className="gradient-edge" />
        <div  className='gradient-edge'/>

        <div className="marquee h-52">
            <div className="marquee-box md:gap-12 gap-5">
                {logos.map((icon, index) => (
                    <LogoIcon key={`${icon.imgPath}-${index}`} icon={icon} />
                ))}
            </div>
        </div>
    </div>
  )
}

export default LogoSection;
