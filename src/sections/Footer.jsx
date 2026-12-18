import React from 'react'
import { SafeImage } from '../components/PublicContent'
import { client, usePublicRequest } from '../public-api/usePortfolio'

const loadBlog = (signal) => client().blog(1, '', signal, 1)

const Footer = ({ socials }) => {
  const blog = usePublicRequest(loadBlog)
  return (
    <footer className='footer'>
        <div className="footer-container">
            <div className="flex flex-col justify-center md:items-start items-center">
                <a href="#hero">Back to top</a>
                {blog.data?.data.length > 0 && <a href="/blog">Technical blog</a>}
            </div>
            <div className="socials">
                {socials.map((img, index) => (
                    <a className="icon" href={img.url} key={`${img.url}-${index}`} target="_blank" rel="noopener noreferrer" aria-label={img.name}>
                        <SafeImage src={img.imgPath} alt="" />
                    </a>
                ))}
            </div>
            <div className="flex flex-col justify-center items-center md:items-end">
                <div className="text-center md:text-end">
                    <p>© {new Date().getFullYear()} | Asad. All rights reserved.</p>
                </div>
            </div>
        </div>
    </footer>
  )
}

export default Footer
