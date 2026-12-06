export function SahulatLogo({ showWordmark = true, size = 32, inverted = false }) {
  const fill = inverted ? '#FFFFFF' : '#125FD6';
  const cut = inverted ? '#125FD6' : '#FFFFFF';
  const textClass = inverted ? 'text-white' : 'text-[#16191D]';

  return (
    <span className="inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0">
      {/* Bold geometric dome/service mark in Cobalt Blue matching the reference wordmark rhythm */}
      <svg
        width={size}
        height={size}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <path
          d="M5 24.5C5 15.2 11.1 7 18.2 7C25.3 7 31 15.2 31 24.5C31 26.8 29.2 28.5 27 28.5H9C6.8 28.5 5 26.8 5 24.5Z"
          fill={fill}
        />
        <path
          d="M12.5 28.5L18.2 17.8L23.9 28.5H12.5Z"
          fill={cut}
          fillOpacity="0.95"
        />
        <circle cx="18.2" cy="13.2" r="1.9" fill={cut} />
      </svg>
      {showWordmark && (
        <span className={`font-display text-[20px] font-extrabold tracking-[-0.03em] ${textClass}`}>
          Sahulat.
        </span>
      )}
    </span>
  );
}

export default SahulatLogo;
