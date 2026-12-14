// Import the shader code
import {
    mat2,
    mat4,
    vec2,
    vec3,
    vec4
} from 'gl-matrix';
import {
    OBJ
} from './webgl-obj-loader.js';
import {
    fetchShader
} from './shader-loader.js';

const vsSource = await fetchShader( '/shaders/vertexShader.glsl' );
const fsSource = await fetchShader( '/shaders/fragmentShader.glsl' );
const vsSkyboxSource = await fetchShader( '/shaders/skyboxVertexShader.glsl' );
const fsSkyboxSource = await fetchShader( '/shaders/skyboxFragmentShader.glsl' );

let squareRotation = 0.0;
let deltaTime = 0;

main();

// == HELPER FUNCTION FOR COLORING ORNAMENTS
function calcVertexColor ( pCoordinate: number[] | vec3 ) {
    if ( pCoordinate[1] < -8 )
        return vec4.fromValues( 1.0, 0.25, 0.25, 1.0 );

    if ( pCoordinate[1] < 9 )
        return vec4.fromValues( 0.25, 1.0, 0.25, 1.0 );

    return vec4.fromValues( 0.25, 0.25, 1.0, 1.0 );
}


function main () {
    // Get the canvas declared in the html
    const canvas = document.getElementById( 'glcanvas' ) as HTMLCanvasElement;

    if ( canvas == null ) {
        alert( 'Cannot instantiate canvas. Consider using vscode-preview-server.' );

        return;
    }

    // Initialize the GL context
    const gl = canvas.getContext( 'webgl' )!; // use "experimental-webgl" for Edge browser

    // Only continue if WebGL is available and working
    if ( gl === null ) {
        alert(
            'Unable to initialize WebGL. Your browser or machine may not support it.'
        );

        return;
    }

    // We use unsigned short (16bit) to represent vertex indices. Uncomment the line below if you want
    // to use unsigned ints (i.e., if there are more than 2^16 vertices, up to 2^32 vertices). And don't
    // forget to adjust the array type from Uint16 to Uint32 when initializing the index buffer.
    // ...
    // gl.getExtension('OES_element_index_uint');

    // load in the mesh (this reads all vertex, normal and texture coordinate information from the .obj file)
    const objStr = document.getElementById( 'decorations.obj' )!.innerHTML;
    const mesh = new OBJ.Mesh( objStr );
    // Load texture
    const textureMap = loadTexture( gl, 'textures/bauble_BaseColor.png' );
    // Load normal map
    const normalMap = loadTexture( gl, 'textures/bauble__normal.png' );
    // Load environment map
    const envMap = loadCubeMap( gl );
    // Define camera settings and create projection matrix
    const fieldOfView = ( 45 * Math.PI ) / 180; // in radians
    const aspect = ( gl.canvas as HTMLCanvasElement ).clientWidth / ( gl.canvas as HTMLCanvasElement ).clientHeight;
    const zNear = 0.1;
    const zFar = 100.0;
    const projectionMatrix = mat4.create();

    mat4.perspective( projectionMatrix, fieldOfView, aspect, zNear, zFar );
    // Create the model matrix (new identity matrix)
    const modelMatrix = mat4.create();
    // Create skybox positions: two triangles covering the whole screen
    const positions = new Float32Array(
        [
            -1,
            1,
            1,
            -1,
            -1,
            -1,
            -1,
            1,
            1,
            -1,
            1,
            1
        ]
    );

    // The vertex normals come from the .obj file. Here we compute a tangent and a bitangent per vertex
    // (used for normal mapping), accumulated over all triangles a vertex belongs to.
    mesh.tangents = new Array( mesh.vertices.length ).fill( 0 );
    mesh.bitangents = new Array( mesh.vertices.length ).fill( 0 );

    // helper function to extract vertex position from array of vertices
    function vec3FromArray ( vertices: number[], index: number ) {
        return vec3.fromValues( vertices[( 3 * index ) + 0], vertices[( 3 * index ) + 1], vertices[( 3 * index ) + 2] );
    }

    // helper function to extract tex coordinates from arrray of coordinates
    function vec2FromArray ( texcoords: number[], index: number ) {
        return vec2.fromValues( texcoords[( 2 * index ) + 0], texcoords[( 2 * index ) + 1] );
    }

    // go through all triangles
    for ( let i = 0; i < mesh.indices.length / 3; i++ ) {
    // get vertices of this triangle
        const v0 = vec3FromArray( mesh.vertices, mesh.indices[( 3 * i ) + 0] );
        const v1 = vec3FromArray( mesh.vertices, mesh.indices[( 3 * i ) + 1] );
        const v2 = vec3FromArray( mesh.vertices, mesh.indices[( 3 * i ) + 2] );
        // compute edges `a` and `b`
        const a = vec3.create();

        vec3.subtract( a, v1, v0 );
        const b = vec3.create();

        vec3.subtract( b, v2, v0 );

        /*
            Vectors a and b are two triangle edges.
            Vectors ta and tb are the corresponding vectors in texture coordinates.
            In texture coordinates, the tangent vector is (1, 0)^T and the bitangent is (0, 1)^T.
            We are looking for the corresponding tangent (T) and bitangent (B) vectors in 3D coordinates.
            In texture coordinates, we can represent the tangent and bitangent in terms of ta and tb
            using four coefficients xi_a, xi_b, eta_a and eta_b:

                (1, 0)^T = xi_a * ta + xi_b * tb
                (0, 1)^T = eta_a * ta + eta_b * tb

            On the other hand, we can represent T and B in terms of a and b using the same coefficients:

                T = xi_a * a + xi_b * b
                B = eta_a * a + eta_b * b

            The first two equations can be written as:

                I_2  = [ta, tb] * Minv
                Minv = [xi_a, eta_a; xi_b, eta_b]

            Where [ta, tb] is a 2x2 matrix containing the ta and tb as columns. Consequently:

                Minv = [ta, tb]^-1

            Rewriting the equations for T and B:

                [T, B] = [a, b] * Minv

            Note that [T, B] and [a, b] are 3x2 matrices.
        */

        // get vertices in texture coordinates
        const t0 = vec2FromArray( mesh.textures, mesh.indices[( 3 * i ) + 0] );
        const t1 = vec2FromArray( mesh.textures, mesh.indices[( 3 * i ) + 1] );
        const t2 = vec2FromArray( mesh.textures, mesh.indices[( 3 * i ) + 2] );
        // get edges in texture space
        const ta = vec2.create();

        vec2.subtract( ta, t1, t0 );
        const tb = vec2.create();

        vec2.subtract( tb, t2, t0 );

        const M = mat2.create();

        M[0] = ta[0];
        M[1] = ta[1];
        M[2] = tb[0];
        M[3] = tb[1];

        const M_inv = mat2.create();

        // Some triangles have two corners with identical texture coordinates. Their texture-space area is
        // zero, so no tangent is defined and M cannot be inverted (mat2.invert returns null): skip them.
        if ( mat2.invert( M_inv, M ) === null )
            continue;

        // compute tangent and bitangent
        const tang = vec3.create();
        const bitang = vec3.create();

        // ================ TASK 3a) =======================
        // Compute the three coordinates of your tangent and
        // bitangent. Don't forget to normalize.

        // TODO ...

        // ================ END TASK 3a) ===================


        // add tangent and bitangent to all vertices of this triangle
        for ( let j = 0; j < 3; j++ ) {
            const vIndex = mesh.indices[( 3 * i ) + j];

            for ( let k = 0; k < 3; k++ ) {
                mesh.tangents[( 3 * vIndex ) + k] += tang[k];
                mesh.bitangents[( 3 * vIndex ) + k] += bitang[k];
            }
        }
    }

    // since we've added the tangents and bitangents of all triangles a vertex is connected to,
    // we need to normalize them and make them orthogonal to the vertex normal
    for ( let i = 0; i < mesh.vertexNormals.length / 3; i++ ) {
        const n = vec3FromArray( mesh.vertexNormals, i );

        vec3.normalize( n, n );
        const tang = vec3FromArray( mesh.tangents, i );

        vec3.normalize( tang, tang );
        const bitang = vec3FromArray( mesh.bitangents, i );

        vec3.normalize( bitang, bitang );

        // orthogonalize tangent and bitangent
        const scaledNormalTang = vec3.create();

        vec3.scale( scaledNormalTang, n, vec3.dot( n, tang ) );
        vec3.subtract( tang, tang, scaledNormalTang );
        const scaledNormalBiTang = vec3.create();

        vec3.scale( scaledNormalBiTang, n, vec3.dot( n, bitang ) );
        vec3.subtract( bitang, bitang, scaledNormalBiTang );
        vec3.normalize( tang, tang );
        vec3.normalize( bitang, bitang );

        // and copy back to mesh normal, tang, and bitang array
        for ( let k = 0; k < 3; k++ ) {
            mesh.vertexNormals[( 3 * i ) + k] = n[k];
            mesh.tangents[( 3 * i ) + k] = tang[k];
            mesh.bitangents[( 3 * i ) + k] = bitang[k];
        }
    }

    // Set the color of the vertices (optional)
    // initialize the color array (Hint: remember that mesh.vertices is of length 3 * number of vertices (x, y, z each))
    mesh.vertexColors = new Array( mesh.vertices.length / 3 * 4 ).fill( 1.0 );

    // for each vertex set a custom color
    for ( let i = 0; i < mesh.vertices.length / 3; i++ ) {
        const new_color = calcVertexColor( vec3FromArray( mesh.vertices, i ) );

        for ( let k = 0; k < 4; k++ )
            mesh.vertexColors[( 4 * i ) + k] = new_color[k];
    }

    // ------------------
    // TEXTURE UNITS
    // ------------------
    // Each texture gets its own texture unit, bound once: 0 = bauble texture, 1 = normal map, 2 = cube map.
    gl.activeTexture( gl.TEXTURE0 );
    gl.bindTexture( gl.TEXTURE_2D, textureMap );
    gl.activeTexture( gl.TEXTURE1 );
    gl.bindTexture( gl.TEXTURE_2D, normalMap );
    gl.activeTexture( gl.TEXTURE2 );
    gl.bindTexture( gl.TEXTURE_CUBE_MAP, envMap );

    // helper: create a buffer once and fill it with data
    function createBuffer ( target: number, data: AllowSharedBufferSource ) {
        const buffer = gl.createBuffer();

        gl.bindBuffer( target, buffer );
        gl.bufferData( target, data, gl.STATIC_DRAW );

        return buffer;
    }

    // helper: connect a buffer to a vertex attribute of a shader program
    function bindAttribute ( program: WebGLProgram, name: string, buffer: WebGLBuffer, size: number ) {
        const location = gl.getAttribLocation( program, name );

        if ( location < 0 )
            return -1; // attribute unused (optimized away) in this shader

        gl.bindBuffer( gl.ARRAY_BUFFER, buffer );
        gl.vertexAttribPointer( location, size, gl.FLOAT, false, 0, 0 );
        gl.enableVertexAttribArray( location );

        return location;
    }

    // ------------------
    // SKYBOX
    // ------------------
    const skyboxShaderProgram = initShaderProgram( gl, vsSkyboxSource, fsSkyboxSource );
    const skyboxBuffers = {
        'position': createBuffer( gl.ARRAY_BUFFER, positions )
    };

    gl.useProgram( skyboxShaderProgram );
    gl.uniform1i( gl.getUniformLocation( skyboxShaderProgram, 'uSamplerSkybox' ), 2 );

    // ---------------------------
    // BAUBLES
    // --------------------------
    const shaderProgram = initShaderProgram( gl, vsSource, fsSource );
    const baubleBuffers = {
        'vertices': createBuffer( gl.ARRAY_BUFFER, new Float32Array( mesh.vertices ) ),
        'normals': createBuffer( gl.ARRAY_BUFFER, new Float32Array( mesh.vertexNormals ) ),
        'tangents': createBuffer( gl.ARRAY_BUFFER, new Float32Array( mesh.tangents ) ),
        'bitangents': createBuffer( gl.ARRAY_BUFFER, new Float32Array( mesh.bitangents ) ),
        'colors': createBuffer( gl.ARRAY_BUFFER, new Float32Array( mesh.vertexColors ) ),
        'texCoords': createBuffer( gl.ARRAY_BUFFER, new Float32Array( mesh.textures ) ),
        'indices': createBuffer( gl.ELEMENT_ARRAY_BUFFER, new Uint16Array( mesh.indices ) )
    };

    gl.useProgram( shaderProgram );
    // Pass the texture units to the samplers in the shader
    gl.uniform1i( gl.getUniformLocation( shaderProgram, 'uSamplerTexture' ), 0 );
    gl.uniform1i( gl.getUniformLocation( shaderProgram, 'uSamplerNormalMap' ), 1 );
    gl.uniform1i( gl.getUniformLocation( shaderProgram, 'uSamplerEnvMap' ), 2 );

    // Vertex attribute arrays are global state shared by both programs, so each draw call enables
    // the ones it needs and disables the others.
    let enabledAttributes: number[] = [];

    function useAttributes ( locations: number[] ) {
        enabledAttributes.forEach( l => {
            if ( !locations.includes( l ) ) gl.disableVertexAttribArray( l );
        } );
        enabledAttributes = locations.filter( ( l: number ) => l >= 0 );
    }

    // draw the scene
    let then = 0;

    // draw the scene repeatedly
    function render ( now: number ) {
        now *= 0.001; // convert to seconds
        deltaTime = now - then;
        then = now;

        // ------------------------
        // Render baubles
        // ------------------------
        gl.useProgram( shaderProgram );
        gl.clearColor( 0.0, 0.0, 0.0, 1.0 ); // clear to black, fully opaque
        gl.clearDepth( 1.0 ); // clear everything
        gl.enable( gl.DEPTH_TEST ); // enable depth testing

        // clear the canvas before we start drawing on it.
        gl.clear( gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT );
        useAttributes( [
            bindAttribute( shaderProgram, 'aVertexPosition', baubleBuffers.vertices, 3 ),
            bindAttribute( shaderProgram, 'aVertexNormal', baubleBuffers.normals, 3 ),
            bindAttribute( shaderProgram, 'aVertexTangent', baubleBuffers.tangents, 3 ),
            bindAttribute( shaderProgram, 'aVertexBitangent', baubleBuffers.bitangents, 3 ),
            bindAttribute( shaderProgram, 'aVertexColor', baubleBuffers.colors, 4 ),
            bindAttribute( shaderProgram, 'aTextureCoord', baubleBuffers.texCoords, 2 )
        ] );
        gl.bindBuffer( gl.ELEMENT_ARRAY_BUFFER, baubleBuffers.indices );

        const viewMatrix = mat4.create();
        const viewSkyBoxMatrix = mat4.create();

        // view matrix for baubles
        mat4.translate(
            viewMatrix,
            viewMatrix,
            [
                0.0,
                -25.0,
                -60.0
            ]
        );
        mat4.rotate(
            viewMatrix,
            viewMatrix,
            -3.14 / 2,
            [
                1,
                0,
                0
            ]
        );
        mat4.rotate(
            viewMatrix,
            viewMatrix,
            +3.14 / 3,
            [
                0,
                0,
                1
            ]
        );
        mat4.rotate(
            viewMatrix,
            viewMatrix,
            squareRotation / 2,
            [
                0,
                0,
                1
            ]
        );

        // view matrix for skybox: only a rotation, since the skybox is infinitely far away

        // Comment out the rotation below to avoid rotating around the skybox.
        // The baubles' view matrix turns the scene by +squareRotation/2 around the view's y axis
        // (the rotation around x maps the object's z axis to the view's y axis), so the skybox turns the same way.
        mat4.rotate(
            viewSkyBoxMatrix,
            viewSkyBoxMatrix,
            squareRotation / 2,
            [
                0,
                1,
                0
            ]
        );

        // Fixed orientation of the background: turned so that the snowy pine tree is behind the baubles
        // when they hang side by side in front of the light (as in the hand-out figure).
        mat4.rotate(
            viewSkyBoxMatrix,
            viewSkyBoxMatrix,
            -3.45,
            [
                0,
                1,
                0
            ]
        );

        // The cube map faces follow a left-handed convention (as WebGL defines cube-map lookups), while our
        // scene is right-handed: looked up directly, the environment would appear mirrored. Appending a mirror
        // in z, viewSkyBoxMatrix = R * S with S = diag(1, 1, -1), fixes this for every lookup at once:
        //  - skybox shader: (P * R * S)^-1 maps screen positions to S * R^T * viewDirection
        //  - Task 4: v * uViewSkyboxMatrix = (R * S)^T * v = S * R^T * v, the inverse rotation including the mirror
        // (S is its own inverse and transpose), so the shaders need no extra flip.
        mat4.scale( viewSkyBoxMatrix, viewSkyBoxMatrix, [
            1,
            1,
            -1
        ] );

        // The shaders work in view space (they multiply by uViewMatrix), where the camera sits at the origin.
        const cameraPos = vec4.fromValues( 0.0, 0.0, 0.0, 1.0 );
        // create modelViewMatrix
        const modelViewMatrix = mat4.create();

        mat4.multiply( modelViewMatrix, modelMatrix, viewMatrix );
        const r = 40.0;
        const lightPos = vec4.fromValues( Math.sin( 1 ) * r, Math.cos( 1 ) * r, 20.0, 1.0 );
        // create modelNormalMatrix (M_model^-T)
        const modelNormalMatrix = mat4.create();

        mat4.invert( modelNormalMatrix, modelMatrix );
        mat4.transpose( modelNormalMatrix, modelNormalMatrix );

        gl.uniformMatrix4fv(
            gl.getUniformLocation( shaderProgram, 'uProjectionMatrix' ),
            false,
            projectionMatrix
        );
        gl.uniformMatrix4fv(
            gl.getUniformLocation( shaderProgram, 'uModelMatrix' ),
            false,
            modelMatrix
        );
        gl.uniformMatrix4fv(
            gl.getUniformLocation( shaderProgram, 'uModelNormalMatrix' ),
            false,
            modelNormalMatrix
        );
        gl.uniformMatrix4fv(
            gl.getUniformLocation( shaderProgram, 'uViewMatrix' ),
            false,
            viewMatrix
        );
        gl.uniformMatrix4fv(
            gl.getUniformLocation( shaderProgram, 'uModelViewMatrix' ),
            false,
            modelViewMatrix
        );
        gl.uniformMatrix4fv(
            gl.getUniformLocation( shaderProgram, 'uViewSkyboxMatrix' ),
            false,
            viewSkyBoxMatrix
        );
        gl.uniform4fv(
            gl.getUniformLocation( shaderProgram, 'lightPos' ),
            lightPos
        );
        gl.uniform4fv(
            gl.getUniformLocation( shaderProgram, 'uCameraPos' ),
            cameraPos
        );
        gl.depthFunc( gl.LEQUAL ); // near things obscure far things
        gl.drawElements( gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_SHORT, 0 );

        // ------------------------
        // Render skybox
        // ------------------------
        gl.useProgram( skyboxShaderProgram );
        useAttributes( [ bindAttribute( skyboxShaderProgram, 'aPosition', skyboxBuffers.position, 2 ) ] );
        // create inverted projectionViewMatrix for skybox: maps screen positions back to view directions
        const projectionViewMatrix = mat4.create();

        mat4.multiply( projectionViewMatrix, projectionMatrix, viewSkyBoxMatrix );
        const projectionViewInvMatrix = mat4.create();

        mat4.invert( projectionViewInvMatrix, projectionViewMatrix );

        gl.uniformMatrix4fv(
            gl.getUniformLocation( skyboxShaderProgram, 'uProjectionViewInvMatrix' ),
            false,
            projectionViewInvMatrix
        );

        // Let quad pass the depth test at 1.0
        gl.depthFunc( gl.LEQUAL );
        gl.drawArrays( gl.TRIANGLES, 0, 6 );

        squareRotation += deltaTime;
        requestAnimationFrame( render );
    }

    requestAnimationFrame( render );
}

