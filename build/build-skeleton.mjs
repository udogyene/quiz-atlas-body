// Builds public/skeleton.json from BodyParts3D (committed; build/build-site.mjs copies it into dist/).
// Reading, simplifying and packing are in mesh-pack.mjs, which also describes the file format.
// Here: which meshes are bones, teeth or cartilage, and which part of the body each belongs to.
//   kind: "bone" (quiz item), "tooth" or "cartilage" (shown for context, not quizzed)
//   group: skull, teeth, spine, thorax, pelvis, shoulder, arm, hand, leg, foot
//
// ERROR=0.2 (mm, the default) sets the simplification error; SHOW=1 prints a per-part table.

import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { OUT, partNames, loadPart, pack, report } from './mesh-pack.mjs';

const ERROR = Number(process.env.ERROR || 0.2);
mkdirSync(OUT, { recursive: true });

const names = partNames();

// Bone names, by pattern. Muscles and ligaments that share words with bones are excluded below.
const BONE = /\b(bone|vertebra|rib|sacrum|femur|tibia|fibula|humerus|radius|ulna|scapula|clavicle|patella|phalanx|calcaneus|talus|hamate|capitate|lunate|scaphoid|triquetral|pisiform|trapezium|trapezoid|mandible|maxilla|manubrium|xiphoid process|body of sternum|vomer|ethmoid|concha|atlas|axis)$/;
const NOT_BONE = /muscle|head of|part of|trapezius|fibularis|tibialis|disk|hyoid$|lobe|occipitalis/;
const kindOf = (n) => {
  if (n === 'hyoid bone' || /^(distal|middle|proximal) phalanx of|^(navicular|sesamoid) bone of/.test(n)) return 'bone';
  if (/tooth$/.test(n)) return 'tooth';
  if (/costal cartilage$/.test(n) || /^intervertebral disk/.test(n)) return 'cartilage';
  if (BONE.test(n) && !NOT_BONE.test(n)) return 'bone';
  return null;
};

const groupOf = (n) => {
  if (/tooth/.test(n)) return 'teeth';
  if (/vertebra|atlas|axis|sacrum|intervertebral/.test(n)) return 'spine';
  if (/rib|costal|sternum|manubrium|xiphoid/.test(n)) return 'thorax';
  if (/hip bone/.test(n)) return 'pelvis';
  if (/clavicle|scapula/.test(n)) return 'shoulder';
  if (/humerus|radius|ulna/.test(n)) return 'arm';
  if (/finger|thumb|metacarpal|hamate|capitate|lunate|scaphoid|triquetral|pisiform|trapezium|trapezoid/.test(n)) return 'hand';
  if (/femur|tibia|fibula|patella/.test(n)) return 'leg';
  if (/toe|metatarsal|calcaneus|talus|cuboid|cuneiform|navicular|sesamoid bone of/.test(n)) return 'foot';
  return 'skull'; // cranium, face, mandible, hyoid
};

const picked = [...names.keys()]
  .map((id) => ({ id, name: names.get(id), kind: kindOf(names.get(id)) }))
  .filter((p) => p.kind);
// "left costal cartilage" is a composite of the 8th-10th; keep it, it fills the lower rib cage.

const meshes = picked.map((p) => ({ ...p, group: groupOf(p.name), ...loadPart(p.id, p.kind === 'bone' ? ERROR : ERROR * 1.5) }));
const json = pack(meshes);
writeFileSync(path.join(OUT, 'skeleton.json'), json);
report('skeleton.json', json, meshes, ERROR);
