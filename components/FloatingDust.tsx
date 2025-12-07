import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

export const FloatingDust: React.FC = () => {
  const count = 300;
  const mesh = useRef<THREE.InstancedMesh>(null);
  const temp = new THREE.Object3D();
  
  const particles = useRef(new Array(count).fill(0).map(() => ({
    x: (Math.random() - 0.5) * 30,
    y: (Math.random() - 0.5) * 30,
    z: (Math.random() - 0.5) * 30,
    speed: Math.random() * 0.01 + 0.002,
    offset: Math.random() * Math.PI * 2
  })));

  useFrame((state) => {
    if (!mesh.current) return;
    const t = state.clock.elapsedTime;
    
    particles.current.forEach((p, i) => {
      // Gentle floating motion
      const y = p.y + Math.sin(t * p.speed + p.offset) * 2;
      const x = p.x + Math.cos(t * p.speed * 0.5) * 1;
      
      temp.position.set(x, y, p.z);
      temp.rotation.set(t * 0.1, t * 0.1, 0);
      
      // Calculate opacity based on distance from center (fade out edges)
      const dist = Math.sqrt(x*x + y*y + p.z*p.z);
      const scale = Math.max(0, 1 - dist / 20) * 0.05;
      
      temp.scale.setScalar(scale);
      temp.updateMatrix();
      mesh.current!.setMatrixAt(i, temp.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, count]}>
      <dodecahedronGeometry args={[1, 0]} />
      <meshBasicMaterial color="#d4af37" transparent opacity={0.6} blending={THREE.AdditiveBlending} />
    </instancedMesh>
  );
};