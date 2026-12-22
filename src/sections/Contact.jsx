import React, { useEffect, useRef, useState } from "react";
import TitleHeader from "../components/TitleHeader";
import ContactExperience from "../components/ContactExperience";
import { client } from "../public-api/usePortfolio";

const ContactScene = React.memo(ContactExperience);
const contactFields = ["name", "email", "message"];

function contactProblem(error) {
  if (error.status === 400) return "Check your name, email address and message, then try again.";
  if (error.status === 429) return "Too many messages have been sent. Please wait before trying again.";
  return "We could not confirm receipt of your message. Your text is still here. Please wait before trying again.";
}

const Contact = () => {
  const request = useRef(null);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => () => request.current?.abort(), []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (request.current) return;
    const form = e.currentTarget;
    const fields = new FormData(form);
    const body = Object.fromEntries([...contactFields, 'website'].map((key) => [key, String(fields.get(key) ?? '').trim()]));
    if (contactFields.some((key) => !body[key])) {
      setFeedback({ error: true, message: "Enter your name, email address and message." });
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setFeedback(null);
    try {
      const accepted = await client().contact(body, controller.signal);
      if (!controller.signal.aborted) {
        form.reset();
        setFeedback({ message: accepted.message });
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        const fields = error.status === 400 && Array.isArray(error.details) ? error.details.map(({ field }) => field) : [];
        setFeedback({ error: true, message: contactProblem(error), fields });
      }
    } finally {
      if (request.current === controller) request.current = null;
      if (!controller.signal.aborted) setLoading(false);
    }
  };
  return (
    <section id="contact" className="flex-center section-padding">
      <div className="w-full h-full md:px-10 px-5">
        <TitleHeader
          title="Get In Touch With Me"
          sub="📅 Contact Information"
        />
        <div className="mt-16 grid-12-cols">
          <div className="xl:col-span-5">
            <div className="flex-center card-border rounded-xl p-10">
              <form
                onSubmit={handleSubmit}
                onChange={() => { if (feedback) setFeedback(null); }}
                className="w-full flex flex-col gap-7"
                aria-busy={loading}
              >
                <div >
                  <label htmlFor="name">Name</label>
                  <input
                    type="text"
                    id="name"
                    name="name"
                    placeholder="Your name"
                    autoComplete="name"
                    maxLength={120}
                    disabled={loading}
                    aria-invalid={feedback?.fields?.includes('name') || undefined}
                    required
                  />
                </div>
                <div >
                  <label htmlFor="email">Email</label>
                  <input
                    type="email"
                    name="email"
                    id="email"
                    placeholder="Your email address"
                    autoComplete="email"
                    maxLength={254}
                    disabled={loading}
                    aria-invalid={feedback?.fields?.includes('email') || undefined}
                    required
                  />
                </div>

                <div>
                  <label htmlFor="message">Message</label>
                  <textarea
                    id="message"
                    name="message"
                    rows="5"
                    placeholder="Your message"
                    maxLength={5000}
                    disabled={loading}
                    aria-invalid={feedback?.fields?.includes('message') || undefined}
                    required
                  ></textarea>
                </div>
                <div hidden>
                  <label htmlFor="contact-website">Leave this field blank</label>
                  <input id="contact-website" name="website" tabIndex={-1} autoComplete="off" maxLength={200} />
                </div>
                {feedback && <p className="public-contact-feedback" role={feedback.error ? 'alert' : 'status'}>{feedback.message}</p>}
                <button
                  type="submit"
                  disabled={loading}
                >
                  <div className="cta-button group">
                    <div className="bg-circle" />
                    <p className="text">{loading ? "Sending...": "Send Message"}</p>
                    <div className="arrow-wrapper">
                      <img src="/images/arrow-down.svg" alt="arrow" />
                    </div>
                  </div>
                </button>
              </form>
            </div>
          </div>
          <div className="xl:col-span-7 min-h-96">
            <div className="w-full h-full bg-[#cd7c2e] hover:cursor-grab rounded-3xl overflow-hidden">
              <ContactScene />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default Contact;
