const base = import.meta.env.BASE_URL;

export default function Slide2() {
  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#f8f7f4] font-body text-[#252525]">
      <div className="absolute right-0 top-0 h-full w-[27vw] bg-[#c0212e]">
        <img
          src={`${base}template-white-logo.png`}
          alt="Jusoor"
          crossOrigin="anonymous"
          className="absolute right-[5vw] top-[8vh] h-[19vh] w-[12vw] object-contain"
        />
        <div className="absolute bottom-[8vh] right-0 h-[36vh] w-[20vw] rounded-l-full border-[1.2vw] border-r-0 border-white/20" />
      </div>
      <div className="absolute left-[7vw] top-[12vh] w-[58vw]">
        <h1 className="font-display text-[4.2vw] font-extrabold leading-[1.05] tracking-[-0.04em]">
          One platform, three connected parts
        </h1>
        <div className="mt-[6vh] space-y-[3vh]">
          <div className="flex gap-[2vw] border-b border-[#d9d6d2] pb-[2.2vh]">
            <span className="mt-[0.7vh] h-[1.4vh] w-[0.8vw] shrink-0 bg-[#c0212e]" />
            <p className="text-[2.1vw] leading-snug">
              Public Jusoor pages introduce the agency and Career Development Program
            </p>
          </div>
          <div className="flex gap-[2vw] border-b border-[#d9d6d2] pb-[2.2vh]">
            <span className="mt-[0.7vh] h-[1.4vh] w-[0.8vw] shrink-0 bg-[#c0212e]" />
            <p className="text-[2.1vw] leading-snug">
              Talent workspace supports profiles, CVs, photos, and applications
            </p>
          </div>
          <div className="flex gap-[2vw] border-b border-[#d9d6d2] pb-[2.2vh]">
            <span className="mt-[0.7vh] h-[1.4vh] w-[0.8vw] shrink-0 bg-[#c0212e]" />
            <p className="text-[2.1vw] leading-snug">
              Employer workspace supports company branding, openings, and applicants
            </p>
          </div>
          <div className="flex gap-[2vw]">
            <span className="mt-[0.7vh] h-[1.4vh] w-[0.8vw] shrink-0 bg-[#c0212e]" />
            <p className="text-[2.1vw] leading-snug">
              Staff workspace manages access and approvals
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
