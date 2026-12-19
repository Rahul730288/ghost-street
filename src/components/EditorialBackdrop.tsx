import heroListenerImg from "@/assets/hero-listener.webp";
import { useWorld } from "@/context/WorldContext";

export function EditorialBackdrop() {
  const { theme } = useWorld();
  const isNight = theme === "night";

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none">
      {/* Base ambient washed studio gradient */}
      <div
        className="absolute inset-0 transition-colors duration-500"
        style={{
          background: isNight
            ? "radial-gradient(circle at 75% 15%, rgba(242, 156, 181, 0.14), transparent 44%), radial-gradient(circle at 20% 80%, rgba(110, 231, 162, 0.12), transparent 50%), linear-gradient(160deg, #09120D 0%, #0E1B15 100%)"
            : "radial-gradient(circle at 82% 16%, rgba(250, 217, 227, 0.55) 0%, rgba(255, 255, 255, 0) 48%), radial-gradient(circle at 18% 72%, rgba(180, 240, 203, 0.45) 0%, rgba(255, 255, 255, 0) 52%), linear-gradient(180deg, #FFFFFF 0%, #EDF8F1 100%)",
        }}
      />

      {/* Soft blurred enlarged character silhouette behind the outer frame (Dribbble 24670514 motif) */}
      <img
        src={heroListenerImg}
        alt=""
        className={`hidden md:block absolute -top-16 left-1/2 -translate-x-1/2 w-[1080px] max-w-none blur-[60px] transition-opacity duration-500 ${
          isNight ? "opacity-[0.16]" : "opacity-[0.34]"
        }`}
      />

      {/* Delicate etched hairline acoustic wings & contour lines on glass canvas */}
      <svg
        viewBox="0 0 1440 900"
        fill="none"
        className="absolute inset-0 h-full w-full opacity-55"
        preserveAspectRatio="xMidYMid slice"
      >
        <g stroke={isNight ? "#6EE7A2" : "#7DDAA2"} strokeWidth="1" strokeOpacity="0.32">
          <path d="M980 60 C 1180 40, 1340 160, 1390 310 C 1220 270, 1080 180, 980 60 Z" />
          <path d="M1040 140 C 1210 150, 1330 245, 1350 385 C 1210 345, 1090 260, 1040 140 Z" />
          <path d="M120 480 C 260 440, 390 520, 440 660 C 300 660, 180 580, 120 480 Z" />
        </g>
        <g stroke={isNight ? "#F5B2C6" : "#EB96AF"} strokeWidth="1" strokeOpacity="0.28">
          <circle cx="1140" cy="240" r="190" strokeDasharray="6 8" />
          <circle cx="290" cy="640" r="140" strokeDasharray="4 8" />
        </g>
      </svg>
    </div>
  );
}
