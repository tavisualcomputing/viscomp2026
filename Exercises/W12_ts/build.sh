#!/bin/bash

set -e

tsc
cd dist
ln -sf ../index.html ./index.html || true
ln -sf ../cubemaps ./cubemaps || true
ln -sf ../textures ./textures || true
ln -sf ../shaders ./shaders || true
cp ../webgl-obj-loader.js ./webgl-obj-loader.js

# Strip imports
sed --in-place '1d;2d;3d' ./ex11.js
