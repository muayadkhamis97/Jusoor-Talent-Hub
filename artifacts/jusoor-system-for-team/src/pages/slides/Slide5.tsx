const base = import.meta.env.BASE_URL;

export default function Slide5() {
  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#c0212e] font-body text-white">
      <img
        src={`${base}template-white-logo.png`}
        alt="Jusoor"
        crossOrigin="anonymous"
        className="absolute left-[6vw] top-[6vh] h-[19vh] w-[12vw] object-contain"
      />
      <h1 className="absolute left-[7vw] top-[28vh] w-[36vw] font-display text-[4.8vw] font-extrabold leading-[1.02] tracking-[-0.04em]">
        Jusoor team controls
      </h1>
      <div className="absolute right-[8vw] top-[17vh] w-[48vw]">
        <div className="flex gap-[1.8vw] border-b border-white/30 py-[3vh]">
          <span className="mt-[1vh] h-[1.3vh] w-[0.8vw] shrink-0 bg-white" />
          <p className="text-[2.1vw] leading-snug">Admins invite recruiters and add talent</p>
        </div>
        <div className="flex gap-[1.8vw] border-b border-white/30 py-[3vh]">
          <span className="mt-[1vh] h-[1.3vh] w-[0.8vw] shrink-0 bg-white" />
          <p className="text-[2.1vw] leading-snug">Admins review profiles, postings, and applications</p>
        </div>
        <div className="flex gap-[1.8vw] border-b border-white/30 py-[3vh]">
          <span className="mt-[1vh] h-[1.3vh] w-[0.8vw] shrink-0 bg-white" />
          <p className="text-[2.1vw] leading-snug">Recruiters manage their own profiles and openings, plus related applications</p>
        </div>
        <div className="flex gap-[1.8vw] py-[3vh]">
          <span className="mt-[1vh] h-[1.3vh] w-[0.8vw] shrink-0 bg-white" />
          <p className="text-[2.1vw] leading-snug">Each employer manages only its own openings</p>
        </div>
      </div>
      <div className="absolute bottom-[7vh] right-0 h-[20vh] w-[24vw] rounded-l-full border-[1.2vw] border-r-0 border-white/20" />
    </div>
  );
}
