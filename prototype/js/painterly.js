// Broad pigment shapes use model-local coordinates and require no texture assets.
// The edge ink is an interior rim, keeping the existing batched enemy draw.
export function addPainterlyShader(shader) {
  shader.vertexShader = 'varying vec3 vPaintPosition;\n' + shader.vertexShader;
  shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\nvPaintPosition = position;');
  shader.fragmentShader = `varying vec3 vPaintPosition;
    float pigmentHash(vec3 p) {
      return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453);
    }
    float pigmentNoise(vec3 p) {
      vec3 cell = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      float a = mix(pigmentHash(cell), pigmentHash(cell + vec3(1.,0.,0.)), f.x);
      float b = mix(pigmentHash(cell + vec3(0.,1.,0.)), pigmentHash(cell + vec3(1.,1.,0.)), f.x);
      float c = mix(pigmentHash(cell + vec3(0.,0.,1.)), pigmentHash(cell + vec3(1.,0.,1.)), f.x);
      float d = mix(pigmentHash(cell + vec3(0.,1.,1.)), pigmentHash(cell + vec3(1.,1.,1.)), f.x);
      return mix(mix(a,b,f.y), mix(c,d,f.y), f.z);
    }
  ` + shader.fragmentShader;
  shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    vec3 brush = vPaintPosition * vec3(5.0, 8.0, 5.0);
    float pigment = pigmentNoise(brush);
    float wash = smoothstep(0.38, 0.65, pigment);
    float stroke = smoothstep(0.30, 0.75, pigmentNoise(brush * vec3(1.0, 2.2, 1.0) + 9.0));
    diffuseColor.rgb *= mix(0.72, 1.12, wash) * mix(0.88, 1.06, stroke);`);
  shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
    float facing = abs(dot(normalize(normal), normalize(vViewPosition)));
    float inkEdge = 1.0 - smoothstep(0.18, 0.55, facing);
    float planeLight = dot(normalize(normal), normalize(vec3(-0.35, 0.75, 0.55)));
    float paintedShade = mix(0.68, 1.10, smoothstep(-0.12, 0.20, planeLight));
    diffuseColor.rgb *= paintedShade;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.25, 0.22, 0.24), inkEdge * 0.86);`);
}

export function paintMaterial(material) {
  const previous = material.onBeforeCompile;
  material.onBeforeCompile = shader => { previous.call(material, shader); addPainterlyShader(shader); };
  material.customProgramCacheKey = () => 'painted-pigment-v2';
  return material;
}
