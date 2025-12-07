import React, { useState, Suspense } from 'react';
import { Scene } from './components/Scene';
import { UI } from './components/UI';
import { ExperienceState } from './types';

const App: React.FC = () => {
  const [experienceState, setExperienceState] = useState<ExperienceState>(ExperienceState.TREE);

  const toggleState = () => {
    setExperienceState((prev) => 
      prev === ExperienceState.TREE ? ExperienceState.SCATTERED : ExperienceState.TREE
    );
  };

  return (
    <div className="relative w-full h-screen bg-[#020502]">
      <Suspense fallback={<div className="flex items-center justify-center w-full h-full text-gold-500 font-serif">Loading Experience...</div>}>
        <Scene currentState={experienceState} />
      </Suspense>
      <UI currentState={experienceState} onToggle={toggleState} />
    </div>
  );
};

export default App;