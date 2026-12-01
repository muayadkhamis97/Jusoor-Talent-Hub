const base = import.meta.env.BASE_URL;

export default function Slide6() {
  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#f8f7f4] font-body text-[#252525]">
      <div className="absolute left-0 top-0 h-[2vh] w-full bg-[#c0212e]" />
      <img
        src={`${base}jusoor-logo-full.png`}
        alt="Jusoor"
        crossOrigin="anonymous"
        className="absolute right-[6vw] top-[5vh] h-[13vh] w-[9vw] object-contain"
      />
      <h1 className="absolute left-[7vw] top-[10vh] w-[67vw] font-display text-[4.3vw] font-extrabold leading-[1.02] tracking-[-0.04em]">
        Approval gates and visibility
      </h1>
      <div className="absolute left-[7vw] top-[31vh] grid w-[86vw] grid-cols-3 gap-[2vw]">
        <div className="min-h-[22vh] bg-[#c0212e] px-[2vw] py-[3vh] text-white">
          <p className="text-[2vw] font-semibold leading-snug">Candidate profile: approved before applying</p>
        </div>
        <div className="min-h-[22vh] bg-[#6e7073] px-[2vw] py-[3vh] text-white">
          <p className="text-[2vw] font-semibold leading-snug">Job posting: approved before public listing</p>
        </div>
        <div className="min-h-[22vh] bg-[#252525] px-[2vw] py-[3vh] text-white">
          <p className="text-[2vw] font-semibold leading-snug">Each application: approved before employer visibility</p>
        </div>
      </div>
      <div className="absolute left-[7vw] top-[63vh] w-[83vw] space-y-[2.4vh]">
        <div className="flex gap-[1.5vw]">
          <span className="mt-[1vh] h-[1.3vh] w-[0.8vw] shrink-0 bg-[#c0212e]" />
          <p className="text-[2vw] leading-snug">Employer access is limited to its own openings and applicants</p>
        </div>
        <div className="flex gap-[1.5vw]">
          <span className="mt-[1vh] h-[1.3vh] w-[0.8vw] shrink-0 bg-[#c0212e]" />
          <p className="text-[2vw] leading-snug">Candidate cover notes remain separate from internal hiring notes</p>
        </div>
      </div>
      <img
        src={`${base}template-red-mark.png`}
        alt=""
        crossOrigin="anonymous"
        className="absolute bottom-0 left-0 h-[15vh] w-[6vw] object-cover object-left"
      />
    </div>
  );
}
