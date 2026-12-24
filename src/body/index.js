// The body's bundle (dist/body.js): registers the body with the shell. One scene carries the
// Skeleton, Muscles, Nervous system and Organs layers and quizzes (src/body/scene.js).
import { createBody } from './scene.js';

window.__atlas.subjects.body = { create: createBody };
