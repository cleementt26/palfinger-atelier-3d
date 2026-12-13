import { DoubleSide, Mesh, PlaneGeometry, ShaderMaterial } from "three";

// Draw on the ground plane, in world coordinates. Derivatives give the grid
// and the engraved index marks a consistent line weight as the view rotates.
export function workshopFloor(y: number) {
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    vertexShader: `
      varying vec2 ground;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.);
        ground = world.xz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      varying vec2 ground;
      float line(float d, float halfWidth) {
        float aa = max(fwidth(d), .00001);
        return (1. - smoothstep(max(0.,halfWidth-aa*.56),halfWidth+aa*.56,abs(d))) * min(1.,halfWidth/aa*1.9);
      }
      void main(){
        float r = length(ground);
        vec2 cell = abs(fract(ground - .5) - .5) / max(fwidth(ground),vec2(.0001));
        float fine = 1. - smoothstep(.06,.91,min(cell.x, cell.y));
        float grid = fine * .114 * (1.-smoothstep(3.,16.,r));
        float angle = atan(ground.x,ground.y) / 6.2831853;
        float fineTick = line(fract(angle * 120. + .5) - .5,.025) * step(4.44,r);
        float boldTick = line(fract(angle * 24. + .5) - .5,.008) * step(4.33,r);
        float ticks = max(fineTick, boldTick) * step(r,4.55);
        float dial = max(line(r-4.60,.009)*.6, ticks*.8);
        dial = max(dial, line(r-4.28,.006) * step(.53,fract(angle*72.)) * .42);
        float occlusion = .16 * exp(-dot(ground*vec2(.73,.42),ground*vec2(.73,.42))) +
                      .12 * exp(-dot(ground*vec2(1.7,.26),ground*vec2(1.7,.26)));
        gl_FragColor = vec4(vec3(.12,.17,.22), max(grid, dial) + occlusion);
        #include <colorspace_fragment>
      }
    `,
  });
  const floor = new Mesh(new PlaneGeometry(160, 160), material);
  floor.rotation.x = -Math.PI * 0.5;
  floor.position.y = y;
  floor.renderOrder = -1;
  return floor;
}
