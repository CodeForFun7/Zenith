import React from 'react';

interface SliderProps {
  label?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (value: number) => void;
  className?: string;
}

export const Slider: React.FC<SliderProps> = ({
  label,
  value,
  min,
  max,
  step = 0.1,
  unit = '',
  onChange,
  className = '',
}) => {
  return (
    <div className={`flex flex-col gap-1 text-xs select-none ${className}`}>
      {label && (
        <div className="flex justify-between items-center text-zinc-400 text-[11px]">
          <span>{label}</span>
          <span className="text-zinc-200 tabular-nums">
            {typeof value === 'number' && !isNaN(value) ? value.toFixed(step < 1 ? 1 : 0) : value}
            {unit ? ` ${unit}` : ''}
          </span>
        </div>
      )}
      <div className="relative flex items-center h-4">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          className="w-full h-1 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-zinc-300 hover:accent-white focus:outline-none"
        />
      </div>
    </div>
  );
};
