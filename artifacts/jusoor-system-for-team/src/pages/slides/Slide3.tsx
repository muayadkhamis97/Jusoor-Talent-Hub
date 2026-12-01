const base = import.meta.env.BASE_URL;

export default function Slide3() {
  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#f8f7f4] font-body text-[#252525]">
      <div className="absolute left-0 top-0 h-full w-[34vw] bg-[#c0212e]">
        <img
          src={`${base}template-white-logo.png`}
          alt="Jusoor"
          crossOrigin="anonymous"
          className="absolute left-[6vw] top-[7vh] h-[18vh] w-[12vw] object-contain"
        />
        <h1 className="absolute left-[6vw] top-[37vh] w-[25vw] font-display text-[4.5vw] font-extrabold leading-[1.02] tracking-[-0.04em] text-white">
          Candidate journey
        </h1>
        <div className="absolute bottom-[8vh] left-0 h-[24vh] w-[19vw] rounded-r-full border-[1.1vw] border-l-0 border-white/20" />
      </div>
      <div className="absolute right-[8vw] top-[14vh] w-[54vw]">
        <div className="flex items-center gap-[2vw] border-b border-[#d9d6d2] py-[3.1vh]">
          <span className="font-display text-[3.5vw] font-extrabold text-[#c0212e]">01</span>
          <p className="text-[2.15vw] leading-snug">Register as talent in English or Arabic</p>
        </div>
        <div className="flex items-center gap-[2vw] border-b border-[#d9d6d2] py-[3.1vh]">
          <span className="font-display text-[3.5vw] font-extrabold text-[#c0212e]">02</span>
          <p className="text-[2.15vw] leading-snug">Add profile details, a photo, and a CV</p>
        </div>
        <div className="flex items-center gap-[2vw] border-b border-[#d9d6d2] py-[3.1vh]">
          <span className="font-display text-[3.5vw] font-extrabold text-[#c0212e]">03</span>
          <p className="text-[2.15vw] leading-snug">Wait for profile approval before applying</p>
        </div>
        <div className="flex items-center gap-[2vw] py-[3.1vh]">
          <span className="font-display text-[3.5vw] font-extrabold text-[#c0212e]">04</span>
          <p className="text-[2.15vw] leading-snug">Track or withdraw applications</p>
        </div>
      </div>
      <img
        src={`${base}jusoor-logo-full.png`}
        alt="Jusoor"
        crossOrigin="anonymous"
        className="absolute bottom-[5vh] right-[6vw] h-[12vh] w-[8vw] object-contain"
      />
    </div>
  );
}
