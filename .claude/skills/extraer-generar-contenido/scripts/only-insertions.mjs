#!/usr/bin/env node
// Helper for the `extraer-generar-contenido` skill. No arguments.
//
// Compares src/data/consejos-extraidos/consejos.json and
// src/data/opiniones-tecnologia/opiniones.json with their version in the last commit and passes
// only if everything that was already there is still there, unchanged and in the same relative
// order: every consejo, every technology (slug, name and summary) and every moment of each
// technology. New entries are allowed anywhere.
//
// Run from the repo root:
//   node .claude/skills/extraer-generar-contenido/scripts/only-insertions.mjs

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const CONSEJOS_FILE = 'src/data/consejos-extraidos/consejos.json';
const OPINIONS_FILE = 'src/data/opiniones-tecnologia/opiniones.json';

const fail = (message) => {
  console.error(`error: ${message}`);
  process.exit(1);
};

// ---------------------------------------------------------------------------------------------
// reading

const parse = (text, label) => {
  let data;
  try {
    data = JSON.parse(text);
  } catch (error) {
    fail(`${label}: JSON inválido (${error.message})`);
  }
  if (!Array.isArray(data)) fail(`${label}: no es un array`);
  if (data.some((entry) => typeof entry !== 'object' || entry === null))
    fail(`${label}: tiene una entrada que no es un objeto`);
  return data;
};

const readCurrent = (file) => {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    fail(`no se pudo leer ${file}`);
  }
  return parse(text, file);
};

const readCommitted = (file) => {
  let text;
  try {
    text = execFileSync('git', ['show', `HEAD:${file}`], {
      encoding: 'utf8',
      maxBuffer: 256 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch {
    fail(`no se pudo leer ${file} del último commit (git show HEAD:${file})`);
  }
  return parse(text, `HEAD:${file}`);
};

// ---------------------------------------------------------------------------------------------
// comparing

const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Every entry of `before` has to be in `after`, the same and in the same relative order. What
// is new in `after` can sit anywhere.
const compare = (before, after, { key, name, same }) => {
  const problems = [];
  const position = new Map();
  after.forEach((entry, i) => {
    if (!position.has(key(entry))) position.set(key(entry), i);
  });

  let last = -1;
  let lastName = '';
  for (const entry of before) {
    const at = position.get(key(entry));
    if (at === undefined) {
      problems.push(`falta ${name(entry)}`);
      continue;
    }
    if (!same(entry, after[at])) problems.push(`cambió ${name(entry)}`);
    if (at < last) {
      problems.push(`se movió ${name(entry)}: ahora está antes que ${lastName}`);
      continue;
    }
    last = at;
    lastName = name(entry);
  }
  return problems;
};

const momentsOf = (technology) => (Array.isArray(technology.opinions) ? technology.opinions : []);

const compareConsejos = (before, after) =>
  compare(before, after, {
    key: (consejo) => consejo.id,
    name: (consejo) => `el consejo ${consejo.id}`,
    same: equal,
  });

const compareTechnologies = (before, after) => {
  const problems = compare(before, after, {
    key: (technology) => technology.slug,
    name: (technology) => `la tecnología ${technology.slug}`,
    same: (a, b) => a.name === b.name && a.summary === b.summary,
  });
  for (const technology of before) {
    const now = after.find((candidate) => candidate.slug === technology.slug);
    if (!now) continue;
    problems.push(
      ...compare(momentsOf(technology), momentsOf(now), {
        key: (moment) => `${moment.date}\n${moment.title}`,
        name: (moment) => `el momento ${moment.date} "${moment.title}" de ${technology.slug}`,
        same: equal,
      }),
    );
  }
  return problems;
};

// ---------------------------------------------------------------------------------------------

const countMoments = (technologies) =>
  technologies.reduce((total, technology) => total + momentsOf(technology).length, 0);

const consejosBefore = readCommitted(CONSEJOS_FILE);
const consejosNow = readCurrent(CONSEJOS_FILE);
const technologiesBefore = readCommitted(OPINIONS_FILE);
const technologiesNow = readCurrent(OPINIONS_FILE);

const problems = [
  ...compareConsejos(consejosBefore, consejosNow),
  ...compareTechnologies(technologiesBefore, technologiesNow),
];

if (problems.length) {
  console.log(`${problems.length} problemas en lo que ya estaba:`);
  for (const problem of problems) console.log(`  ✗ ${problem}`);
  process.exit(1);
}

const consejos = consejosNow.length - consejosBefore.length;
const technologies = technologiesNow.length - technologiesBefore.length;
const moments = countMoments(technologiesNow) - countMoments(technologiesBefore);
console.log(`nuevos: ${consejos} consejos, ${moments} momentos, ${technologies} tecnologías`);
console.log('\n✓ nada de lo que ya estaba cambió');