// Initialize a shader program, so WebGL knows how to draw our data
function initShaderProgram ( gl: WebGLRenderingContext, vsSource: string, fsSource: string ) {
    const vertexShader = loadShader( gl, gl.VERTEX_SHADER, vsSource );
    const fragmentShader = loadShader( gl, gl.FRAGMENT_SHADER, fsSource );
    // Create the shader program
    const shaderProgram = gl.createProgram();

    gl.attachShader( shaderProgram, vertexShader );
    gl.attachShader( shaderProgram, fragmentShader );
    gl.linkProgram( shaderProgram );

    // If creating the shader program failed, alert
    if ( !gl.getProgramParameter( shaderProgram, gl.LINK_STATUS ) ) {
        alert(
            `Unable to initialize the shader program: ${ gl.getProgramInfoLog(
                shaderProgram
            ) }`
        );

        throw new Error( `Shaderprogram compile failed: ${ gl.getShaderInfoLog( shaderProgram ) }` );
    }

    return shaderProgram;
}

//
// creates a shader of the given type, uploads the source and
// compiles it.
//
function loadShader ( gl: WebGLRenderingContext, type: number, source: string ) {
    const shader = gl.createShader( type )!;

    // Send the source to the shader object
    gl.shaderSource( shader, source );

    // Compile the shader program
    gl.compileShader( shader );

    // See if it compiled successfully
    if ( !gl.getShaderParameter( shader, gl.COMPILE_STATUS ) ) {
        alert(
            `An error occurred compiling the shaders: ${ gl.getShaderInfoLog( shader ) }`
        );
        gl.deleteShader( shader );

        throw new Error( `Shader compile failed: ${ gl.getShaderInfoLog( shader ) }` );
    }

    return shader;
}



