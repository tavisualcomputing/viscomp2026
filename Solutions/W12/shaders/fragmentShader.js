export default /*glsl*/`
  precision highp float;
  uniform vec4 uCameraPos;             // camera position in world coordinates
  uniform sampler2D uSamplerTexture;   // sampler bauble texture
  uniform sampler2D uSamplerNormalMap; // sampler normal map
  uniform samplerCube uSamplerEnvMap;  // sampler environment map
  uniform mat4 uViewSkyboxMatrix;      // skybox view matrix: rotation (and a mirror for the cube map), maps skybox directions to view space

  varying vec4 world_normal;
  varying vec4 world_pos;
  varying vec4 world_light;
  varying vec4 color;
  varying vec2 texCoord;
  varying vec4 world_tang;
  varying vec4 world_bitang;


  // ======== TASK 1a) ========
  // Given the position of the pixel, its normal vector, the position of the camera and the position of the light,
  // (all in world coordinates), compute a 2D vector that contains in its first component the intensity of
  // the diffuse light and in its second component the intensity of the specular light.
  vec2 computeDiffuseSpecIntens(in vec3 position, in vec3 normal, in vec3 cameraPos, in vec3 lightPos)
  {
    normal = normalize(normal);
    vec3 vecToLight = normalize(lightPos - position);
    vec3 vecToCam = normalize(cameraPos - position);
    vec3 reflectedLight = -reflect(vecToLight, normal);
    float specPower = 32.0;
    
    vec2 DiffuseSpecIntens;
    DiffuseSpecIntens.x = clamp(dot(normal, vecToLight), 0.0, 1.0);
    DiffuseSpecIntens.y = pow(clamp(dot(reflectedLight, vecToCam), 0.0, 1.0), specPower);
    // A surface facing away from the light (N.L <= 0) receives no direct light, so it cannot have a
    // highlight either. Without this check, R.V can still be positive there, which puts a highlight
    // on the unlit side close to the silhouette.
    if (DiffuseSpecIntens.x <= 0.0)
      DiffuseSpecIntens.y = 0.0;
    
    return DiffuseSpecIntens;
  }
  // ====== END TASK 1a) ======


  void main(void) {
    float ambient=0.3;
    float diffuse=0.6;
    float specular=0.6;


    // ======== TASK 2b) ========
    // Perform a texture lookup into bauble texture.

    vec4 txtColor = texture2D(uSamplerTexture, texCoord);

    // ======== END TASK 2b) ========


    // ======== TASK 3b) ========
    // Perturb the normals using normal map. Look up the RGB color values in the normal map
    // and use them to perturb the world tangent, world bitangent and world normal.

    vec3 normalMap = texture2D(uSamplerNormalMap, texCoord).rgb;
    normalMap = normalize(normalMap * 2.0 - 1.0);
    vec3 normal = normalize(world_tang.xyz) * normalMap.r + normalize(world_bitang.xyz) * normalMap.g + normalize(world_normal.xyz) * normalMap.b;
    normal = normalize(normal);

    // ======== END TASK 3b) ========
    

    // Phong model
    vec2 diffuseIntensitySpec = computeDiffuseSpecIntens(world_pos.xyz, normal, uCameraPos.xyz, world_light.xyz);
    // The texture (albedo) only scales the ambient and diffuse light. The specular highlight is the
    // light source reflected at the surface, so it keeps the color of the light (white) and is added on top.
    vec4 vColor = txtColor * (ambient + diffuse * diffuseIntensitySpec.x) + specular * diffuseIntensitySpec.y;
    vColor[3] = 1.0;


    // ======== TASK 4a) ========
    // Image-based lighting. Reflect the 'camera to pixel' vector at the normal and use this reflected vector
    // to perform a texture lookup into the cube map 'uSamplerEnvMap', using the 'textureCube' command.
    // The reflected vector is in view space: transform it back into the skybox frame with the inverse of
    // uViewSkyboxMatrix (a rotation times a mirror, so its inverse is its transpose).

    // Fresnel: simple approximation, reflectivity grows from 0 (looking straight at the surface) to 1 (grazing)
    float reflTerm = 1.0 - clamp(dot(normalize(uCameraPos.xyz - world_pos.xyz), normal), 0.0, 1.0);
    vec3 r = reflect(normalize(world_pos.xyz - uCameraPos.xyz), normal);
    // inverse = transpose (rotation times mirror); in GLSL, v * M multiplies with the transpose of M
    r = (vec4(r, 0.0) * uViewSkyboxMatrix).xyz;
    vec4 colorCube = textureCube(uSamplerEnvMap, r);
    vec4 colReflected = colorCube * reflTerm;

    // ======== END TASK 4a) ========
	
    
    gl_FragColor = vColor + 0.8 * colReflected; 
  } 
  `;
 
