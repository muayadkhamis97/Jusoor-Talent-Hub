const base = import.meta.env.BASE_URL;

export default function Slide4() {
  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#f8f7f4] font-body text-[#252525]">
      <img
        src={`${base}template-red-mark.png`}
        alt=""
        crossOrigin="anonymous"
        className="absolute right-0 top-0 h-full w-[17vw] object-cover"
      />
      <div className="absolute right-[3vw] top-[5vh] z-10 h-[14vh] w-[9vw]">
        <img
          src={`${base}template-white-logo.png`}
          alt="Jusoor"
          crossOrigin="anonymous"
          className="h-full w-full object-contain"
        />
      </div>
      <div className="absolute left-[7vw] top-[12vh] w-[70vw]">
        <h1 className="font-display text-[4.5vw] font-extrabold leading-[1.02] tracking-[-0.04em]">
          Employer journey
        </h1>
        <div className="mt-[6vh] w-[69vw]">
          <div className="flex min-h-[11vh] items-center border-b border-[#d9d6d2]">
            <span className="mr-[2vw] h-[1.5vh] w-[1vw] shrink-0 bg-[#c0212e]" />
            <p className="text-[2.3vw] leading-snug">Create an employer account and add a company logo</p>
          </div>
          <div className="flex min-h-[11vh] items-center border-b border-[#d9d6d2]">
            <span className="mr-[2vw] h-[1.5vh] w-[1vw] shrink-0 bg-[#c0212e]" />
            <p className="text-[2.3vw] leading-snug">Submit job postings for admin review</p>
          </div>
          <div className="flex min-h-[11vh] items-center border-b border-[#d9d6d2]">
            <span className="mr-[2vw] h-[1.5vh] w-[1vw] shrink-0 bg-[#c0212e]" />
            <p className="text-[2.3vw] leading-snug">Review approved applicants to the employer’s own openings</p>
          </div>
          <div className="flex min-h-[11vh] items-center">
            <span className="mr-[2vw] h-[1.5vh] w-[1vw] shrink-0 bg-[#c0212e]" />
            <p className="text-[2.3vw] leading-snug">Keep internal hiring notes private from candidates</p>
          </div>
        </div>
      </div>
      <img
        src={`${base}jusoor-logo-full.png`}
        alt="Jusoor"
        crossOrigin="anonymous"
        className="absolute bottom-[5vh] left-[7vw] h-[12vh] w-[8vw] object-contain"
      />
    </div>
  );
}