// Loads six images into a cubemap.
function loadCubeMap ( gl: WebGLRenderingContext ) {
    // Create a texture.
    const texture = gl.createTexture();

    gl.bindTexture( gl.TEXTURE_CUBE_MAP, texture );

    const faceInfos = [
        {
            'target': gl.TEXTURE_CUBE_MAP_POSITIVE_X,
            'url': 'cubemaps/christmas_polyhaven/px.png'
        },
        {
            'target': gl.TEXTURE_CUBE_MAP_NEGATIVE_X,
            'url': 'cubemaps/christmas_polyhaven/nx.png'
        },
        {
            'target': gl.TEXTURE_CUBE_MAP_POSITIVE_Y,
            'url': 'cubemaps/christmas_polyhaven/py.png'
        },
        {
            'target': gl.TEXTURE_CUBE_MAP_NEGATIVE_Y,
            'url': 'cubemaps/christmas_polyhaven/ny.png'
        },
        {
            'target': gl.TEXTURE_CUBE_MAP_POSITIVE_Z,
            'url': 'cubemaps/christmas_polyhaven/pz.png'
        },
        {
            'target': gl.TEXTURE_CUBE_MAP_NEGATIVE_Z,
            'url': 'cubemaps/christmas_polyhaven/nz.png'
        }
    ];

    faceInfos.forEach( faceInfo => {
        const {
            target, url
        } = faceInfo;
        // Upload the canvas to the cubemap face.
        const level = 0;
        const internalFormat = gl.RGBA;
        const width = 1024;
        const height = 1024;
        const format = gl.RGBA;
        const type = gl.UNSIGNED_BYTE;

        // setup each face so it's immediately renderable
        gl.texImage2D( target, level, internalFormat, width, height, 0, format, type, null );

        // Asynchronously load an image
        const image = new Image();

        image.src = url;
        image.addEventListener( 'load', function () {
            // Now that the image has loaded upload it to the texture.
            gl.bindTexture( gl.TEXTURE_CUBE_MAP, texture );
            gl.texImage2D( target, level, internalFormat, format, type, image );
            gl.generateMipmap( gl.TEXTURE_CUBE_MAP );
        } );
    } );
    gl.texParameteri( gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR );

    return texture;
}

