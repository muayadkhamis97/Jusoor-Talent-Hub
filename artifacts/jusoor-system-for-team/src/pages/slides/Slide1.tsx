const base = import.meta.env.BASE_URL;

export default function Slide1() {
  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#f8f7f4] font-body text-[#252525]">
      <img
        src={`${base}template-red-mark.png`}
        alt=""
        crossOrigin="anonymous"
        className="absolute left-0 top-0 h-full w-[21vw] object-cover"
      />
      <img
        src={`${base}template-white-logo.png`}
        alt="Jusoor"
        crossOrigin="anonymous"
        className="absolute left-[3.2vw] top-[5vh] h-[18vh] w-[10vw] object-contain"
      />
      <div className="absolute left-[25vw] top-[28vh] w-[28vw]">
        <h1 className="font-display text-[5.1vw] font-extrabold leading-[0.98] tracking-[-0.045em]">
          Jusoor Talent Hub
        </h1>
        <p className="mt-[4vh] text-[2.5vw] font-semibold leading-tight text-[#c0212e]">
          Bridging the Opportunity Gap
        </p>
        <p className="mt-[2vh] text-[1.9vw] leading-snug text-[#6e7073]">
          A team overview of the platform
        </p>
      </div>
      <div className="absolute right-[4vw] top-[12vh] h-[76vh] w-[42vw] overflow-hidden rounded-tl-[8vw] rounded-br-[4vw]">
        <img
          src={`${base}jusoor-team.jpg`}
          alt="Jusoor team members together"
          crossOrigin="anonymous"
          className="h-full w-full object-cover object-center"
        />
      </div>
      <div className="absolute bottom-0 right-[4vw] h-[1.5vh] w-[42vw] bg-[#c0212e]" />
    </div>
  );
}
