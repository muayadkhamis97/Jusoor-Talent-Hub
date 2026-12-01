const base = import.meta.env.BASE_URL;

export default function Slide2() {
  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#f8f7f4] font-body text-[#252525]">
      <div className="absolute left-0 top-0 h-[1.6vh] w-full bg-[#c0212e]" />
      <div className="absolute left-[7vw] top-[10vh] w-[44vw]">
        <h1 className="font-display text-[4.1vw] font-extrabold leading-[1.05] tracking-[-0.04em]">
          One platform, three connected parts
        </h1>
        <div className="mt-[5vh] space-y-[2.4vh]">
          <div className="flex gap-[1.6vw]">
            <span className="mt-[0.7vh] h-[1.3vh] w-[0.75vw] shrink-0 bg-[#c0212e]" />
            <p className="text-[2vw] leading-snug">
              Public Jusoor pages introduce the agency and Career Development Program
            </p>
          </div>
          <div className="flex gap-[1.6vw]">
            <span className="mt-[0.7vh] h-[1.3vh] w-[0.75vw] shrink-0 bg-[#c0212e]" />
            <p className="text-[2vw] leading-snug">
              Talent workspace supports profiles, CVs, photos, and applications
            </p>
          </div>
          <div className="flex gap-[1.6vw]">
            <span className="mt-[0.7vh] h-[1.3vh] w-[0.75vw] shrink-0 bg-[#c0212e]" />
            <p className="text-[2vw] leading-snug">
              Employer workspace supports company branding, openings, and applicants
            </p>
          </div>
          <div className="flex gap-[1.6vw]">
            <span className="mt-[0.7vh] h-[1.3vh] w-[0.75vw] shrink-0 bg-[#c0212e]" />
            <p className="text-[2vw] leading-snug">
              Staff workspace manages access and approvals
            </p>
          </div>
        </div>
      </div>
      <div className="absolute right-[6vw] top-[24vh] h-[48vh] w-[41vw] overflow-hidden border border-[#d9d6d2] shadow-[0_1.5vh_3vw_rgba(37,37,37,0.10)]">
        <img
          src={`${base}career-program-screen.jpg`}
          alt="Screenshot of Jusoor's Career Development Program page"
          crossOrigin="anonymous"
          className="h-full w-full object-cover"
        />
      </div>
    </div>
  );
}
