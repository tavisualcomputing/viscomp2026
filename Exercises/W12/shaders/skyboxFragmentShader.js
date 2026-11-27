export default /*glsl*/`
    precision highp float;
    uniform mat4 uProjectionViewInvMatrix;   // (projection * skybox view matrix)^-1
    uniform samplerCube uSamplerSkybox;
    varying vec4 v_position;

    void main(void) {
        // screen position -> viewing direction in the skybox frame
        vec4 t = uProjectionViewInvMatrix * v_position;
        // (the skybox view matrix already contains the mirror for the cube map's handedness, see ex11.js)
        gl_FragColor = textureCube(uSamplerSkybox, normalize(t.xyz / t.w));
    }
  `;
