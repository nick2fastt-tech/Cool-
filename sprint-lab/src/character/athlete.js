// The athlete: one skeleton, its skinned meshes and their shared look.
import {
  BackSide, Bone, Color, DoubleSide, FrontSide, Group, MeshDepthMaterial, RGBADepthPacking, ShaderMaterial, Skeleton, SkinnedMesh,
  UniformsLib, UniformsUtils, Vector2, Vector3,
} from 'three';
import { JOINTS, JOINT_INDEX, stretchRest } from './rig.js';
import { athleteParts } from './geometry.js';
import { BOTTOMS, DESIGNS, shaderFor, SOCKS, STRETCH, TOPS } from './shaders.js';

const HAIR_MODELS = ['bald', 'buzz', 'hightop', 'afro', 'locs'];
const SHOE_MODELS = ['spikes', 'super', 'trainer'];
const color = (hex) => ({ value: new Color(hex) });

export class Athlete {
  constructor(detail = 'full') {
    this.root = new Group();
    this.bones = {};
    const list = JOINTS.map(({ name, parent, rest }) => {
      const bone = new Bone();
      bone.name = name;
      const p = parent ? JOINTS[JOINT_INDEX[parent]].rest : [0, 0, 0];
      bone.position.set(rest[0] - p[0], rest[1] - p[1], rest[2] - p[2]);
      (parent ? this.bones[parent] : this.root).add(bone);
      this.bones[name] = bone;
      return bone;
    });
    this.root.updateMatrixWorld(true);
    this.skeleton = new Skeleton(list);

    // Every material reads the same uniform objects: change once, applies everywhere.
    this.look = {
      uSkin: color('#8a5534'), uShirt: color('#1f7fe0'), uShorts: color('#1f7fe0'), uAccent: color('#ffffff'),
      uSockColor: color('#ffffff'), uBandColor: color('#ffffff'), uHairColor: color('#15100d'), uEyeColor: color('#4a2c17'),
      uShoe: color('#1f7fe0'), uShoeAccent: color('#ffffff'), uSole: color('#f4f4f4'),
      uInkColor: color('#0a0a0d'), uRim: color('#5a6a86'),
      uTop: { value: 1 }, uBottom: { value: 1 }, uSock: { value: 1 }, uDesign: { value: 1 }, uHair: { value: 0 },
      uHeadband: { value: 0 }, uShoeModel: { value: 0 },
      uBlink: { value: 0 }, uEffort: { value: 0 }, uGaze: { value: new Vector2() },
      uSwayLeft: { value: new Vector3() }, uSwayRight: { value: new Vector3() },
      uResolution: { value: new Vector2(1, 1) }, uInk: { value: 0.0108 }, uLegs: { value: 1 },
    };
    this.legs = 1;
    this.scale = 1;
    // Shadows have to follow the stretched legs too.
    this.depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
    this.depth.onBeforeCompile = (shader) => {
      shader.uniforms.uLegs = this.look.uLegs;
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${STRETCH}`).replace('#include <begin_vertex>', 'vec3 transformed = stretch(position);');
    };

    const parts = athleteParts(detail);
    this.meshes = {};
    const add = (name, kind, ink, side = FrontSide) => {
      const material = this.#material(kind, side);
      this.meshes[name] = this.#mesh(parts[name], material, this.#outline(kind, ink));
    };
    add('body', 'skin', 1);
    add('head', 'skin', 0.8);
    add('handL', 'skin', 0.62);
    add('handR', 'skin', 0.62);
    add('shorts', 'shorts', 1, DoubleSide);
    for (const m of SHOE_MODELS) add(`shoe:${m}`, 'shoe', 0.9, DoubleSide);
    for (const m of HAIR_MODELS.slice(2)) add(`hair:${m}`, 'hair', 0.9);
  }

  #shared(extra = {}) {
    // UniformsUtils clones, so attach the shared look afterwards by reference.
    return Object.assign(UniformsUtils.clone(extra), this.look);
  }

  #material(kind, side) {
    const src = shaderFor(kind);
    return new ShaderMaterial({ uniforms: this.#shared(UniformsLib.lights), vertexShader: src.vertex, fragmentShader: src.fragment, lights: true, side });
  }

  #outline(kind, ink) {
    const src = shaderFor(kind);
    const uniforms = this.#shared();
    uniforms.uInkScale = { value: ink };
    return new ShaderMaterial({ uniforms, vertexShader: src.outlineVertex, fragmentShader: src.outlineFragment, side: BackSide });
  }

  #mesh(geometry, material, outline) {
    const group = new Group();
    const solid = new SkinnedMesh(geometry, material);
    solid.castShadow = true;
    solid.customDepthMaterial = this.depth;
    solid.receiveShadow = true;
    const line = new SkinnedMesh(geometry, outline);
    for (const m of [solid, line]) {
      m.frustumCulled = false;
      m.bind(this.skeleton);
      group.add(m);
    }
    this.root.add(group);
    return group;
  }

  /** Body proportions: overall size, and leg length against the standard body. */
  setBody({ scale, legs }) {
    this.scale = scale;
    this.root.scale.setScalar(scale);
    if (legs === this.legs) return;
    this.legs = legs;
    this.look.uLegs.value = legs;
    JOINTS.forEach(({ name, parent, rest }, i) => {
      const at = stretchRest(rest, legs), from = parent ? stretchRest(JOINTS[JOINT_INDEX[parent]].rest, legs) : [0, 0, 0];
      this.bones[name].position.set(at[0] - from[0], at[1] - from[1], at[2] - from[2]);
      this.skeleton.boneInverses[i].makeTranslation(-at[0], -at[1], -at[2]);
    });
  }

  /** Apply a build's appearance settings. */
  setAppearance(a) {
    const u = this.look;
    const paint = (key, hex) => u[key].value.set(hex);
    paint('uSkin', a.skin);
    paint('uShirt', a.shirtColor);
    paint('uShorts', a.shortsColor);
    paint('uAccent', a.accentColor);
    paint('uSockColor', a.sockColor);
    paint('uShoe', a.shoeColor);
    paint('uShoeAccent', a.shoeAccent);
    paint('uHairColor', a.hairColor);
    paint('uBandColor', a.headbandColor);
    u.uTop.value = TOPS.indexOf(a.top);
    u.uBottom.value = BOTTOMS.indexOf(a.bottom);
    u.uDesign.value = DESIGNS.indexOf(a.design);
    u.uSock.value = SOCKS.indexOf(a.socks);
    u.uHair.value = HAIR_MODELS.indexOf(a.hair);
    u.uHeadband.value = a.headband ? 1 : 0;
    u.uShoeModel.value = SHOE_MODELS.indexOf(a.shoes);
    this.meshes.shorts.visible = a.bottom === 'shorts';
    for (const m of SHOE_MODELS) this.meshes[`shoe:${m}`].visible = a.shoes === m;
    for (const m of HAIR_MODELS.slice(2)) this.meshes[`hair:${m}`].visible = a.hair === m;
  }
}
