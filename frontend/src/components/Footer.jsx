import React from 'react';
import { Linkedin, Mail } from 'lucide-react';

const developers = [
  {
    name: 'Somnath Bedia',
    role: 'Full-Stack & AI Developer',
    linkedin: 'https://www.linkedin.com/in/somnath-bedia-640178225/',
    email: 'somnathbedia7@gmail.com',
  },
  {
    name: 'Dilip Kumar Mahto',
    role: 'Frontend Developer',
    linkedin: 'https://www.linkedin.com/in/dilip-kumar-mahto-8ab541262/',
    email: 'dilipkrmahto84@gmail.com',
  },
];

const Footer = () => {
  return (
    <footer className="bg-slate-950 text-slate-300 border-t border-slate-800 mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="text-center md:text-left">
            <h3 className="text-base font-extrabold text-white tracking-tight">
              Supply Chain <span className="text-indigo-400">AI</span>
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Dual-Agent Logistics & Market Intelligence Platform
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-4">
            {developers.map((dev, index) => (
              <div
                key={index}
                className="bg-slate-900 border border-slate-800 rounded-xl px-4 py-2.5 flex items-center gap-4"
              >
                <div>
                  <p className="text-xs font-bold text-white">{dev.name}</p>
                  <p className="text-[11px] text-slate-400">{dev.role}</p>
                </div>
                <div className="flex items-center gap-2 border-l border-slate-800 pl-3">
                  <a
                    href={dev.linkedin}
                    target="_blank"
                    rel="noreferrer"
                    title={`${dev.name} LinkedIn`}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-indigo-600 text-slate-300 hover:text-white transition"
                  >
                    <Linkedin className="w-4 h-4" />
                  </a>
                  <a
                    href={`mailto:${dev.email}`}
                    title={`Email ${dev.name}`}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-emerald-600 text-slate-300 hover:text-white transition"
                  >
                    <Mail className="w-4 h-4" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-slate-800/80 text-center text-[11px] text-slate-500">
          © {new Date().getFullYear()} Supply Chain AI. Built by {developers[0].name} & {developers[1].name}.
        </div>
      </div>
    </footer>
  );
};

export default Footer;