import React from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Environment, PerspectiveCamera } from '@react-three/drei';
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';
import { ExperienceState } from '../types';
import { InteractiveTree } from './InteractiveTree';
import { FloatingDust } from './FloatingDust';

interface SceneProps {
  currentState: ExperienceState;
}

export const Scene: React.FC<SceneProps> = ({ currentState }) => {
  return (
    <Canvas
      dpr={[1, 2]}
      gl={{ antialias: false, toneMappingExposure: 1.5 }}
      shadows
    >
      <PerspectiveCamera makeDefault position={[0, 2, 12]} fov={45} />
      
      {/* Cinematic Lighting */}
      <ambientLight intensity={0.2} color="#001a00" />
      <spotLight 
        position={[10, 20, 10]} 
        angle={0.3} 
        penumbra={1} 
        intensity={2} 
        castShadow 
        color="#fff5d1" 
      />
      <pointLight position={[-10, 5, -10]} intensity={1} color="#00ff44" distance={20} />
      <pointLight position={[0, -5, 5]} intensity={0.5} color="#d4af37" distance={15} />

      {/* Environment for reflections */}
      <Environment preset="city" />

      {/* Main Content */}
      <group position={[0, -2, 0]}>
        <InteractiveTree currentState={currentState} />
      </group>

      {/* Atmospheric Particles */}
      <FloatingDust />

      {/* Controls - Rotation disabled to allow custom interaction */}
      <OrbitControls 
        enablePan={false} 
        enableRotate={false} 
        enableZoom={true}
        minPolarAngle={Math.PI / 3}
        maxPolarAngle={Math.PI / 1.8}
        minDistance={5}
        maxDistance={25}
      />

      {/* Post Processing for Glow/Bloom */}
      <EffectComposer disableNormalPass>
        <Bloom 
          luminanceThreshold={0.8} 
          mipmapBlur 
          intensity={1.5} 
          radius={0.4}
        />
        <Vignette eskil={false} offset={0.1} darkness={1.1} />
      </EffectComposer>
      
      {/* Background Color */}
      <color attach="background" args={['#010301']} />
    </Canvas>
  );
};