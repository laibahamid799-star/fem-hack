import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronDown } from 'lucide-react';

/**
 * Accessible, animated custom dropdown replacing native <select> elements.
 * Supports variants: 'field' | 'filter' | 'inline' | 'compact'
 */
export function CustomSelect({
  value,
  onChange,
  options = [],
  placeholder = 'Select an option',
  variant = 'field',
  ariaLabel,
  className = '',
  menuAlign = 'left',
  disabled = false,
}) {
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(-1);
  const containerRef = useRef(null);

  const normalized = options.map((opt) =>
    typeof opt === 'string'
      ? { value: opt, label: opt }
      : { value: opt.value, label: opt.label, sublabel: opt.sublabel }
  );

  const selected = normalized.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return undefined;
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleEscape = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const handleToggle = () => {
    if (disabled) return;
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        const idx = normalized.findIndex((o) => o.value === value);
        setHighlighted(idx >= 0 ? idx : 0);
      }
      return next;
    });
  };

  const handleSelect = (optValue) => {
    onChange(optValue);
    setOpen(false);
  };

  const handleKeyDown = (e) => {
    if (disabled) return;
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      handleToggle();
      return;
    }
    if (!open) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlighted((i) => (i + 1) % Math.max(1, normalized.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlighted((i) => (i - 1 + normalized.length) % Math.max(1, normalized.length));
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (normalized[highlighted]) {
        handleSelect(normalized[highlighted].value);
      }
    }
  };

  const triggerStyles = {
    field:
      'h-11 w-full rounded-xl border border-[#D6E1F0] bg-white px-3.5 text-sm text-[#16191D] shadow-[0_1px_2px_rgba(18,95,214,0.03)] hover:border-[#9EBDF0] focus-visible:border-[#125FD6] focus-visible:ring-3 focus-visible:ring-[#125FD6]/15',
    filter:
      'h-10 min-w-[144px] rounded-full border border-[#D6E1F0] bg-white px-4 text-xs font-medium text-[#16191D] shadow-[0_2px_8px_rgba(18,95,214,0.04)] hover:border-[#125FD6]/60 focus-visible:border-[#125FD6] focus-visible:ring-3 focus-visible:ring-[#125FD6]/15',
    inline:
      'w-full py-0.5 text-xs text-[#5E697A] hover:text-[#16191D] focus-visible:outline-none',
    compact:
      'h-9 min-w-[120px] rounded-lg border border-[#D6E1F0] bg-white px-2.5 text-xs text-[#16191D] hover:border-[#9EBDF0] focus-visible:border-[#125FD6]',
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={handleToggle}
        onKeyDown={handleKeyDown}
        className={`flex items-center justify-between gap-2 text-left transition-all duration-150 focus:outline-none disabled:cursor-not-allowed disabled:opacity-55 ${
          triggerStyles[variant] || triggerStyles.field
        } ${open && variant !== 'inline' ? 'border-[#125FD6] ring-3 ring-[#125FD6]/15' : ''}`}
      >
        <span
          className={`truncate ${
            selected ? 'text-[#16191D]' : 'text-[#8792A2]'
          } ${variant === 'inline' ? 'text-xs font-normal text-[#5E697A]' : ''}`}
        >
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[#687282] transition-transform duration-200 ${
            open ? 'rotate-180 text-[#125FD6]' : ''
          }`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.ul
            role="listbox"
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className={`absolute z-50 mt-2 max-h-60 min-w-[200px] w-full overflow-y-auto rounded-2xl border border-[#DCE6F5] bg-white p-1.5 shadow-[0_18px_44px_rgba(18,52,110,0.14)] focus:outline-none ${
              menuAlign === 'right' ? 'right-0' : 'left-0'
            }`}
          >
            {normalized.length === 0 ? (
              <li className="px-3 py-2.5 text-xs text-[#7D8796]">
                No options available
              </li>
            ) : (
              normalized.map((opt, idx) => {
                const isSelected = opt.value === value;
                const isActive = idx === highlighted;
                return (
                  <li key={opt.value} role="option" aria-selected={isSelected}>
                    <button
                      type="button"
                      onMouseEnter={() => setHighlighted(idx)}
                      onClick={() => handleSelect(opt.value)}
                      className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left text-xs transition-colors ${
                        isSelected
                          ? 'bg-[#EAF2FF] font-semibold text-[#125FD6]'
                          : isActive
                          ? 'bg-[#F4F8FF] text-[#16191D]'
                          : 'text-[#3B4452] hover:bg-[#F4F8FF]'
                      }`}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{opt.label}</span>
                        {opt.sublabel && (
                          <span className="block truncate text-[10px] font-normal text-[#6C7686]">
                            {opt.sublabel}
                          </span>
                        )}
                      </span>
                      {isSelected && (
                        <Check className="h-3.5 w-3.5 shrink-0 text-[#125FD6]" />
                      )}
                    </button>
                  </li>
                );
              })
            )}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}

export default CustomSelect;
