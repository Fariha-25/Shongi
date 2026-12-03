import * as THREE from './vendor/three/three.module.min.js';

export function mountAvatar(stage) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
  if (!context) return;

  const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(33, 1, .1, 50);
  const head = new THREE.Group();
  scene.add(head);
  const material = color => new THREE.MeshStandardMaterial({ color, roughness: .74 });
  const skin = material('#BF7B57');
  const innerEar = material('#A56147');
  const lips = material('#874335');
  const hair = material('#2D201E');
  const hairLight = material('#402B27');
  const white = material('#FCF5E9');
  const iris = material('#34201A');
  const dark = material('#3E1C18');
  const tongue = material('#B96058');
  const top = material('#687554');
  const collar = material('#E9D9C6');
  const sphere = new THREE.SphereGeometry(1, 32, 24);

  function oval(parent, surface, position, scale, roll = 0) {
    const part = new THREE.Mesh(sphere, surface);
    part.position.set(...position);
    part.scale.set(...scale);
    part.rotation.z = roll;
    parent.add(part);
    return part;
  }

  // A human-like bust with overlapping, softly lit forms.
  oval(scene, top, [0, -.86, -.04], [1.19, .54, .48]);
  oval(scene, collar, [0, -.52, .17], [.47, .32, .34]);
  oval(scene, skin, [0, -.35, .02], [.29, .41, .27]);
  oval(head, hair, [0, .72, -.22], [.85, 1.02, .67]);
  oval(head, skin, [0, .54, .03], [.74, .93, .65]);
  for (const side of [-1, 1]) {
    oval(head, skin, [side * .706, .43, .04], [.126, .20, .115], side * .15);
    oval(head, innerEar, [side * .752, .43, .132], [.048, .103, .024]);
  }

  // Side-parted hair follows the crown, with a few broad locks for depth.
  oval(head, hair, [0, 1.14, -.055], [.77, .46, .61], -.03);
  oval(head, hair, [-.34, 1.19, .37], [.46, .23, .29], .34);
  oval(head, hairLight, [-.20, 1.26, .46], [.49, .17, .22], .35);
  oval(head, hair, [.41, 1.15, .23], [.37, .22, .35], -.44);
  oval(head, hair, [-.62, .91, .20], [.15, .30, .25], -.18);
  oval(head, hair, [.62, .94, .16], [.13, .28, .24], .17);

  for (const side of [-1, 1]) {
    const x = side * .274;
    oval(head, hair, [x, .91, .578], [.153, .032, .029], side * -.16);
    oval(head, hairLight, [x, .738, .621], [.150, .087, .054], side * -.045);
    oval(head, white, [x, .73, .641], [.137, .073, .051]);
    oval(head, iris, [x + .012, .73, .689], [.055, .061, .017]);
    oval(head, white, [x + .026, .752, .705], [.015, .016, .008]);
  }
  oval(head, skin, [0, .59, .638], [.098, .192, .096]);
  oval(head, skin, [0, .488, .711], [.136, .087, .092]);
  oval(head, lips, [0, .247, .649], [.211, .077, .037]);
  const opening = oval(head, dark, [0, .258, .678], [.174, .016, .024]);
  const lowerLip = oval(head, lips, [0, .223, .681], [.184, .036, .035]);
  const teeth = oval(head, white, [0, .275, .698], [.123, .022, .010]);
  const lowerMouth = oval(head, tongue, [0, .219, .694], [.094, .020, .014]);

  scene.add(new THREE.HemisphereLight('#FFF2DC', '#9D705D', 2.05));
  const key = new THREE.DirectionalLight('#FFF4E5', 2.30);
  key.position.set(-3, 4, 5);
  scene.add(key);
  const fill = new THREE.DirectionalLight('#EEE3FF', .75);
  fill.position.set(3, 1, 2);
  scene.add(fill);

  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  function draw(amount = 0, time = 0) {
    const open = Math.min(1, Math.max(0, amount));
    opening.scale.y = .014 + open * .105;
    opening.position.y = .258 - open * .047;
    lowerLip.position.y = .223 - open * .079;
    lowerMouth.position.y = .219 - open * .055;
    teeth.visible = open > .24;
    lowerMouth.visible = open > .42;
    const still = motion.matches || document.documentElement.classList.contains('reading-still');
    head.rotation.y = still ? 0 : .025 + Math.sin(time * 2) * open * .07;
    head.rotation.x = still ? 0 : Math.sin(time * 2.6) * open * .028;
    renderer.render(scene, camera);
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = stage;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.position.set(0, .35, camera.aspect < 1.05 ? 5.65 : 5.02);
    camera.lookAt(0, .25, 0);
    camera.updateProjectionMatrix();
    draw();
  }

  stage.append(canvas);
  stage.dataset.renderer = 'webgl';
  const observer = new ResizeObserver(resize);
  observer.observe(stage);
  resize();

  return {
    draw,
    dispose() {
      observer.disconnect();
      sphere.dispose();
      const materials = new Set();
      scene.traverse(object => { if (object.isMesh) materials.add(object.material); });
      for (const surface of materials) surface.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
