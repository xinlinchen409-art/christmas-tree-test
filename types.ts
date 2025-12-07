
export enum ExperienceState {
  SCATTERED = 'SCATTERED',
  TREE = 'TREE'
}

export type ElementType = 'HAT' | 'CANDY' | 'BELL' | 'SNOWFLAKE' | 'GLOVE' | 'BALL';

export interface ElementData {
  id: number;
  scatterPos: [number, number, number];
  treePos: [number, number, number];
  rotation: [number, number, number];
  scale: number;
  rotationSpeed: number;
  type: ElementType;
}
