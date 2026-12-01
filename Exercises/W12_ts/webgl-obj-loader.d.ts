export declare namespace OBJ {
    declare class Mesh {

        constructor ( s: string );

        vertices: number[];

        vertexNormals: number[];

        vertexColors: number[];

        indices: number[];

        tangents: number[];

        bitangents: number[];

        textures: number[];

    }
    declare const initMeshBuffers: ( gl: WebGLRenderingContext, mesh: Mesh ) => void;
}
