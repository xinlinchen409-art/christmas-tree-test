import React, { useMemo, useRef, useLayoutEffect, useEffect, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { ExperienceState, ElementType } from '../types';

interface InteractiveTreeProps {
  currentState: ExperienceState;
}

const COUNT = 1000; // Increased for density
const RADIUS = 18; // Scatter radius
const TREE_HEIGHT = 12;
const TREE_BASE_RADIUS = 4.5;

// Reusable variables
const tempObject = new THREE.Object3D();
const vec3_1 = new THREE.Vector3();
const vec3_2 = new THREE.Vector3();
const lerpVec = new THREE.Vector3();

// Element Configuration
const CATEGORIES: { type: ElementType; ratio: number; scale: number }[] = [
  { type: 'HAT', ratio: 0.10, scale: 0.35 },
  { type: 'CANDY', ratio: 0.15, scale: 0.45 },
  { type: 'BELL', ratio: 0.15, scale: 0.35 },
  { type: 'SNOWFLAKE', ratio: 0.15, scale: 0.30 },
  { type: 'GLOVE', ratio: 0.15, scale: 0.35 },
  { type: 'BALL', ratio: 0.30, scale: 0.25 },
];

// Helper to merge geometries simply since we can't import BufferGeometryUtils easily
const simpleMerge = (geometries: THREE.BufferGeometry[]): THREE.BufferGeometry => {
  const mergedGeometry = new THREE.BufferGeometry();
  
  let vertexCount = 0;
  let indexCount = 0;

  geometries.forEach(geo => {
    vertexCount += geo.attributes.position.count;
    if (geo.index) indexCount += geo.index.count;
  });

  const positionArray = new Float32Array(vertexCount * 3);
  const normalArray = new Float32Array(vertexCount * 3);
  const uvArray = new Float32Array(vertexCount * 2);
  const indexArray = new Uint32Array(indexCount);

  let vertexOffset = 0;
  let indexOffset = 0;

  geometries.forEach(geo => {
    const pos = geo.attributes.position;
    const norm = geo.attributes.normal;
    const uv = geo.attributes.uv;
    const idx = geo.index;

    if (pos) positionArray.set(pos.array, vertexOffset * 3);
    if (norm) normalArray.set(norm.array, vertexOffset * 3);
    if (uv) uvArray.set(uv.array, vertexOffset * 2);

    if (idx) {
      for (let i = 0; i < idx.count; i++) {
        indexArray[indexOffset + i] = idx.getX(i) + vertexOffset;
      }
      indexOffset += idx.count;
    }

    vertexOffset += pos.count;
  });

  mergedGeometry.setAttribute('position', new THREE.BufferAttribute(positionArray, 3));
  mergedGeometry.setAttribute('normal', new THREE.BufferAttribute(normalArray, 3));
  mergedGeometry.setAttribute('uv', new THREE.BufferAttribute(uvArray, 2));
  mergedGeometry.setIndex(new THREE.BufferAttribute(indexArray, 1));

  return mergedGeometry;
};

export const InteractiveTree: React.FC<InteractiveTreeProps> = ({ currentState }) => {
  const { gl, clock } = useThree();
  
  // References
  const meshRefs = useRef<{ [key: string]: THREE.InstancedMesh }>({});
  const starRef = useRef<THREE.Group>(null);
  const groupRef = useRef<THREE.Group>(null);
  
  // State for Animation and Interaction
  const progressRef = useRef(currentState === ExperienceState.TREE ? 1 : 0);
  const explosionRef = useRef({ endTime: 0 }); // Track manual explosion state
  
  const interactionRef = useRef({
    isDragging: false,
    lastX: 0,
    lastY: 0,
    startX: 0,
    startY: 0,
    rotationY: 0,
    scale: 1,
    targetScale: 1,
    targetRotationY: 0
  });

  // Audio References
  const audioRef = useRef<{
    context: AudioContext | null;
    analyser: AnalyserNode | null;
    dataArray: Uint8Array | null;
    isActive: boolean;
    smoothedVolume: number;
  }>({ context: null, analyser: null, dataArray: null, isActive: false, smoothedVolume: 0 });

  // --- Audio Initialization ---
  useEffect(() => {
    const startAudio = async () => {
      try {
        if (audioRef.current.isActive) return;
        
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const context = new (window.AudioContext || (window as any).webkitAudioContext)();
        const source = context.createMediaStreamSource(stream);
        const analyser = context.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.8;
        source.connect(analyser);
        
        audioRef.current = {
          context,
          analyser,
          dataArray: new Uint8Array(analyser.frequencyBinCount),
          isActive: true,
          smoothedVolume: 0
        };
      } catch (err) {
        console.warn("Audio init failed", err);
      }
    };
    
    const stopAudio = () => {
       if (audioRef.current.context) {
           audioRef.current.context.close();
           audioRef.current.isActive = false;
       }
    };

    window.addEventListener('start-audio', startAudio);
    window.addEventListener('stop-audio', stopAudio);
    
    return () => {
      window.removeEventListener('start-audio', startAudio);
      window.removeEventListener('stop-audio', stopAudio);
      stopAudio();
    };
  }, []);

  // --- Mouse & Touch Interaction ---
  useEffect(() => {
    const canvas = gl.domElement;
    
    const onDown = (e: PointerEvent) => {
      interactionRef.current.isDragging = true;
      interactionRef.current.lastX = e.clientX;
      interactionRef.current.lastY = e.clientY;
      interactionRef.current.startX = e.clientX;
      interactionRef.current.startY = e.clientY;
      canvas.setPointerCapture(e.pointerId);
    };

    const onMove = (e: PointerEvent) => {
      if (!interactionRef.current.isDragging) return;
      const deltaX = e.clientX - interactionRef.current.lastX;
      const deltaY = e.clientY - interactionRef.current.lastY;
      
      // Horizontal drag -> Rotation
      interactionRef.current.targetRotationY += deltaX * 0.005;
      
      // Vertical drag -> Scaling
      interactionRef.current.targetScale -= deltaY * 0.005;
      interactionRef.current.targetScale = Math.max(0.5, Math.min(2.5, interactionRef.current.targetScale));

      interactionRef.current.lastX = e.clientX;
      interactionRef.current.lastY = e.clientY;
    };

    const onUp = (e: PointerEvent) => {
      interactionRef.current.isDragging = false;
      canvas.releasePointerCapture(e.pointerId);

      // Check for Tap vs Drag (Threshold 10px)
      const dx = e.clientX - interactionRef.current.startX;
      const dy = e.clientY - interactionRef.current.startY;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist < 10) {
        // Trigger Explosion/Scatter
        explosionRef.current.endTime = clock.elapsedTime + 2.0; // Scatter for 2 seconds
      }
    };

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointerleave', onUp);

    return () => {
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointerleave', onUp);
    };
  }, [gl, clock]);


  // --- Textures ---
  const candyTexture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 64, 64);
      ctx.fillStyle = '#d60000';
      const stripeWidth = 12;
      for (let i = -64; i < 128; i += 24) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + stripeWidth, 0);
        ctx.lineTo(i + stripeWidth - 32, 64);
        ctx.lineTo(i - 32, 64);
        ctx.fill();
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 4); 
    tex.anisotropy = 4;
    return tex;
  }, []);

  // --- Geometries ---
  const geometries = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.6, 0),
      new THREE.Vector3(0, 0.3, 0),
      new THREE.Vector3(0.1, 0.55, 0),
      new THREE.Vector3(0.4, 0.45, 0),
      new THREE.Vector3(0.45, 0.3, 0),
    ]);
    const candyGeo = new THREE.TubeGeometry(curve, 20, 0.08, 8, false);

    const bellPoints = [];
    for (let i = 0; i < 12; i++) {
      const x = Math.sin(i * 0.25) * 0.35 + 0.1;
      const y = (i / 11) * 0.9 - 0.45;
      bellPoints.push(new THREE.Vector2(x, y));
    }
    const bellGeo = new THREE.LatheGeometry(bellPoints, 24);

    const hatGeo = new THREE.ConeGeometry(0.5, 1.3, 24);
    const hatPomGeo = new THREE.SphereGeometry(0.18, 16, 16);

    const bar1 = new THREE.BoxGeometry(0.08, 1.2, 0.05);
    const bar2 = new THREE.BoxGeometry(0.08, 1.2, 0.05);
    bar2.rotateZ(Math.PI / 3);
    const bar3 = new THREE.BoxGeometry(0.08, 1.2, 0.05);
    bar3.rotateZ(2 * Math.PI / 3);
    const snowGeo = simpleMerge([bar1, bar2, bar3]);

    const handGeo = new THREE.CapsuleGeometry(0.25, 0.6, 4, 12);
    const thumbGeo = new THREE.CapsuleGeometry(0.15, 0.35, 4, 12);
    thumbGeo.translate(0.25, -0.1, 0);
    thumbGeo.rotateZ(-Math.PI / 4);
    const gloveGeo = simpleMerge([handGeo, thumbGeo]);
    const gloveCuffGeo = new THREE.TorusGeometry(0.26, 0.1, 8, 20);
    gloveCuffGeo.rotateX(Math.PI / 2);
    gloveCuffGeo.translate(0, -0.4, 0);

    const ballGeo = new THREE.SphereGeometry(0.5, 32, 32);

    return { candyGeo, bellGeo, hatGeo, hatPomGeo, snowGeo, gloveGeo, gloveCuffGeo, ballGeo };
  }, []);

  // --- Data Generation ---
  const instancesData = useMemo(() => {
    const data: { type: ElementType; items: any[] }[] = [];
    
    const getRandomPos = (r: number): [number, number, number] => {
      const u = Math.random();
      const v = Math.random();
      const theta = 2 * Math.PI * u;
      const phi = Math.acos(2 * v - 1);
      const radius = Math.cbrt(Math.random()) * r; 
      return [
        radius * Math.sin(phi) * Math.cos(theta),
        radius * Math.sin(phi) * Math.sin(theta),
        radius * Math.cos(phi)
      ];
    };

    const getTreePos = (i: number, total: number): [number, number, number] => {
      const y = (i / total) * TREE_HEIGHT; 
      const radiusAtY = ((TREE_HEIGHT - y) / TREE_HEIGHT) * TREE_BASE_RADIUS;
      const angle = i * 0.5 + y * 2.5; 
      const x = Math.cos(angle) * radiusAtY;
      const z = Math.sin(angle) * radiusAtY;
      return [x, y - TREE_HEIGHT / 2, z];
    };

    const ballColors = [
      new THREE.Color("#ffd700"), // Yellow
      new THREE.Color("#d60000"), // Red
      new THREE.Color("#004225"), // Green
      new THREE.Color("#ffffff"), // White
    ];

    let currentIndex = 0;

    CATEGORIES.forEach((cat) => {
      const count = Math.floor(COUNT * cat.ratio);
      const categoryItems = [];
      
      for (let i = 0; i < count; i++) {
        const scatter = getRandomPos(RADIUS);
        const treeIndex = (currentIndex + i * (COUNT/count)) % COUNT; 
        const tree = getTreePos(treeIndex, COUNT);

        tree[0] += (Math.random() - 0.5) * 0.5;
        tree[1] += (Math.random() - 0.5) * 0.5;
        tree[2] += (Math.random() - 0.5) * 0.5;

        const itemData: any = {
          id: currentIndex + i,
          scatterPos: scatter,
          treePos: tree,
          rotation: [Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI],
          scale: cat.scale * (0.8 + Math.random() * 0.4),
          rotationSpeed: (Math.random() - 0.5) * 1.5,
          phase: Math.random() * Math.PI * 2,
        };

        if (cat.type === 'BALL') {
          itemData.color = ballColors[Math.floor(Math.random() * ballColors.length)];
        }

        categoryItems.push(itemData);
      }
      
      data.push({ type: cat.type, items: categoryItems });
      currentIndex += count;
    });

    return data;
  }, []);

  // --- Layout Effects for Colors ---
  useLayoutEffect(() => {
    const ballMesh = meshRefs.current['BALL'];
    if (ballMesh) {
      const ballData = instancesData.find(d => d.type === 'BALL');
      if (ballData) {
        ballData.items.forEach((item, i) => {
          ballMesh.setColorAt(i, item.color);
        });
        ballMesh.instanceColor!.needsUpdate = true;
      }
    }
  }, [instancesData]);

  // --- Animation Loop ---
  useFrame((state, delta) => {
    // 1. Determine Target State (Touch Override > Audio > Default UI State)
    let target = currentState === ExperienceState.TREE ? 1 : 0;
    let transitionSpeed = 0.5; // Default slow return
    let currentVol = 0;

    // A. Touch Interaction (Tap to Scatter)
    const isTouchScatter = state.clock.elapsedTime < explosionRef.current.endTime;

    // B. Audio Processing
    if (audioRef.current.isActive && audioRef.current.analyser && audioRef.current.dataArray) {
      audioRef.current.analyser.getByteFrequencyData(audioRef.current.dataArray);
      
      let sum = 0;
      const binCount = audioRef.current.analyser.frequencyBinCount;
      for (let i = 0; i < binCount / 2; i++) {
        sum += audioRef.current.dataArray[i];
      }
      const rawAvg = sum / (binCount / 2);
      const normalizedVolume = Math.min(rawAvg / 100, 1.2); 
      
      audioRef.current.smoothedVolume += (normalizedVolume - audioRef.current.smoothedVolume) * 0.15;
      currentVol = audioRef.current.smoothedVolume;
    }

    // C. Combine Logic
    if (isTouchScatter) {
      target = 0; // Force Scatter
      transitionSpeed = 4.0; // Fast explosion
      // Add spin during touch scatter
      interactionRef.current.targetRotationY += delta * 1.5; 
    } else if (currentVol > 0.15) {
      target = 0; // Audio break
      transitionSpeed = 2.0 + currentVol * 6; // Fast music reaction
      interactionRef.current.rotationY += delta * currentVol * 0.5; // Audio spin
    } else {
       // Return to default state (usually TREE)
       // Keep transitionSpeed slow (0.5) for "slowly coming back" effect
       if (target === 1) transitionSpeed = 0.4;
    }

    // 2. Interpolate Progress
    const diff = target - progressRef.current;
    if (Math.abs(diff) > 0.001) {
        progressRef.current += diff * delta * transitionSpeed;
        if (Math.abs(diff) < 0.005) progressRef.current = target;
    }
    progressRef.current = Math.max(0, Math.min(1, progressRef.current));
    
    const t = progressRef.current;
    const easedT = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

    // 3. Apply Controls (Mouse & Audio)
    interactionRef.current.rotationY = THREE.MathUtils.lerp(interactionRef.current.rotationY, interactionRef.current.targetRotationY, delta * 5);
    interactionRef.current.scale = THREE.MathUtils.lerp(interactionRef.current.scale, interactionRef.current.targetScale, delta * 5);

    if (groupRef.current) {
        groupRef.current.rotation.y = interactionRef.current.rotationY;
        groupRef.current.scale.setScalar(interactionRef.current.scale);
    }

    // 4. Star Animation
    if (starRef.current) {
      starRef.current.position.y = THREE.MathUtils.lerp(15, TREE_HEIGHT / 2 + 0.5, easedT);
      starRef.current.scale.setScalar(THREE.MathUtils.lerp(0.01, 1, easedT));
      starRef.current.rotation.y += delta * (0.8 + currentVol * 2);
    }

    // 5. Elements Animation
    instancesData.forEach((categoryData) => {
      const mesh = meshRefs.current[categoryData.type];
      const meshSecondary = meshRefs.current[categoryData.type + '_SECONDARY'];
      
      if (!mesh) return;

      categoryData.items.forEach((item: any, i: number) => {
        vec3_1.set(...item.scatterPos);
        vec3_2.set(...item.treePos);
        
        // Add vibration based on volume when scattered
        if (currentVol > 0.05 && t < 0.5) {
            vec3_1.x += (Math.random() - 0.5) * currentVol * 0.5;
            vec3_1.y += (Math.random() - 0.5) * currentVol * 0.5;
            vec3_1.z += (Math.random() - 0.5) * currentVol * 0.5;
        }

        if (t > 0 && t < 1) {
            lerpVec.lerpVectors(vec3_1, vec3_2, easedT);
            const expansion = Math.sin(easedT * Math.PI) * 8;
            lerpVec.x += Math.cos(easedT * Math.PI * 4 + item.phase) * expansion * 0.15;
            lerpVec.z += Math.sin(easedT * Math.PI * 4 + item.phase) * expansion * 0.15;
            lerpVec.y += Math.sin(easedT * Math.PI * 2) * 2; 
        } else {
            lerpVec.lerpVectors(vec3_1, vec3_2, easedT);
        }

        // Idle motion
        if (target === 1 && t > 0.95) {
            lerpVec.y += Math.sin(state.clock.elapsedTime * 1 + item.phase) * 0.05;
        }
        if (target === 0 && t < 0.05) {
            lerpVec.y += Math.sin(state.clock.elapsedTime * 0.5 + item.phase) * 0.2;
            lerpVec.x += Math.cos(state.clock.elapsedTime * 0.3 + item.phase) * 0.1;
            lerpVec.z += Math.sin(state.clock.elapsedTime * 0.4 + item.phase) * 0.1;
        }

        tempObject.position.copy(lerpVec);
        
        // Rotation with music influence
        const speedMult = 1 + currentVol * 5;
        const rotX = item.rotation[0] + state.clock.elapsedTime * item.rotationSpeed * speedMult;
        const rotY = item.rotation[1] + state.clock.elapsedTime * item.rotationSpeed * speedMult;
        const rotZ = item.rotation[2] + state.clock.elapsedTime * item.rotationSpeed * 0.5 * speedMult;

        // Custom Orientation logic
        if (easedT > 0.7) {
            const currentQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX, rotY, rotZ));
            let targetQ = new THREE.Quaternion();

            if (categoryData.type === 'HAT') {
                targetQ.setFromEuler(new THREE.Euler(0, rotY, 0));
            } else if (categoryData.type === 'CANDY' || categoryData.type === 'BELL' || categoryData.type === 'BALL') {
                const angleToCenter = Math.atan2(lerpVec.x, lerpVec.z);
                targetQ.setFromEuler(new THREE.Euler(0, angleToCenter, 0));
            } else if (categoryData.type === 'GLOVE') {
                const angleToCenter = Math.atan2(lerpVec.x, lerpVec.z);
                targetQ.setFromEuler(new THREE.Euler(0, angleToCenter, Math.PI / 6)); 
            } else {
                 targetQ = currentQ;
            }
            
            if (categoryData.type !== 'SNOWFLAKE') {
                currentQ.slerp(targetQ, (easedT - 0.7) * 3.3);
            }
            tempObject.setRotationFromQuaternion(currentQ);
        } else {
            tempObject.rotation.set(rotX, rotY, rotZ);
        }

        tempObject.scale.setScalar(item.scale * (easedT * 0.5 + 0.5)); 
        if (t < 0.05) tempObject.scale.setScalar(item.scale); 

        tempObject.updateMatrix();
        
        mesh.setMatrixAt(i, tempObject.matrix);

        if (meshSecondary) {
            const matrix = tempObject.matrix.clone();
            if (categoryData.type === 'HAT') {
                const offset = new THREE.Matrix4().makeTranslation(0, 0.65, 0);
                matrix.multiply(offset);
            }
            meshSecondary.setMatrixAt(i, matrix);
        }
      });
      
      mesh.instanceMatrix.needsUpdate = true;
      if (meshSecondary) meshSecondary.instanceMatrix.needsUpdate = true;
    });
  });

  // --- Materials ---
  const goldMaterial = new THREE.MeshStandardMaterial({
    color: "#ffd700", roughness: 0.15, metalness: 1.0, envMapIntensity: 1.2,
  });
  const emeraldMaterial = new THREE.MeshPhysicalMaterial({
    color: "#004225", roughness: 0.2, metalness: 0.1, clearcoat: 0.8, clearcoatRoughness: 0.1, reflectivity: 0.8,
  });
  const redVelvetMaterial = new THREE.MeshStandardMaterial({
    color: "#a6001a", roughness: 0.8, metalness: 0.1, emissive: "#330005", emissiveIntensity: 0.2,
  });
  const candyMaterial = new THREE.MeshStandardMaterial({
    map: candyTexture, color: "#ffffff", roughness: 0.3, metalness: 0.1,
  });
  const snowMaterial = new THREE.MeshStandardMaterial({
    color: "#ffffff", roughness: 0.2, metalness: 0.3, emissive: "#e6e6e6", emissiveIntensity: 0.6,
  });
  const fluffyMaterial = new THREE.MeshStandardMaterial({
    color: "#f0f0f0", roughness: 1.0, metalness: 0.0,
  });
  const ballMaterial = new THREE.MeshPhysicalMaterial({
    color: "#ffffff", roughness: 0.15, metalness: 0.6, clearcoat: 1.0, clearcoatRoughness: 0.1, envMapIntensity: 1.5,
  });

  return (
    <group ref={groupRef}>
      <instancedMesh ref={(el) => { meshRefs.current['HAT'] = el!; }} args={[geometries.hatGeo, emeraldMaterial, Math.floor(COUNT * 0.10)]} castShadow receiveShadow />
      <instancedMesh ref={(el) => { meshRefs.current['HAT_SECONDARY'] = el!; }} args={[geometries.hatPomGeo, fluffyMaterial, Math.floor(COUNT * 0.10)]} />
      <instancedMesh ref={(el) => { meshRefs.current['CANDY'] = el!; }} args={[geometries.candyGeo, candyMaterial, Math.floor(COUNT * 0.15)]} castShadow receiveShadow />
      <instancedMesh ref={(el) => { meshRefs.current['BELL'] = el!; }} args={[geometries.bellGeo, goldMaterial, Math.floor(COUNT * 0.15)]} castShadow receiveShadow />
      <instancedMesh ref={(el) => { meshRefs.current['SNOWFLAKE'] = el!; }} args={[geometries.snowGeo, snowMaterial, Math.floor(COUNT * 0.15)]} />
      <instancedMesh ref={(el) => { meshRefs.current['GLOVE'] = el!; }} args={[geometries.gloveGeo, redVelvetMaterial, Math.floor(COUNT * 0.15)]} castShadow receiveShadow />
      <instancedMesh ref={(el) => { meshRefs.current['GLOVE_SECONDARY'] = el!; }} args={[geometries.gloveCuffGeo, fluffyMaterial, Math.floor(COUNT * 0.15)]} />
      <instancedMesh ref={(el) => { meshRefs.current['BALL'] = el!; }} args={[geometries.ballGeo, ballMaterial, Math.floor(COUNT * 0.30)]} castShadow receiveShadow />

      <group ref={starRef}>
        <mesh castShadow>
          <extrudeGeometry args={[
            (() => {
                const shape = new THREE.Shape();
                const points = 5;
                const outerRadius = 0.8;
                const innerRadius = 0.4;
                for (let i = 0; i < points * 2; i++) {
                  const r = i % 2 === 0 ? outerRadius : innerRadius;
                  const a = (i / (points * 2)) * Math.PI * 2;
                  const x = Math.cos(a) * r;
                  const y = Math.sin(a) * r;
                  if (i === 0) shape.moveTo(x, y);
                  else shape.lineTo(x, y);
                }
                shape.closePath();
                return shape;
            })(),
            { depth: 0.2, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2 }
          ]} />
          <meshStandardMaterial color="#fffacd" emissive="#ffd700" emissiveIntensity={0.8} metalness={0.8} roughness={0.1} />
        </mesh>
      </group>
    </group>
  );
};