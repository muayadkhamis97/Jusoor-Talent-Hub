const base = import.meta.env.BASE_URL;

export default function Slide4() {
  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#f8f7f4] font-body text-[#252525]">
      <div className="absolute left-0 top-0 h-[1.6vh] w-full bg-[#c0212e]" />
      <div className="absolute left-[7vw] top-[11vh] w-[44vw]">
        <h1 className="font-display text-[4.5vw] font-extrabold leading-[1.02] tracking-[-0.04em]">
          Employer journey
        </h1>
        <div className="mt-[5vh] w-[43vw]">
          <div className="flex min-h-[12vh] items-center border-b border-[#d9d6d2]">
            <span className="mr-[1.6vw] h-[1.5vh] w-[0.8vw] shrink-0 bg-[#c0212e]" />
            <p className="text-[2.3vw] leading-snug">Create an employer account and add a company logo</p>
          </div>
          <div className="flex min-h-[12vh] items-center border-b border-[#d9d6d2]">
            <span className="mr-[1.6vw] h-[1.5vh] w-[0.8vw] shrink-0 bg-[#c0212e]" />
            <p className="text-[2.3vw] leading-snug">Submit job postings for admin review</p>
          </div>
          <div className="flex min-h-[12vh] items-center border-b border-[#d9d6d2]">
            <span className="mr-[1.6vw] h-[1.5vh] w-[0.8vw] shrink-0 bg-[#c0212e]" />
            <p className="text-[2.3vw] leading-snug">Review approved applicants to the employer’s own openings</p>
          </div>
          <div className="flex min-h-[12vh] items-center">
            <span className="mr-[1.6vw] h-[1.5vh] w-[0.8vw] shrink-0 bg-[#c0212e]" />
            <p className="text-[2.3vw] leading-snug">Keep internal hiring notes private from candidates</p>
          </div>
        </div>
      </div>
      <div className="absolute right-[6vw] top-[24vh] h-[48vh] w-[41vw] overflow-hidden border border-[#d9d6d2] shadow-[0_1.5vh_3vw_rgba(37,37,37,0.10)]">
        <img
          src={`${base}talent-hub-home-screen.jpg`}
          alt="Screenshot of the Jusoor Talent Hub employer landing page"
          crossOrigin="anonymous"
          className="h-full w-full object-cover"
        />
      </div>
    </div>
  );
}
