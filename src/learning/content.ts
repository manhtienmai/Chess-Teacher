import { HAS_CITY, type RegionId } from '../world/regions';
import { fuji } from './regions/fuji';
import { skytree } from './regions/skytree';
import { temple } from './regions/temple';
import { tower } from './regions/tower';
import { tokyo } from './regions/tokyo';
import { town } from './regions/town';
import type { NpcSpec, RegionContent, Word } from './types';

export const CONTENT: Record<RegionId, RegionContent> = { town, fuji, temple, tower, skytree, tokyo };
export const WORDS: Word[] = Object.entries(CONTENT).flatMap(([id, c]) => (id === 'tokyo' && !HAS_CITY ? [] : c.words));
export const wordById = new Map(WORDS.map((w) => [w.id, w]));
export const npcById = new Map<string, NpcSpec>(Object.values(CONTENT).flatMap((c) => c.npcs).map((n) => [n.id, n]));
