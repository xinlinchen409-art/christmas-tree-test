import React, { useState } from 'react';
import { ExperienceState } from '../types';

interface UIProps {
  currentState: ExperienceState;
  onToggle: () => void;
}

export const UI: React.FC<UIProps> = ({ currentState, onToggle }) => {
  const [audioEnabled, setAudioEnabled] = useState(false);

  const handleMicToggle = async () => {
    if (!audioEnabled) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        window.dispatchEvent(new CustomEvent('start-audio'));
        setAudioEnabled(true);
      } catch (e) {
        console.error("Microphone access denied", e);
        alert("Please enable microphone access to control the tree with sound.");
      }
    } else {
        setAudioEnabled(false);
        window.dispatchEvent(new CustomEvent('stop-audio'));
    }
  };

  return (
    <div className="absolute top-0 left-0 w-full h-full pointer-events-none flex flex-col justify-between p-8 z-10">
      
      {/* Header */}
      <header className="flex flex-col items-center justify-center opacity-0 animate-[fadeIn_2s_ease-out_forwards]">
        <h1 className="font-serif text-3xl md:text-5xl text-[#d4af37] tracking-widest uppercase drop-shadow-[0_0_10px_rgba(212,175,55,0.5)]">
          Arix Signature
        </h1>
        <p className="font-sans text-emerald-100/60 text-xs md:text-sm tracking-[0.3em] mt-2 uppercase">
          Holiday Collection 2024
        </p>
      </header>

      {/* Main Control */}
      <div className="flex flex-col items-center justify-end pb-12 pointer-events-auto gap-4">
        
        {/* Audio Control */}
        <button
          onClick={handleMicToggle}
          className={`
            px-6 py-2 rounded-full border 
            transition-all duration-300 flex items-center gap-2
            ${audioEnabled 
              ? 'bg-[#d4af37]/20 border-[#d4af37] text-[#d4af37]' 
              : 'bg-black/40 border-white/20 text-white/60 hover:border-white/60 hover:text-white'}
          `}
        >
          <span className={`w-2 h-2 rounded-full ${audioEnabled ? 'bg-red-500 animate-pulse' : 'bg-current'}`} />
          <span className="font-serif text-sm tracking-wider">
            {audioEnabled ? 'MIC ACTIVE' : 'ENABLE MUSIC CONTROL'}
          </span>
        </button>

        <p className="text-[#d4af37]/40 font-serif italic text-sm text-center max-w-md space-y-1">
          <span className="block">Drag: ↔ Rotate • ↕ Scale</span>
          <span className="block">Play music to break the tree and control speed</span>
        </p>
      </div>

      {/* Corners */}
      <div className="absolute top-8 left-8 w-16 h-16 border-t border-l border-[#d4af37]/20" />
      <div className="absolute top-8 right-8 w-16 h-16 border-t border-r border-[#d4af37]/20" />
      <div className="absolute bottom-8 left-8 w-16 h-16 border-b border-l border-[#d4af37]/20" />
      <div className="absolute bottom-8 right-8 w-16 h-16 border-b border-r border-[#d4af37]/20" />

      {/* Custom Styles for Keyframes since we don't use CSS files */}
      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(-20px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
};