// Loads a texture image to a texture object.
function loadTexture ( gl: WebGLRenderingContext, url: string ) {
    // Create a WebGL texture object
    const texture = gl.createTexture();

    gl.bindTexture( gl.TEXTURE_2D, texture );

    // Because images have to be download over the internet
    // they might take a moment until they are ready.
    // Until then put a single pixel in the texture so we can
    // use it immediately. When the image has finished downloading
    // we'll update the texture with the contents of the image.
    const level = 0;
    const internalFormat = gl.RGBA;
    const width = 1;
    const height = 1;
    const border = 0;
    const srcFormat = gl.RGBA;
    const srcType = gl.UNSIGNED_BYTE; // 8 bits per channel; the shader reads them as values in [0, 1]
    const pixel = new Uint8Array( [
        0,
        0,
        255,
        255
    ] ); // opaque blue

    gl.texImage2D(
        gl.TEXTURE_2D,
        level,
        internalFormat,
        width,
        height,
        border,
        srcFormat,
        srcType,
        pixel
    );

    // Create an image object so that we can load an image from file
    const image = new Image();

    image.onload = function () {
        gl.bindTexture( gl.TEXTURE_2D, texture );
        gl.texImage2D(
            gl.TEXTURE_2D,
            level,
            internalFormat,
            srcFormat,
            srcType,
            image
        );

        // The texture is an atlas: clamp at the border so no colors wrap in from the opposite side.
        gl.texParameteri( gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE );
        gl.texParameteri( gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE );

        // WebGL1 can only generate mipmaps for images whose sides are powers of 2.
        if ( isPowerOf2( image.width ) && isPowerOf2( image.height ) ) {
            gl.generateMipmap( gl.TEXTURE_2D );
            gl.texParameteri( gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR );
        } else {
            gl.texParameteri( gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR );
        }
    };

    // Assigned url is the path to the image
    image.src = url;

    return texture;
}

// Checks if image dimensions are power of two.
function isPowerOf2 ( value: number ) {
    return ( value & ( value - 1 ) ) == 0;
}
